import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import './App.css'
import {
  ASSIGNMENTS,
  KEY_ROWS,
  LIGHTING_MODES,
  LIGHTING_SLEEP_TIMES,
  createDefaultProfile,
  type AssignmentCategory,
  type KeyboardProfile,
  type KeyAssignment,
  type Layer,
  type SystemMode,
  type WorkspaceTab,
} from './config'
import { connectFlowLite, getAuthorizedFlowLite, summarizeDevice, webHidCompatibility, FlowLiteWebClient, type DeviceSummary } from './hid'
import { cloneProfile, diffProfiles, validateProfile } from './profile'
import { activity, afterApply, canConnect, idle } from './session'

const TABS: { id: WorkspaceTab; label: string; icon: string }[] = [
  { id: 'keymap', label: 'Key assignment', icon: 'M2 5h20v14H2z M6 9h1m4 0h1m4 0h1M6 12h1m4 0h1m4 0h1M8 15h8' },
  { id: 'lighting', label: 'Lighting', icon: 'M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1' },
  { id: 'macros', label: 'Macros', icon: 'M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20M10 8l6 4-6 4z' },
  { id: 'device', label: 'Device', icon: 'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11M8 4h4v4H8zM14 10h4v4h-4zM6 16h4v4H6z' },
]

const CATEGORIES: ('All' | AssignmentCategory)[] = [
  'All', 'Basic', 'Modifier', 'Navigation', 'Media', 'Macro', 'Device', 'Mouse',
]

const RECORDING_ASSIGNMENTS = createDefaultProfile().keymaps.win.normal

function keyIdForCode(code: string) {
  if (/^Key[A-Z]$/.test(code)) return `key-${code.slice(3).toLowerCase()}`
  if (/^Digit[0-9]$/.test(code)) return `digit-${code.slice(5)}`
  if (/^F(?:[1-9]|1[0-2])$/.test(code)) return code.toLowerCase()
  if (code === 'Minus' || code === 'Equal') return `digit-${code.toLowerCase()}`
  return code.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

function Segment<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
}) {
  return (
    <div className="segment">
      {options.map((option) => (
        <button
          className={value === option.value ? 'active' : ''}
          aria-pressed={value === option.value}
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function KeymapPanel({
  profile,
  system,
  layer,
  selectedKey,
  onSelectKey,
  onAssign,
}: {
  profile: KeyboardProfile
  system: SystemMode
  layer: Layer
  selectedKey: string
  onSelectKey: (key: string) => void
  onAssign: (assignment: KeyAssignment) => void
}) {
  const [category, setCategory] = useState<AssignmentCategory | 'All'>('All')
  const [search, setSearch] = useState('')
  const inspector = useRef<HTMLElement>(null)
  const assignment = profile.keymaps[system][layer][selectedKey]
  const query = search.trim().toLowerCase()
  const actionLabel = (action: KeyAssignment) => {
    const name = action.type === 8 && profile.macros[action.value]?.name
    return name && name !== action.label ? `${action.label} · ${name}` : action.label
  }
  const isAssigned = (action: KeyAssignment) => assignment?.type === action.type && assignment.value === action.value
  const actions = ASSIGNMENTS.filter((action) =>
    (category === 'All' || action.category === category) && actionLabel(action).toLowerCase().includes(query),
  )
  if (query) {
    actions.sort((a, b) => Number(b.label.toLowerCase() === query) - Number(a.label.toLowerCase() === query))
  }

  return (
    <div className="editor-layout">
      <section className="keyboard-workbench">
        <div className="workbench-meta">
          <span>Flow Lite 84 · ANSI</span>
          <span>{system === 'mac' ? 'macOS' : 'Windows'} / {layer === 'normal' ? 'Base' : 'Fn'}</span>
        </div>
        <div className="keyboard-shell">
          <div className="keyboard-brand">
            <span>LOFREE</span>
            <span className="roller-control">VOL</span>
          </div>
          <div className="keyboard-rows">
            {KEY_ROWS.map((row, rowIndex) => (
              <div className="keyboard-row" key={rowIndex}>
                {row.map((key) => {
                  const current = profile.keymaps[system][layer][key.id]
                  return (
                    <button
                      className={selectedKey === key.id ? 'key-button selected' : 'key-button'}
                      key={key.id}
                      style={{
                        flexGrow: key.width ?? 1,
                        flexBasis: `${(key.width ?? 1) * 42}px`,
                        marginLeft: key.spacerBefore ? `${key.spacerBefore * 12}px` : undefined,
                      }}
                      type="button"
                      onClick={() => {
                        onSelectKey(key.id)
                        inspector.current?.scrollIntoView({ block: 'nearest' })
                      }}
                      aria-pressed={selectedKey === key.id}
                      aria-label={`${key.label}, assigned to ${current?.label ?? key.label}`}
                    >
                      <span>{key.label}</span>
                      {current && current.label !== key.label && <small>{current.label}</small>}
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="workbench-hint">
          <span className="hint-dot" />
          Select a key, then choose its new assignment. Changes stay local until Apply.
        </div>
      </section>

      <aside className="inspector" ref={inspector}>
        <div className="inspector-heading">
          <div>
            <p className="overline">Selected key</p>
            <h2>{KEY_ROWS.flat().find((key) => key.id === selectedKey)?.label ?? selectedKey}</h2>
          </div>
          <span aria-hidden="true">→</span>
          <div aria-live="polite">
            <p className="overline">Assigned to</p>
            <strong>{assignment ? actionLabel(assignment) : 'Unknown'}</strong>
          </div>
        </div>

        <label className="search-field">
          <span>Search actions</span>
          <input
            type="search"
            value={search}
            placeholder="Search all keys, actions and macros"
            onChange={(event) => { setSearch(event.target.value); setCategory('All') }}
          />
        </label>

        <div className="category-tabs" role="group" aria-label="Assignment categories">
          {CATEGORIES.map((item) => (
            <button
              className={category === item ? 'active' : ''}
              aria-pressed={category === item}
              key={item}
              type="button"
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="action-list" key={`${category}:${query}`}>
          {actions.length > 0 ? actions.map((action) => (
            <button
              className={isAssigned(action) ? 'action-row active' : 'action-row'}
              aria-pressed={isAssigned(action)}
              key={`${action.type}-${action.value}`}
              type="button"
              onClick={() => onAssign(action)}
            >
              <span>{actionLabel(action)}</span>
              <small>{action.category}</small>
            </button>
          )) : <div className="no-results">No matching actions. <button type="button" onClick={() => { setSearch(''); setCategory('All') }}>Clear filters</button></div>}
        </div>
      </aside>
    </div>
  )
}

function LightingPanel({
  profile,
  onChange,
  onSelectMode,
}: {
  profile: KeyboardProfile
  onChange: (profile: KeyboardProfile) => void
  onSelectMode: (mode: number) => void
}) {
  const lighting = profile.lighting
  const effect = LIGHTING_MODES.find((mode) => mode.rawValue === lighting.mode)
  const update = (next: Partial<KeyboardProfile['lighting']>) =>
    onChange({ ...profile, lighting: { ...lighting, ...next } })

  return (
    <div className="settings-canvas">
      <section className="visual-card lighting-preview">
        <p className="overline">Effect reference</p>
        <div className={lighting.enabled ? `light-board mode-${lighting.mode}` : 'light-board off'}>
          {Array.from({ length: 48 }, (_, index) => <span key={index} />)}
        </div>
        <div className="preview-caption">
          <strong>{lighting.enabled ? effect?.label ?? 'Custom' : 'Off'}</strong>
          <span>Illustration only · the keyboard is verified after Apply</span>
        </div>
      </section>

      <section className="control-card">
        <div className="control-heading">
          <div><p className="overline">Effect</p><h2>Backlight</h2></div>
          <label className="switch"><input aria-label="Backlight" type="checkbox" checked={lighting.enabled} onChange={(event) => update({ enabled: event.target.checked })} /><span /></label>
        </div>
        <div className="effect-grid">
          {LIGHTING_MODES.map((mode) => (
            <button aria-pressed={lighting.mode === mode.rawValue} className={lighting.mode === mode.rawValue ? 'effect-button active' : 'effect-button'} key={mode.rawValue} type="button" onClick={() => onSelectMode(mode.rawValue)}>
              <span className={`effect-glyph effect-${mode.rawValue}`} />
              {mode.label}
            </button>
          ))}
        </div>
        <div className="range-grid">
          {(['brightness', 'speed'] as const).map((setting) => {
            const supported = effect?.capabilities.some((item) => item === setting)
            return <label key={setting}>
              <span>{setting === 'brightness' ? 'Brightness' : 'Speed'} <b>{!lighting.enabled ? 'Backlight off' : supported ? `${lighting[setting]} / 4` : 'Fixed for this effect'}</b></span>
              <input type="range" min="0" max="4" disabled={!lighting.enabled || !supported} value={lighting[setting]} onChange={(event) => update({ [setting]: Number(event.target.value) })} />
            </label>
          })}
          <label><span>Light-off timer</span><select value={lighting.offTime} onChange={(event) => update({ offTime: Number(event.target.value) })}>{LIGHTING_SLEEP_TIMES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        </div>
      </section>
    </div>
  )
}

function MacroPanel({
  profile,
  onChange,
}: {
  profile: KeyboardProfile
  onChange: (profile: KeyboardProfile) => void
}) {
  const [selected, setSelected] = useState(0)
  const [recording, setRecording] = useState(false)
  const recordedEvents = useRef<KeyboardProfile['macros'][number]['events']>([])
  const lastEventTime = useRef<number | null>(null)
  const profileRef = useRef(profile)
  profileRef.current = profile
  const macro = profile.macros[selected]

  const updateMacro = (name: string) => {
    const macros = profile.macros.map((item, index) => index === selected ? { ...item, name } : item)
    onChange({ ...profile, macros })
  }

  const replaceEvents = useCallback((events: KeyboardProfile['macros'][number]['events']) => {
    const current = profileRef.current
    const macros = current.macros.map((item, index) => index === selected ? { ...item, events } : item)
    const next = { ...current, macros }
    profileRef.current = next
    onChange(next)
  }, [onChange, selected])

  useEffect(() => {
    if (!recording) return
    const capture = (event: KeyboardEvent) => {
      if (event.repeat || recordedEvents.current.length >= 70) return
      const assignment = RECORDING_ASSIGNMENTS[keyIdForCode(event.code)]
      if (!assignment) return
      event.preventDefault()
      event.stopPropagation()
      const delay = lastEventTime.current === null ? 0 : Math.min(0xffff, Math.max(0, Math.round(event.timeStamp - lastEventTime.current)))
      lastEventTime.current = event.timeStamp
      recordedEvents.current = [...recordedEvents.current, {
        status: event.type === 'keydown' ? 'down' : 'up',
        type: assignment.type,
        value: assignment.value,
        label: assignment.label,
        delay,
      }]
      replaceEvents(recordedEvents.current)
    }
    window.addEventListener('keydown', capture, true)
    window.addEventListener('keyup', capture, true)
    return () => {
      window.removeEventListener('keydown', capture, true)
      window.removeEventListener('keyup', capture, true)
    }
  }, [recording, replaceEvents])

  const toggleRecording = () => {
    if (!recording) {
      recordedEvents.current = [...macro.events]
      lastEventTime.current = null
    }
    setRecording((current) => !current)
  }

  return (
    <div className="macro-layout">
      <aside className="macro-list">
        <div className="panel-title"><div><p className="overline">On-device storage</p><h2>15 macros</h2></div><span>{profile.macros.filter((item) => item.events.length > 0).length}/15 used</span></div>
        {profile.macros.map((item, index) => (
          <button aria-pressed={selected === index} className={selected === index ? 'macro-row active' : 'macro-row'} key={index} type="button" onClick={() => { setRecording(false); setSelected(index) }}>
            <span>{String(index + 1).padStart(2, '0')}</span><strong>{item.name}</strong><small>{item.events.length} events</small>
          </button>
        ))}
      </aside>
      <section className="macro-editor">
        <div className="macro-form-row">
          <label><span>Name</span><input maxLength={30} value={macro.name} onChange={(event) => updateMacro(event.target.value)} /></label>
          <button className="record-button" type="button" onClick={toggleRecording}><span />{recording ? 'Stop recording' : 'Record keys'}</button>
          <button className="plain-button" type="button" onClick={() => replaceEvents([])} disabled={macro.events.length === 0}>Clear</button>
        </div>
        <div className="timeline-heading"><span>Event</span><span>State</span><span>Delay</span></div>
        {macro.events.length === 0 ? (
          <div className="macro-empty"><span>◎</span><h3>{recording ? 'Listening for keys…' : 'No events yet'}</h3><p>Choose Record keys, type your sequence, then stop recording. Find this macro under Key assignment → Macro.</p></div>
        ) : macro.events.map((event, index) => (
          <div className="timeline-row" key={index}><strong>{event.label}</strong><span>{event.status}</span><span>{event.delay} ms</span><button className="plain-button" type="button" onClick={() => replaceEvents(macro.events.filter((_, eventIndex) => eventIndex !== index))}>Remove</button></div>
        ))}
      </section>
    </div>
  )
}

function DevicePanel({
  profile,
  summary,
  onChange,
}: {
  profile: KeyboardProfile
  summary: DeviceSummary | null
  onChange: (profile: KeyboardProfile) => void
}) {
  const device = profile.device
  const update = (next: Partial<KeyboardProfile['device']>) => onChange({ ...profile, device: { ...device, ...next } })
  return (
    <div className="device-grid">
      <section className="control-card device-identity">
        <p className="overline">Hardware</p><h2>{summary?.productName ?? 'Flow Lite 84'}</h2>
        <dl><div><dt>USB identity</dt><dd>05AC:024F</dd></div><div><dt>Firmware</dt><dd>{profile.metadata.firmware}</dd></div><div><dt>Battery</dt><dd>{profile.metadata.batteryLevel === null ? '—' : `${profile.metadata.batteryLevel}%${profile.metadata.charging ? ' · charging' : ''}`}</dd></div><div><dt>Configuration channel</dt><dd>{summary?.configurationChannel ? 'Report 08 ready' : 'Not connected'}</dd></div><div><dt>Transport</dt><dd>Wired USB</dd></div></dl>
      </section>
      <section className="control-card">
        <p className="overline">Performance</p><h2>Keyboard behavior</h2>
        <div className="form-stack">
          <div role="group" aria-label="Polling rate"><span>Polling rate (Hz)</span><Segment value={device.pollingRate} options={([125, 250, 500, 1000] as const).map(value => ({ value, label: String(value) }))} onChange={pollingRate => update({ pollingRate })} /></div>
          <div role="group" aria-label="Active layout"><span>Active layout</span><Segment value={device.currentSystem} options={[{ value: 'mac', label: 'macOS' }, { value: 'win', label: 'Windows' }]} onChange={currentSystem => update({ currentSystem })} /></div>
          <label className="toggle-row"><span><strong>Fn lock</strong><small>Keep the Fn layer active</small></span><span className="switch"><input type="checkbox" checked={device.fnLock} onChange={(event) => update({ fnLock: event.target.checked })} /><span /></span></label>
          <label className="toggle-row"><span><strong>Full keyboard lock</strong><small>Disable all key output temporarily</small></span><span className="switch"><input type="checkbox" checked={device.fullKeyLock} onChange={(event) => update({ fullKeyLock: event.target.checked })} /><span /></span></label>
        </div>
      </section>
      <section className="control-card danger-card">
        <p className="overline">Protected operations</p><h2>Recovery & firmware</h2><p>Flow Control does not support firmware updates, receiver pairing or factory resets.</p>
      </section>
    </div>
  )
}

function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('keymap')
  const [system, setSystem] = useState<SystemMode>('mac')
  const [layer, setLayer] = useState<Layer>('normal')
  const [selectedKey, setSelectedKey] = useState('escape')
  const [summary, setSummary] = useState<DeviceSummary | null>(null)
  const [busy, dispatch] = useReducer(activity, idle)
  const { connecting, applying } = busy
  const [client, setClient] = useState<FlowLiteWebClient | null>(null)
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [savedProfile, setSavedProfile] = useState(createDefaultProfile)
  const [profile, setProfile] = useState(createDefaultProfile)
  const importRef = useRef<HTMLInputElement>(null)
  const compatibility = useMemo(webHidCompatibility, [])
  const diff = useMemo(() => diffProfiles(savedProfile, profile), [profile, savedProfile])
  const pending = { keymap: diff.keys, macros: diff.macros, lighting: Number(diff.lighting), device: Number(diff.device) }
  const changeCount = Object.values(pending).reduce((total, count) => total + count, 0)
  const dirty = changeCount > 0
  const operationRef = useRef(0)

  const releaseClient = useCallback((message: string) => {
    operationRef.current += 1
    dispatch('disconnect')
    void client?.close()
    setClient(null)
    setSummary(null)
    setProgress(null)
    setStatusMessage(applying ? 'Keyboard disconnected during Apply. Reconnect to check which changes were saved.' : message)
  }, [applying, client])

  const connect = useCallback(async () => {
    if (!compatibility.supported || !compatibility.secure) { setConnectionError(compatibility.message); return }
    const operation = ++operationRef.current
    dispatch('connect'); setConnectionError(null)
    try {
      const nextClient = await connectFlowLite()
      setProgress('Reading keyboard configuration…')
      const liveProfile = await nextClient.readConfiguration()
      if (operation !== operationRef.current || !nextClient.device.opened) { await nextClient.close(); return }
      setClient(nextClient)
      setSummary(summarizeDevice(nextClient.device))
      setSavedProfile(cloneProfile(liveProfile))
      setProfile(cloneProfile(liveProfile))
      setStatusMessage('Configuration read. A baseline backup is ready for export or restore.')
    } catch (reason) {
      if (operation === operationRef.current) setConnectionError(reason instanceof Error ? reason.message : 'Unable to connect')
    } finally { if (operation === operationRef.current) { dispatch('connectDone'); setProgress(null) } }
  }, [compatibility])

  useEffect(() => {
    if (!compatibility.supported) return
    const hid = navigator.hid
    const disconnect = (rawEvent: Event) => {
      const event = rawEvent as HIDConnectionEvent
      if (client && event.device === client.device) releaseClient('Keyboard disconnected. Staged changes were not applied.')
    }
    hid.addEventListener('disconnect', disconnect)
    return () => hid.removeEventListener('disconnect', disconnect)
  }, [client, compatibility.supported, releaseClient])

  useEffect(() => {
    if (!compatibility.supported || client || connecting) return
    let cancelled = false
    void getAuthorizedFlowLite().then((device) => {
      if (!cancelled && device) setStatusMessage((current) => current ?? 'A previously permitted Flow Lite is available. Select Connect keyboard to read it.')
    }).catch(() => undefined)
    return () => { cancelled = true }
  }, [client, compatibility.supported, connecting])

  const assign = useCallback((assignment: KeyAssignment) => {
    setProfile((current) => ({
      ...current,
      keymaps: {
        ...current.keymaps,
        [system]: {
          ...current.keymaps[system],
          [layer]: { ...current.keymaps[system][layer], [selectedKey]: assignment },
        },
      },
    }))
  }, [layer, selectedKey, system])

  const exportProfile = useCallback(() => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `flow-lite84-profile-${new Date().toISOString().slice(0, 10)}.json`; link.click()
    URL.revokeObjectURL(url)
  }, [profile])

  const importProfile = useCallback((file: File) => {
    file.text().then((text) => {
      setProfile(cloneProfile(validateProfile(JSON.parse(text))))
      setStatusMessage('Validated profile imported as staged changes. Review before applying.')
    }).catch((reason: unknown) => setConnectionError(reason instanceof Error ? reason.message : 'That profile file could not be read.'))
  }, [])

  const selectLightingMode = useCallback(async (mode: number) => {
    setConnectionError(null)
    if (!client) {
      setProfile((current) => ({ ...current, lighting: { ...current.lighting, mode } }))
      return
    }
    try {
      const effect = await client.readLightingEffect(mode)
      setProfile((current) => ({
        ...current,
        lighting: { ...current.lighting, mode, speed: effect.speed, brightness: effect.brightness },
      }))
    } catch (reason) {
      setConnectionError(reason instanceof Error ? reason.message : 'Unable to read that lighting effect.')
    }
  }, [client])

  const apply = useCallback(async () => {
    if (!client || !summary?.configurationChannel) {
      setConnectionError('Connect the wired keyboard before applying changes.')
      return
    }
    const operation = ++operationRef.current
    dispatch('apply'); setConnectionError(null); setStatusMessage(null); setProgress('Saving automatic backup…')
    try {
      localStorage.setItem('flow-lite84-last-backup', JSON.stringify(savedProfile))
      if (!client.device.opened) throw new Error('Keyboard disconnected before writing began.')
      setProgress(`Writing ${diff.keys} key assignment${diff.keys === 1 ? '' : 's'} and changed settings…`)
      const verified = await client.writeConfiguration(profile, savedProfile)
      if (operation !== operationRef.current || !client.device.opened) throw new Error('Keyboard disconnected before final verification completed.')
      setProfile((current) => afterApply(current, profile, cloneProfile(verified)))
      setSavedProfile(cloneProfile(verified))
      setStatusMessage('Verified the submitted changes on the keyboard. Any later edits are still staged.')
    } catch (reason) {
      if (operation === operationRef.current) setConnectionError(reason instanceof Error ? reason.message : 'Apply failed.')
    } finally { if (operation === operationRef.current) { dispatch('applyDone'); setProgress(null) } }
  }, [client, diff.keys, profile, savedProfile, summary])

  return (
    <main className="app-shell">
      <header className="app-header">
        <div className="brand"><span className="brand-mark">84</span><div><strong>Flow Control</strong><small>for LoFree Flow Lite</small></div></div>
        <div className="header-actions">
          <button className="plain-button" type="button" onClick={() => importRef.current?.click()}>Import</button>
          <input ref={importRef} hidden type="file" accept="application/json" onChange={(event) => { const file = event.target.files?.[0]; if (file) importProfile(file) }} />
          <button className="plain-button" type="button" onClick={exportProfile}>Export</button>
          {summary && <button className="plain-button" type="button" onClick={() => releaseClient('Keyboard disconnected safely.')}>Disconnect</button>}
          <button className={summary ? 'device-pill connected' : 'device-pill'} type="button" onClick={connect} disabled={!canConnect(busy, !!summary)}><span />{connecting ? 'Connecting…' : summary ? summary.productName : 'Connect keyboard'}</button>
        </div>
      </header>

      <aside className="app-sidebar">
        <nav aria-label="Configuration">{TABS.map((tab) => (
          <button aria-current={activeTab === tab.id ? 'page' : undefined} className={activeTab === tab.id ? 'active' : ''} key={tab.id} type="button" onClick={() => { setActiveTab(tab.id); window.scrollTo(0, 0) }}>
            <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none"><path d={tab.icon} /></svg>
            <span>{tab.label}</span>
            {pending[tab.id] > 0 && <small aria-label={`${pending[tab.id]} pending`}>{pending[tab.id]}</small>}
          </button>
        ))}</nav>
        <div className="sidebar-status"><span className={summary ? 'status-dot connected' : 'status-dot'} /><div><strong>{summary ? 'Device ready' : compatibility.message}</strong><small>{summary ? `USB · Firmware ${profile.metadata.firmware}` : 'Offline editing is available; writes require a wired keyboard.'}</small></div></div>
      </aside>

      <section className="app-content">
        <div className="content-toolbar">
          <div><p className="overline">{activeTab === 'keymap' ? 'Remap every supported key' : 'On-device configuration'}</p><h1>{TABS.find((tab) => tab.id === activeTab)?.label}</h1></div>
          {activeTab === 'keymap' && <div className="toolbar-segments"><Segment value={system} options={[{ value: 'mac', label: 'macOS' }, { value: 'win', label: 'Windows' }]} onChange={setSystem} /><Segment value={layer} options={[{ value: 'normal', label: 'Base layer' }, { value: 'fn', label: 'Fn layer' }]} onChange={setLayer} /></div>}
          <div className="save-cluster"><button className="discard-button" type="button" onClick={() => { setProfile(cloneProfile(savedProfile)); setStatusMessage('Staged changes discarded; the on-keyboard baseline is unchanged.') }} disabled={!dirty || applying}>Discard all</button><button className="apply-button" type="button" onClick={apply} disabled={!dirty || applying}>{applying ? 'Applying…' : 'Apply all'} <span>{changeCount}</span></button></div>
        </div>

        {connectionError && <div className="notice"><span>!</span>{connectionError}<button type="button" onClick={() => setConnectionError(null)}>Dismiss</button></div>}
        {statusMessage && <div className="notice"><span>✓</span>{statusMessage}<button type="button" onClick={() => setStatusMessage(null)}>Dismiss</button></div>}
        {progress && <div className="notice progress" role="status"><span>…</span>{progress}</div>}

        <div className="content-body">
          {activeTab === 'keymap' && <KeymapPanel profile={profile} system={system} layer={layer} selectedKey={selectedKey} onSelectKey={setSelectedKey} onAssign={assign} />}
          {activeTab === 'lighting' && <LightingPanel profile={profile} onChange={setProfile} onSelectMode={selectLightingMode} />}
          {activeTab === 'macros' && <MacroPanel profile={profile} onChange={setProfile} />}
          {activeTab === 'device' && <DevicePanel profile={profile} summary={summary} onChange={setProfile} />}
        </div>
      </section>
    </main>
  )
}

export default App
