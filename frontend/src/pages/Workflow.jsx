import {
  ArrowLeft, ArrowRight, ArrowUpRight, Check, CheckCircle2, ChevronDown,
  Clock3, FileText, History, Lightbulb, LockKeyhole, MessageSquareText,
  Pencil, Plus, RotateCcw, Save, Sparkles, WandSparkles,
} from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { briefsApi, outlinesApi, scriptsApi } from '../services/api'

const tabOptions = [
  { id: 'brief', label: 'Brief', icon: FileText },
  { id: 'outline', label: 'Outline', icon: Lightbulb },
  { id: 'script', label: 'Script', icon: Pencil },
  { id: 'versions', label: 'Versions', icon: History },
  { id: 'evaluation', label: 'Evaluation', icon: Sparkles },
]

function niceDate(value) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function ErrorNotice({ error }) {
  return error ? <div className="notice notice-error" role="alert">{error}</div> : null
}

function LoadingPanel({ label = 'Loading…' }) {
  return <div className="loading-panel"><span className="spinner" />{label}</div>
}

function outlineGenerationError(reason) {
  const message = typeof reason?.message === 'string' ? reason.message : ''
  if (reason.status === 504) return 'Outline generation took too long. Please try again.'
  if (reason.status === 503) {
    return message.toLowerCase().includes('not configured')
      ? 'AI outline generation is not configured. Please contact your administrator.'
      : 'The AI service is temporarily unavailable. Please try again later.'
  }
  if (reason.status === 429) return 'The AI service is receiving too many requests. Please try again shortly.'
  if (reason.status === 502 && message.toLowerCase().includes('empty outline')) {
    return 'The AI returned an empty outline. Please try again.'
  }
  if (reason.status === 502 && message.toLowerCase().includes('invalid outline')) {
    return 'The AI returned an invalid outline. Please try again.'
  }
  if (reason.status === 502) return 'Outline generation failed. Please try again.'
  return message || 'Outline generation failed. Please try again.'
}

export function WorkflowPage() {
  const { briefId } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = tabOptions.some(({ id }) => id === searchParams.get('tab')) ? searchParams.get('tab') : 'brief'
  const [brief, setBrief] = useState(null)
  const [outline, setOutline] = useState(null)
  const [script, setScript] = useState(null)
  const [loadedBriefId, setLoadedBriefId] = useState(null)
  const loading = loadedBriefId !== briefId
  const [error, setError] = useState('')
  const [noticeState, setNoticeState] = useState({
    briefId,
    message: location.state?.saved ? 'Your creative brief is saved.' : '',
  })
  const [busyAction, setBusyAction] = useState('')
  const busy = Boolean(busyAction)
  const actionInFlight = useRef(false)
  const activeBriefId = useRef(briefId)
  useLayoutEffect(() => {
    activeBriefId.current = briefId
  }, [briefId])
  const updateNotice = (message) => setNoticeState({ briefId, message })
  const [revisionInstructions, setRevisionInstructions] = useState('')
  const [showRevision, setShowRevision] = useState(false)

  const refresh = useCallback(async () => {
    const [savedBrief, savedOutline, savedScript] = await Promise.all([
      briefsApi.get(briefId),
      outlinesApi.get(briefId).catch((reason) => {
        if (reason.status === 404) return null
        throw reason
      }),
      scriptsApi.get(briefId).catch((reason) => {
        if (reason.status === 404) return null
        throw reason
      }),
    ])
    if (activeBriefId.current !== briefId) return
    setBrief(savedBrief)
    setOutline(savedOutline)
    setScript(savedScript)
  }, [briefId])

  useEffect(() => {
    let active = true
    Promise.all([
      briefsApi.get(briefId),
      outlinesApi.get(briefId).catch((reason) => {
        if (reason.status === 404) return null
        throw reason
      }),
      scriptsApi.get(briefId).catch((reason) => {
        if (reason.status === 404) return null
        throw reason
      }),
    ])
      .then(([savedBrief, savedOutline, savedScript]) => {
        if (active) {
          setBrief(savedBrief)
          setOutline(savedOutline)
          setScript(savedScript)
          setError('')
        }
      })
      .catch((reason) => {
        if (active) {
          setBrief(null)
          setOutline(null)
          setScript(null)
          setError(reason.message)
        }
      })
      .finally(() => { if (active) setLoadedBriefId(briefId) })
    return () => { active = false }
  }, [briefId])

  async function runAction(action, successMessage, tab, formatError, afterRefresh, actionKey = 'action') {
    if (actionInFlight.current) return false
    actionInFlight.current = true
    setBusyAction(actionKey)
    setError('')
    updateNotice('')
    try {
      try {
        await action()
      } catch (reason) {
        if (activeBriefId.current === briefId) {
          setError(formatError ? formatError(reason) : reason.message)
        }
        return false
      }

      try {
        await refresh()
        if (activeBriefId.current !== briefId) return false
        if (afterRefresh) await afterRefresh()
      } catch (reason) {
        if (activeBriefId.current === briefId) {
          setError(`The change was saved, but the latest saved data could not be refreshed: ${reason.message}`)
        }
        return false
      }
      if (activeBriefId.current !== briefId) return false
      updateNotice(successMessage)
      if (tab) setSearchParams({ tab })
      return true
    } catch (reason) {
      if (activeBriefId.current === briefId) setError(reason.message)
      return false
    } finally {
      actionInFlight.current = false
      setBusyAction('')
    }
  }

  async function runExclusive(action, actionKey) {
    if (actionInFlight.current) return null
    actionInFlight.current = true
    setBusyAction(actionKey)
    try {
      return await action()
    } finally {
      actionInFlight.current = false
      setBusyAction('')
    }
  }

  async function requestRevision(event) {
    event.preventDefault()
    if (actionInFlight.current) return

    actionInFlight.current = true
    setBusyAction('revision')
    setError('')
    updateNotice('')
    try {
      try {
        await scriptsApi.revise(briefId, revisionInstructions)
      } catch (reason) {
        if (activeBriefId.current !== briefId) return
        if (reason.status === 409) {
          try {
            await refresh()
            if (activeBriefId.current === briefId) {
              setError('The script changed during revision. The latest script is refreshed. Review your instructions and decide whether to retry.')
            }
          } catch (refreshError) {
            if (activeBriefId.current === briefId) {
              setError(`The script changed during revision, and the latest script could not be refreshed: ${refreshError.message}`)
            }
          }
        } else {
          setError(reason.message)
        }
        return
      }

      try {
        await refresh()
      } catch (reason) {
        if (activeBriefId.current === briefId) {
          setError(`Your revision was saved, but the latest script could not be refreshed: ${reason.message}`)
        }
        return
      }

      if (activeBriefId.current !== briefId) return
      setRevisionInstructions('')
      setShowRevision(false)
      setError('')
      updateNotice('A new script version is ready.')
    } finally {
      actionInFlight.current = false
      setBusyAction('')
    }
  }

  async function deleteBrief() {
    if (actionInFlight.current) return
    if (!window.confirm(`Delete “${brief?.topic}” and its complete script history? This cannot be undone.`)) return
    actionInFlight.current = true
    setBusyAction('delete')
    setError('')
    try {
      await briefsApi.delete(briefId)
      navigate('/briefs', { replace: true, state: { deleted: true } })
    } catch (reason) {
      if (activeBriefId.current === briefId) setError(reason.message)
    } finally {
      actionInFlight.current = false
      setBusyAction('')
    }
  }

  if (loading) return <div className="page-width workspace-page"><LoadingPanel /></div>
  if (error && !brief) return <div className="page-width workspace-page"><ErrorNotice error={error} /><Link className="text-link" to="/briefs"><ArrowLeft size={15} /> Back to briefs</Link></div>
  if (!brief) return null

  const selectedTab = (tab) => setSearchParams(tab === 'brief' ? {} : { tab })

  return (
    <div className="page-width workspace-page workflow-page">
      <Link to="/briefs" className="text-link back-link"><ArrowLeft size={15} /> All creative briefs</Link>
      <header className="workflow-heading">
        <div><p className="eyebrow">{brief.genre.toUpperCase()} · {brief.output_format.toUpperCase()}</p><h1>{brief.topic}</h1><p>Created {niceDate(brief.created_at)}</p></div>
        <div className="workflow-heading-actions">
          <Link to={`/briefs/${briefId}/edit`} className="button button-outline"><Pencil size={15} /> Edit brief</Link>
          <button type="button" className="button button-danger-quiet" onClick={deleteBrief} disabled={busy}>{busyAction === 'delete' ? 'Deleting…' : 'Delete'}</button>
        </div>
      </header>
      <ErrorNotice error={error} />
      {noticeState.briefId === briefId && noticeState.message && <div className="notice notice-success" role="status"><CheckCircle2 size={16} />{noticeState.message}<button type="button" aria-label="Dismiss message" onClick={() => updateNotice('')}>×</button></div>}
      <nav className="workflow-tabs" aria-label="Creative brief workflow">
        {tabOptions.map(({ id, label, icon: Icon }, index) => (
          <button key={id} type="button" className={`workflow-tab ${activeTab === id ? 'active' : ''}`} onClick={() => selectedTab(id)}>
            <Icon size={16} /><span>{label}</span>{index < 4 && <span className="tab-separator" />}
          </button>
        ))}
      </nav>
      <section className="workflow-content">
        {activeTab === 'brief' && <BriefOverview brief={brief} briefId={briefId} outline={outline} script={script} runAction={runAction} busy={busy} busyAction={busyAction} />}
        {activeTab === 'outline' && <OutlinePanel key={`${outline?.id}-${outline?.is_approved}-${outline?.updated_at}`} outline={outline} briefId={briefId} busy={busy} busyAction={busyAction} runAction={runAction} onError={setError} onNotice={updateNotice} />}
        {activeTab === 'script' && <ScriptPanel key={`${script?.id}-${script?.updated_at}`} outline={outline} script={script} briefId={briefId} busy={busy} busyAction={busyAction} runAction={runAction} onError={setError} onNotice={updateNotice} revisionInstructions={revisionInstructions} onRevisionInstructionsChange={setRevisionInstructions} showRevision={showRevision} onShowRevisionChange={setShowRevision} requestRevision={requestRevision} />}
        {activeTab === 'versions' && (script
          ? <VersionsPanel briefId={briefId} busy={busy} busyAction={busyAction} runAction={runAction} />
          : <VersionsEmptyState briefId={briefId} />)}
        {activeTab === 'evaluation' && <EvaluationPanel script={script} briefId={briefId} busy={busy} busyAction={busyAction} runExclusive={runExclusive} />}
      </section>
    </div>
  )
}

function BriefOverview({ brief, briefId, outline, script, runAction, busy, busyAction }) {
  const [preview, setPreview] = useState(null)
  const [previewError, setPreviewError] = useState('')
  const [previewBusy, setPreviewBusy] = useState(false)

  async function showPrompt() {
    setPreviewBusy(true)
    setPreviewError('')
    try {
      setPreview(await briefsApi.previewPrompt(briefId))
    } catch (reason) {
      setPreviewError(reason.message)
    } finally {
      setPreviewBusy(false)
    }
  }

  return (
    <div className="overview-layout">
      <div className="overview-main">
        <div className="panel brief-detail-panel">
          <div className="panel-heading"><div><h2>Brief details</h2></div><Link className="icon-button" to={`/briefs/${briefId}/edit`} aria-label="Edit brief"><Pencil size={15} /></Link></div>
          <div className="brief-detail-grid">
            <DetailItem label="Language" value={brief.language} /><DetailItem label="Tone" value={brief.tone} />
            <DetailItem label="Audience" value={brief.target_audience} /><DetailItem label="Duration" value={brief.duration} />
            <DetailItem label="Characters" value={brief.characters} /><DetailItem label="Setting" value={brief.setting} />
            <DetailItem label="Key points" value={brief.key_points} wide />
            {brief.special_instructions && <DetailItem label="Special instructions" value={brief.special_instructions} wide />}
          </div>
        </div>
        <div className="panel prompt-panel">
          <div className="prompt-heading"><div className="prompt-icon"><MessageSquareText size={17} /></div><div><h3>Prompt preview</h3><p>Preview the prompt without sending an AI request.</p></div><button type="button" className="button button-outline button-small" onClick={showPrompt} disabled={previewBusy}>{previewBusy ? 'Loading…' : preview ? 'Refresh preview' : 'Preview prompt'}</button></div>
          <ErrorNotice error={previewError} />
          {preview && <pre className="prompt-preview"><strong>System instructions</strong>{'\n'}{preview.system_instructions}{'\n\n'}<strong>Your brief</strong>{'\n'}{preview.user_content}</pre>}
        </div>
      </div>
      <aside className="workflow-rail">
        <p className="eyebrow">PROGRESS</p>
        <ProgressStep number="01" title="Creative brief" state="done" detail="Brief saved." onClick={() => {}} />
        <ProgressStep number="02" title="Story outline" state={outline ? (outline.is_approved ? 'done' : 'current') : 'next'} detail={outline?.is_approved ? 'Approved and locked.' : outline ? 'Ready for review.' : 'Generate an outline.'} />
        <ProgressStep number="03" title="Complete script" state={script ? 'done' : 'next'} detail={script ? 'Script saved.' : 'Approve the outline first.'} />
        <Link className="button button-dark button-wide rail-action" to={`/briefs/${briefId}?tab=${outline ? (script ? 'script' : 'outline') : 'outline'}`}>{outline ? (script ? 'Open your script' : 'Review your outline') : 'Create your outline'} <ArrowRight size={16} /></Link>
        {outline && !outline.is_approved && <button className="button button-outline button-wide" onClick={() => runAction(() => outlinesApi.approve(briefId), 'Outline approved and locked.', 'outline', undefined, undefined, 'outline-approve')} disabled={busy}>{busyAction === 'outline-approve' ? 'Approving…' : <>Approve outline <Check size={15} /></>}</button>}
      </aside>
    </div>
  )
}

function DetailItem({ label, value, wide }) {
  return <div className={`detail-item ${wide ? 'detail-wide' : ''}`}><span>{label}</span><p>{value || '—'}</p></div>
}

function ProgressStep({ number, title, state, detail }) {
  return <div className={`progress-step progress-${state}`}><span className="progress-number">{state === 'done' ? <Check size={14} /> : number}</span><div><strong>{title}</strong><small>{detail}</small></div></div>
}

function OutlinePanel({ outline, briefId, busy, busyAction, runAction, onError, onNotice }) {
  const [editing, setEditing] = useState(false)
  const [content, setContent] = useState(outline?.content || { title: '', logline: '', acts: [] })
  const canEdit = Boolean(outline && !outline.is_approved)

  function updateAct(index, key, value) {
    setContent((current) => ({ ...current, acts: current.acts.map((act, i) => i === index ? { ...act, [key]: value } : act) }))
  }

  function changeBeats(index, value) {
    updateAct(index, 'beats', value.split('\n').map((beat) => beat.trim()).filter(Boolean))
  }

  function addAct() {
    if (content.acts.length >= 5) return
    setContent((current) => ({ ...current, acts: [...current.acts, { title: '', summary: '', beats: [''] }] }))
  }

  function removeAct(index) {
    if (content.acts.length <= 3) return
    setContent((current) => ({ ...current, acts: current.acts.filter((_, i) => i !== index) }))
  }

  async function saveOutline() {
    onError('')
    onNotice('')
    if (content.acts.length < 3 || content.acts.length > 5 || content.acts.some((act) => !act.title.trim() || !act.summary.trim() || !act.beats.length)) {
      onError('An outline needs 3–5 complete acts, each with a title, summary and at least one beat.')
      return
    }
    const saved = await runAction(
      () => outlinesApi.update(briefId, content),
      'Outline changes saved.',
      'outline',
      undefined,
      undefined,
      'outline-save',
    )
    if (saved) setEditing(false)
  }

  return (
    <div className="workflow-panel-wrap">
      <div className="workflow-panel-title">
        <div><h2>{outline ? 'Story outline' : 'Generate an outline'}</h2></div>
        {outline && <span className={`status-pill ${outline.is_approved ? 'status-approved' : 'status-review'}`}>{outline.is_approved ? <><LockKeyhole size={13} /> Approved & locked</> : <><Pencil size={13} /> Ready for review</>}</span>}
      </div>
      {!outline ? (
        <div className="generation-card"><span className="generation-icon"><WandSparkles size={22} /></span><h3>Generate an outline</h3><p>Creates a title, logline and 3–5 acts from the brief. Edit the outline before approving it.</p><button className="button button-dark" onClick={() => runAction(() => outlinesApi.generate(briefId), 'Your outline is ready for review.', 'outline', outlineGenerationError, undefined, 'outline-generate')} disabled={busy}>{busyAction === 'outline-generate' ? <><span className="spinner spinner-light" /> Creating outline…</> : <>Generate outline <Sparkles size={15} /></>}</button></div>
      ) : (
        <>
          <div className="outline-sheet">
            {editing ? (
              <div className="outline-editor">
                <label className="field"><span>Outline title</span><input value={content.title} maxLength={300} onChange={(event) => setContent({ ...content, title: event.target.value })} /></label>
                <label className="field"><span>Logline</span><textarea rows={3} maxLength={2000} value={content.logline} onChange={(event) => setContent({ ...content, logline: event.target.value })} /></label>
                {content.acts.map((act, index) => (
                  <div className="act-editor" key={`act-${index}`}>
                    <div className="act-editor-heading"><span>ACT {String(index + 1).padStart(2, '0')}</span>{content.acts.length > 3 && <button className="text-button text-danger" type="button" onClick={() => removeAct(index)}>Remove</button>}</div>
                    <label className="field"><span>Act title</span><input value={act.title} maxLength={200} onChange={(event) => updateAct(index, 'title', event.target.value)} /></label>
                    <label className="field"><span>Summary</span><textarea rows={3} maxLength={5000} value={act.summary} onChange={(event) => updateAct(index, 'summary', event.target.value)} /></label>
                    <label className="field"><span>Beats · one per line</span><textarea rows={3} value={act.beats.join('\n')} onChange={(event) => changeBeats(index, event.target.value)} /></label>
                  </div>
                ))}
                {content.acts.length < 5 && <button type="button" className="button button-outline" onClick={addAct}><Plus size={15} /> Add act</button>}
              </div>
            ) : (
              <>
                <div className="outline-sheet-top"><span>WORKING OUTLINE</span><span>{outline.content.acts.length} ACTS</span></div>
                <h3>{outline.content.title}</h3><p className="outline-logline">{outline.content.logline}</p>
                <div className="act-list">{outline.content.acts.map((act, index) => (
                  <article className="act-card" key={`${act.title}-${index}`}>
                    <span className="act-label">ACT {String(index + 1).padStart(2, '0')}</span><h4>{act.title}</h4><p>{act.summary}</p>
                    <ul>{act.beats.map((beat, beatIndex) => <li key={`${beatIndex}-${beat}`}>{beat}</li>)}</ul>
                  </article>
                ))}</div>
              </>
            )}
          </div>
          <div className="workflow-actions">
            {canEdit && !editing && <button className="button button-outline" onClick={() => setEditing(true)}><Pencil size={15} /> Edit outline</button>}
            {editing && <><button className="button button-quiet" onClick={() => { setContent(outline.content); setEditing(false) }}>Cancel</button><button className="button button-dark" onClick={saveOutline} disabled={busy}>{busy ? 'Saving…' : <><Save size={15} /> Save outline</>}</button></>}
            {canEdit && !editing && <button className="button button-outline" onClick={() => runAction(() => outlinesApi.generate(briefId, true), 'Outline regenerated.', 'outline', outlineGenerationError, undefined, 'outline-regenerate')} disabled={busy}>{busyAction === 'outline-regenerate' ? 'Regenerating outline…' : <><RotateCcw size={15} /> Regenerate</>}</button>}
            {canEdit && !editing && <button className="button button-dark" onClick={() => runAction(() => outlinesApi.approve(briefId), 'Outline approved and locked.', 'outline', undefined, undefined, 'outline-approve')} disabled={busy}>{busyAction === 'outline-approve' ? 'Approving…' : <><Check size={15} /> Approve outline</>}</button>}
            {outline.is_approved && <div className="approved-note"><LockKeyhole size={15} /> This approved outline is locked. Your script will follow this direction.</div>}
            {outline.is_approved && <Link className="button button-dark" to={`/briefs/${briefId}?tab=script`}><ArrowRight size={15} /> Continue to script</Link>}
          </div>
        </>
      )}
      <p className="workflow-footnote">AI-generated content is a starting point. Review every outline before you approve it.</p>
    </div>
  )
}

function ScriptPanel({
  outline,
  script,
  briefId,
  busy,
  busyAction,
  runAction,
  onError,
  onNotice,
  revisionInstructions,
  onRevisionInstructionsChange,
  showRevision,
  onShowRevisionChange,
  requestRevision,
}) {
  const [content, setContent] = useState(script?.content || '')
  const [editing, setEditing] = useState(false)

  async function saveScript() {
    onError('')
    onNotice('')
    if (content.trim().length < 50 || content.trim().length > 100000) {
      onError('Script content must be between 50 and 100,000 characters.')
      return
    }
    const saved = await runAction(
      () => scriptsApi.update(briefId, content.trim()),
      'Your script and version history are updated.',
      'script',
      undefined,
      undefined,
      'script-save',
    )
    if (saved) setEditing(false)
  }

  return (
    <div className="workflow-panel-wrap">
      <div className="workflow-panel-title">
        <div><h2>{script ? 'Script draft' : 'Generate a script'}</h2></div>
        {script && <span className="status-pill status-approved"><CheckCircle2 size={13} /> Draft saved</span>}
      </div>
      {!outline?.is_approved ? <div className="empty-panel inline-empty"><span className="empty-icon"><LockKeyhole size={18} /></span><h3>Approve an outline first.</h3><Link className="button button-outline" to={`/briefs/${briefId}?tab=outline`}>Go to outline <ArrowRight size={15} /></Link></div> : !script ? (
        <div className="generation-card"><span className="generation-icon generation-blue"><FileText size={22} /></span><h3>Generate a script</h3><p>Creates a script from the creative brief and approved outline.</p><button className="button button-dark" onClick={() => runAction(() => scriptsApi.generate(briefId), 'Your first script draft is ready.', 'script', undefined, undefined, 'script-generate')} disabled={busy}>{busyAction === 'script-generate' ? <><span className="spinner spinner-light" /> Writing your script…</> : <>Generate script <Sparkles size={15} /></>}</button></div>
      ) : (
        <>
          <div className="script-toolbar"><span><Clock3 size={14} /> Last saved {niceDate(script.updated_at)}</span><div>
            {!editing && <button className="button button-outline button-small" onClick={() => setEditing(true)}><Pencil size={14} /> Edit script</button>}
            <button className="button button-outline button-small" onClick={() => onShowRevisionChange((visible) => !visible)}><WandSparkles size={14} /> Ask for a revision <ChevronDown size={14} /></button>
            <button className="button button-outline button-small" onClick={() => runAction(() => scriptsApi.generate(briefId, true), 'A regenerated script was added to version history.', 'script', undefined, undefined, 'script-regenerate')} disabled={busy}>{busyAction === 'script-regenerate' ? 'Regenerating…' : <><RotateCcw size={14} /> Regenerate</>}</button>
          </div></div>
          {showRevision && <form className="revision-form" onSubmit={requestRevision}><label className="field"><span>What would you like to change?</span><textarea value={revisionInstructions} onChange={(event) => onRevisionInstructionsChange(event.target.value)} minLength={1} maxLength={2000} rows={3} required placeholder="For example: give the final scene a more hopeful tone…" /></label><div><span className="field-counter">{revisionInstructions.length} / 2000</span><button className="button button-dark button-small" disabled={busy}>{busyAction === 'revision' ? 'Revising…' : <>Create a new version <ArrowUpRight size={14} /></>}</button></div></form>}
          {editing ? (
            <div className="script-editor"><label htmlFor="script-content" className="eyebrow">EDIT YOUR SCRIPT</label><textarea id="script-content" value={content} onChange={(event) => setContent(event.target.value)} maxLength={100000} rows={22} /><div className="script-edit-footer"><span>{content.length.toLocaleString()} / 100,000 characters · minimum 50</span><div><button className="button button-quiet" onClick={() => { setContent(script.content); setEditing(false) }}>Cancel</button><button className="button button-dark" onClick={saveScript} disabled={busy}>{busy ? 'Saving…' : <><Save size={15} /> Save changes</>}</button></div></div></div>
          ) : <article className="script-paper"><div className="script-paper-heading"><span>AI SCRIPT WRITER</span><span>VERSION HISTORY PRESERVED</span></div><pre>{script.content}</pre></article>}
          <div className="script-bottom-links"><Link className="text-link" to={`/briefs/${briefId}?tab=versions`}>View version history <ArrowRight size={15} /></Link><Link className="text-link" to={`/briefs/${briefId}?tab=evaluation`}>Evaluate a version <ArrowRight size={15} /></Link></div>
        </>
      )}
    </div>
  )
}

function VersionsEmptyState({ briefId }) {
  return (
    <div className="workflow-panel-wrap">
      <div className="workflow-panel-title"><div><h2>Version history</h2><p>Generate a script to create its first version.</p></div></div>
      <div className="empty-panel inline-empty"><span className="empty-icon"><History size={19} /></span><h3>No versions to show yet.</h3><Link to={`/briefs/${briefId}?tab=script`} className="button button-outline">Go to script <ArrowRight size={15} /></Link></div>
    </div>
  )
}

function VersionsPanel({ briefId, busy, busyAction, runAction }) {
  const [versions, setVersions] = useState([])
  const [loading, setLoading] = useState(true)
  const [selected, setSelected] = useState(null)
  const [compare, setCompare] = useState(false)
  const [error, setError] = useState('')

  const loadVersions = useCallback(() => scriptsApi.versions(briefId), [briefId])
  useEffect(() => {
    let active = true
    loadVersions()
      .then((items) => {
        if (active) {
          setVersions(items)
          setSelected(items.at(-1)?.version_number || null)
          setError('')
        }
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [briefId, loadVersions])

  const currentVersion = versions.find((item) => item.version_number === selected)
  const comparisonVersion = useMemo(() => versions.find((item) => item.version_number === selected - 1), [versions, selected])

  return (
    <div className="workflow-panel-wrap">
      <div className="workflow-panel-title"><div><h2>Version history</h2><p>Revisions and restores add a version; earlier drafts stay unchanged.</p></div><span className="version-count">{versions.length} {versions.length === 1 ? 'VERSION' : 'VERSIONS'}</span></div>
      <ErrorNotice error={error} />
      {loading ? <LoadingPanel label="Loading versions…" /> : (
        <div className="version-layout">
          <div className="version-list">{versions.map((version) => (
            <button className={`version-item ${selected === version.version_number ? 'selected' : ''}`} key={version.id} onClick={() => setSelected(version.version_number)}>
              <span className="version-avatar">V{version.version_number}</span><span className="version-info"><strong>Version {version.version_number}</strong><small>{niceDate(version.created_at)}</small><small>{version.revision_instructions || 'Original draft'}</small></span><ArrowRight size={15} />
            </button>
          ))}</div>
          {currentVersion && <div className="version-preview">
            <div className="version-preview-head"><div><p className="eyebrow">VERSION {currentVersion.version_number}</p><h3>{niceDate(currentVersion.created_at)}</h3></div><button className="button button-outline button-small" onClick={() => {
              if (!window.confirm(`Restore version ${currentVersion.version_number}? This creates a new version and keeps all existing history.`)) return
              runAction(
                () => scriptsApi.restore(briefId, currentVersion.version_number),
                `Version ${currentVersion.version_number} restored as a new version.`,
                undefined,
                undefined,
                async () => {
                  const items = await loadVersions()
                  setVersions(items)
                  setSelected(items.at(-1)?.version_number || null)
                },
                'restore',
              )
            }} disabled={busy}>{busyAction === 'restore' ? <><span className="spinner" /> Restoring…</> : <><RotateCcw size={14} /> Restore as new</>}</button></div>
            <p className="version-instructions">{currentVersion.revision_instructions || 'Original generated draft'}</p>
            <label className="compare-toggle"><input type="checkbox" checked={compare} onChange={(event) => setCompare(event.target.checked)} disabled={!comparisonVersion} /> Compare with previous version</label>
            {compare && comparisonVersion ? <div className="compare-grid"><VersionText version={comparisonVersion} /><VersionText version={currentVersion} /></div> : <pre className="version-text">{currentVersion.content}</pre>}
            {!comparisonVersion && compare && <p className="field-hint">There is no earlier version to compare.</p>}
            <Link to={`/briefs/${briefId}?tab=evaluation`} className="text-link version-eval-link">Evaluate this version <ArrowRight size={15} /></Link>
          </div>}
        </div>
      )}
    </div>
  )
}

function VersionText({ version }) {
  return <div className="compare-column"><span className="eyebrow">VERSION {version.version_number}</span><pre>{version.content}</pre></div>
}

const criteriaLabels = [
  ['relevance_to_brief', 'Relevance to creative brief'],
  ['outline_alignment', 'Outline alignment'],
  ['story_structure_and_coherence', 'Story structure & coherence'],
  ['character_consistency', 'Character consistency'],
  ['dialogue_quality', 'Dialogue quality'],
  ['genre_and_format_compliance', 'Genre & format compliance'],
]

function EvaluationPanel({ script, briefId, busy: workflowBusy, busyAction, runExclusive }) {
  const [versions, setVersions] = useState([])
  const [versionNumber, setVersionNumber] = useState('')
  const [evaluations, setEvaluations] = useState([])
  const [loading, setLoading] = useState(Boolean(script))
  const [busy, setBusy] = useState(false)
  const evaluationInFlight = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!script) return () => { active = false }
    scriptsApi.versions(briefId)
      .then((items) => {
        if (active) {
          setVersions(items)
          setVersionNumber((current) => current || String(items.at(-1)?.version_number || ''))
        }
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [briefId, script])

  const loadEvaluations = useCallback(async () => {
    if (!versionNumber) return
    const items = await scriptsApi.evaluations(briefId, versionNumber)
    setEvaluations(items)
    setError('')
    return items
  }, [briefId, versionNumber])
  useEffect(() => {
    if (!script || !versionNumber) return
    let active = true
    scriptsApi.evaluations(briefId, versionNumber)
      .then((items) => { if (active) setEvaluations(items) })
      .catch((reason) => { if (active) setError(reason.message) })
    return () => { active = false }
  }, [briefId, script, versionNumber])

  async function evaluate() {
    if (!versionNumber || evaluationInFlight.current) return
    evaluationInFlight.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const result = await runExclusive(async () => {
        const savedEvaluation = await scriptsApi.evaluate(briefId, versionNumber)
        try {
          await loadEvaluations()
          return { savedEvaluation }
        } catch (reason) {
          setEvaluations((current) => [
            savedEvaluation,
            ...current.filter((item) => item.id !== savedEvaluation.id),
          ])
          return { savedEvaluation, refreshError: reason }
        }
      }, 'evaluation')
      if (!result) return
      if (result.refreshError) {
        setError(`Evaluation was saved, but its results could not be refreshed: ${result.refreshError.message}`)
        return
      }
      setNotice(`Version ${versionNumber} evaluated. The saved results are below.`)
    } catch (reason) { setError(reason.message) } finally {
      evaluationInFlight.current = false
      setBusy(false)
    }
  }

  if (!script) return <div className="workflow-panel-wrap"><div className="workflow-panel-title"><div><h2>Script evaluation</h2><p>Generate a script before evaluating a saved version.</p></div></div><div className="empty-panel inline-empty"><span className="empty-icon"><Sparkles size={18} /></span><h3>No script to evaluate yet.</h3><Link to={`/briefs/${briefId}?tab=script`} className="button button-outline">Go to script <ArrowRight size={15} /></Link></div></div>
  if (loading) return <LoadingPanel label="Loading script versions…" />

  return (
    <div className="workflow-panel-wrap">
      <div className="workflow-panel-title"><div><h2>Script evaluation</h2><p>Each evaluation belongs to one saved version. The overall score comes from the service.</p></div></div>
      <ErrorNotice error={error} />
      {notice && <div className="notice notice-success" role="status"><CheckCircle2 size={15} />{notice}</div>}
      <div className="evaluation-controls"><label className="field"><span>Choose a script version</span><select value={versionNumber} disabled={busy || workflowBusy} onChange={(event) => { setVersionNumber(event.target.value); setEvaluations([]); setError(''); setNotice('') }}>{versions.map((version) => <option key={version.id} value={version.version_number}>Version {version.version_number} · {niceDate(version.created_at)}</option>)}</select></label><button className="button button-dark" onClick={evaluate} disabled={busy || workflowBusy || !versionNumber}>{busy || workflowBusy ? <><span className="spinner spinner-light" /> {busyAction === 'evaluation' ? 'Evaluating…' : 'Working…'}</> : <>Evaluate this version <Sparkles size={15} /></>}</button></div>
      {evaluations.length ? <div className="evaluation-results">
        {evaluations.map((evaluation) => (
          <article className="evaluation-card" key={evaluation.id}>
            <div className="evaluation-heading"><div><p className="eyebrow">VERSION {versionNumber} · {niceDate(evaluation.created_at)}</p><h3>{evaluation.summary}</h3><p className="field-hint">Script written by {versions.find((version) => String(version.version_number) === String(versionNumber))?.generated_by || 'an AI (not recorded)'} · Evaluated by {evaluation.generated_by || 'an AI (not recorded)'}</p></div><div className="overall-score"><strong>{Number(evaluation.overall_score).toFixed(2)}</strong><span>OUT OF 5</span></div></div>
            <div className="criteria-grid">{criteriaLabels.map(([key, label]) => {
              const criterion = evaluation.criteria[key]
              return <div className="criterion" key={key}><div><strong>{label}</strong><span className="criterion-score">{criterion.score}<i> / 5</i></span></div><div className="score-track"><span style={{ width: `${criterion.score * 20}%` }} /></div><p>{criterion.explanation}</p></div>
            })}</div>
            <div className="feedback-grid"><div><h4><CheckCircle2 size={15} /> Strengths</h4><ul>{evaluation.strengths.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div><div><h4><Lightbulb size={15} /> Opportunities</h4><ul>{evaluation.improvement_suggestions.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul></div></div>
          </article>
        ))}
      </div> : error ? <div className="empty-panel inline-empty"><span className="empty-icon"><Sparkles size={18} /></span><h3>Evaluation results could not be loaded.</h3></div> : <div className="empty-panel inline-empty"><span className="empty-icon"><Sparkles size={18} /></span><h3>No evaluations for this version.</h3><p>Request one when you’re ready. Existing evaluations stay in history.</p></div>}
      <p className="workflow-footnote">Scores and feedback are produced by the configured AI provider. Review them as guidance, not a verdict.</p>
    </div>
  )
}
