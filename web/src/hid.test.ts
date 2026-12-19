import { describe, expect, test } from 'bun:test'
import { Command, REPORT_ID, REPORT_LENGTH } from '../../packages/protocol/src'
import { CONFIGURATION_USAGE, CONFIGURATION_USAGE_PAGE, FlowLiteWebClient, summarizeDevice } from './hid'
import { createDefaultProfile } from './config'

function mockDevice(collections: HIDCollectionInfo[]): HIDDevice {
  return Object.assign(new EventTarget(), {
    opened: false,
    vendorId: 0x05ac,
    productId: 0x024f,
    productName: 'Air84@Lofree',
    collections,
    open: async () => undefined, close: async () => undefined, sendReport: async () => undefined,
  })
}

function reader() {
  const device = mockDevice([])
  device.opened = true
  const client = new FlowLiteWebClient(device)
  function respond(...data: number[]) {
    const bytes = new Uint8Array(REPORT_LENGTH)
    bytes.set([Command.ReadFlash, 0, 1, 0, data.length, ...data])
    device.dispatchEvent(Object.assign(new Event('inputreport'), { reportId: REPORT_ID, data: new DataView(bytes.buffer) }))
  }
  return { device, client, respond }
}

describe('WebHID device boundary', () => {
  test('does not mistake an empty reply for a zero byte', async () => {
    const { client, respond } = reader()
    const read = client.readFlash(256, 1)
    respond()
    await expect(read).rejects.toThrow('Unexpected flash')
  })

  test('rejects a short final chunk instead of verifying a missing trailing zero', async () => {
    const { device, client } = reader()
    device.sendReport = async (reportId, request) => {
      const reply = new Uint8Array(REPORT_LENGTH)
      reply.set(request.slice(0, 4))
      reply[1] = 0
      if (request[0] === Command.ReadFlash) reply[4] = request[3] === 0 ? 10 : 1
      device.dispatchEvent(Object.assign(new Event('inputreport'), { reportId, data: new DataView(reply.buffer) }))
    }
    await expect(client.writeFlash(256, new Uint8Array(12))).rejects.toThrow('Unexpected flash response')
  })

  test('a closed client cannot send after its device reopens', async () => {
    const { device, client } = reader()
    await client.close()
    device.opened = true
    device.sendReport = async () => { throw new Error('stale send') }
    await expect(client.readFlash(256, 1)).rejects.toThrow('disconnected')
  })

  test('does not resend after a transport rejection', async () => {
    const { device, client } = reader()
    let sends = 0
    device.sendReport = async () => { sends++; throw new Error('send failed') }
    await expect(client.readFlash(256, 1)).rejects.toThrow('send failed')
    expect(sends).toBe(1)
  })

  test('retries a real timeout and accepts a complete reply', async () => {
    const { device, client, respond } = reader()
    let sends = 0
    device.sendReport = async () => { if (++sends === 2) respond(3, 0) }
    expect(await client.readFlash(256, 2)).toEqual(Uint8Array.of(3, 0))
    expect(sends).toBe(2)
  })

  test('a late send rejection cannot cancel the next read', async () => {
    const { device, client, respond } = reader()
    const send = Promise.withResolvers<void>()
    device.sendReport = () => send.promise
    const first = client.readFlash(256, 1)
    respond(1)
    device.sendReport = async () => undefined
    const second = client.readFlash(256, 1)
    // Reject any attempted re-send immediately so a lost waiter cannot hide behind retries.
    device.sendReport = async () => { throw new Error('late failure') }
    send.reject(new Error('late failure'))
    await expect(first).rejects.toThrow('late failure')
    respond(2)
    expect(await Promise.race([second, Bun.sleep(0)])).toEqual(Uint8Array.of(2))
  })

  test('checks edited macro names before sending any settings', async () => {
    const { device, client } = reader()
    let sends = 0
    device.sendReport = async () => { sends++; throw new Error('unexpected send') }
    const profile = createDefaultProfile()
    profile.device.fnLock = true
    profile.macros[0].name = ''
    await expect(client.writeConfiguration(profile, createDefaultProfile())).rejects.toThrow('invalid macro')
    expect(sends).toBe(0)
  })

  test('only marks the exact vendor collection with report 08 as configurable', () => {
    const vendor = { usagePage: CONFIGURATION_USAGE_PAGE, usage: CONFIGURATION_USAGE, type: 1, children: [], inputReports: [{ reportId: REPORT_ID, items: [] }], outputReports: [{ reportId: REPORT_ID, items: [] }], featureReports: [] }
    expect(summarizeDevice(mockDevice([vendor])).configurationChannel).toBe(true)
    expect(summarizeDevice(mockDevice([{ ...vendor, outputReports: [] }])).configurationChannel).toBe(false)
    expect(summarizeDevice(mockDevice([{ ...vendor, usage: 3 }])).configurationChannel).toBe(false)
  })
})
