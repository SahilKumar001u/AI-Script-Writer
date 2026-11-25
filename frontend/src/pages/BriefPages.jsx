import { ArrowLeft, ArrowRight, ArrowUpRight, FilePlus2, FileText, Pencil, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { briefsApi } from '../services/api'

const initialBrief = {
  topic: '', genre: 'Drama', output_format: 'Short Film / Screenplay',
  language: 'English', tone: '', target_audience: '', duration: '',
  characters: '', setting: '', key_points: '', detail_level: 'Standard',
  special_instructions: '',
}

const durationOptionsByFormat = {
  Advertisement: ['15 seconds', '30 seconds', '60 seconds', '90 seconds'],
  'Short Film / Screenplay': ['1–3 minutes', '3–5 minutes', '5–10 minutes', '10–15 minutes'],
  'YouTube / Long-form': ['1–3 minutes', '3–5 minutes', '5–10 minutes', '10–15 minutes', '15–20 minutes'],
}

function Field({ label, name, value, onChange, required = true, maxLength, placeholder, textarea = false, rows = 3 }) {
  const Control = textarea ? 'textarea' : 'input'
  return (
    <label className="field">
      <span>{label}{required && <i className="required-mark"> *</i>}</span>
      <Control
        name={name}
        value={value}
        onChange={onChange}
        required={required}
        maxLength={maxLength}
        placeholder={placeholder}
        rows={textarea ? rows : undefined}
      />
      {maxLength && <small className="field-counter">{value.length} / {maxLength}</small>}
    </label>
  )
}

export function BriefListPage() {
  const [briefs, setBriefs] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    briefsApi.list()
      .then((items) => { if (active) setBriefs(items) })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reloadKey])

  async function removeBrief(brief) {
    if (!window.confirm(`Delete “${brief.topic}”? Its outline, script, versions and evaluations will also be deleted.`)) return
    setBusyId(brief.id)
    setError('')
    try {
      await briefsApi.delete(brief.id)
      setBriefs((items) => items.filter((item) => item.id !== brief.id))
    } catch (reason) {
      setError(reason.message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="page-width workspace-page">
      <div className="page-heading">
        <div><h1>Creative briefs</h1></div>
        <Link to="/briefs/new" className="button button-dark"><FilePlus2 size={16} /> New brief</Link>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      {loading ? <div className="brief-grid"><div className="skeleton-card" /><div className="skeleton-card" /><div className="skeleton-card" /></div> : briefs.length ? (
        <div className="brief-grid">{briefs.map((brief) => (
          <article className="brief-card" key={brief.id}>
            <div className="brief-card-top"><span className="brief-tag">{brief.genre}</span></div>
            <Link to={`/briefs/${brief.id}`} className="brief-title-link"><h2>{brief.topic}</h2></Link>
            <p className="brief-summary">{brief.key_points}</p>
            <div className="brief-meta"><span>{brief.output_format}</span><span>{brief.duration}</span></div>
            <div className="brief-card-bottom">
              <Link to={`/briefs/${brief.id}`} className="text-link">Open brief <ArrowRight size={15} /></Link>
              <div className="brief-actions">
                <Link to={`/briefs/${brief.id}/edit`} className="icon-button" aria-label="Edit brief"><Pencil size={15} /></Link>
                <button className="icon-button icon-danger" onClick={() => removeBrief(brief)} disabled={busyId === brief.id} aria-label="Delete brief"><Trash2 size={15} /></button>
              </div>
            </div>
          </article>
        ))}</div>
      ) : error ? (
        <div className="empty-panel"><span className="empty-icon"><FileText size={22} /></span><h2>Your briefs could not be loaded.</h2><p>Your saved work has not been removed.</p><button className="button button-outline" onClick={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1) }}>Try again</button></div>
      ) : <div className="empty-panel"><span className="empty-icon"><FileText size={22} /></span><h2>No creative briefs yet.</h2><p>Create a brief to collect the details of your story in one place.</p><Link className="button button-dark" to="/briefs/new"><FilePlus2 size={16} /> Create a brief</Link></div>}
    </div>
  )
}

export function BriefFormPage() {
  const { briefId } = useParams()
  const editing = Boolean(briefId)
  const navigate = useNavigate()
  const [form, setForm] = useState(initialBrief)
  const [original, setOriginal] = useState(null)
  const [loading, setLoading] = useState(editing)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submitInFlight = useRef(false)

  useEffect(() => {
    if (!editing) return
    let active = true
    briefsApi.get(briefId)
      .then((brief) => {
        if (active) {
          setOriginal(brief)
          setForm(Object.fromEntries(Object.keys(initialBrief).map((key) => [key, brief[key] ?? ''])))
        }
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [briefId, editing])

  function updateField(event) {
    const { name, value } = event.target
    setForm((current) => {
      if (name === 'output_format') {
        const validDurations = durationOptionsByFormat[value]
        return {
          ...current,
          output_format: value,
          duration: validDurations.includes(current.duration) ? current.duration : '',
        }
      }
      return { ...current, [name]: value }
    })
  }

  async function submit(event) {
    event.preventDefault()
    if (submitInFlight.current) return
    setError('')
    if (editing && original?.special_instructions && !form.special_instructions.trim()) {
      setError('The current API does not support clearing saved special instructions. Leave this field unchanged or keep its text.')
      return
    }
    submitInFlight.current = true
    setBusy(true)
    const payload = {
      ...form,
      special_instructions: form.special_instructions.trim() || null,
    }
    try {
      const saved = editing
        ? await briefsApi.update(briefId, payload)
        : await briefsApi.create(payload)
      navigate(`/briefs/${saved.id}`, { replace: true, state: { saved: true } })
    } catch (reason) {
      setError(reason.message)
    } finally {
      submitInFlight.current = false
      setBusy(false)
    }
  }

  if (loading) return <div className="page-width workspace-page"><div className="skeleton-card" /></div>
  if (editing && !original) {
    return (
      <div className="page-width workspace-page">
        <div className="notice notice-error" role="alert">{error || 'The saved brief could not be loaded.'}</div>
        <p>The edit form is unavailable so saved fields cannot be overwritten with defaults.</p>
        <Link to={`/briefs/${briefId}`} className="text-link"><ArrowLeft size={15} /> Back to brief</Link>
      </div>
    )
  }

  return (
    <div className="page-width workspace-page form-page">
      <Link to={editing ? `/briefs/${briefId}` : '/briefs'} className="text-link back-link"><ArrowLeft size={15} /> {editing ? 'Back to brief' : 'All briefs'}</Link>
      <div className="page-heading compact-heading">
        <div><h1>{editing ? 'Edit your brief' : 'New creative brief'}</h1></div>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      <form className="brief-form" onSubmit={submit}>
        <section className="form-section">
          <div className="form-section-title"><span>01</span><div><h2>Story premise</h2></div></div>
          <div className="form-fields">
            <Field label="Topic / premise" name="topic" value={form.topic} onChange={updateField} maxLength={2000} placeholder="A musician finds an old recording that changes everything…" textarea rows={4} />
            <div className="form-row">
              <label className="field"><span>Genre <i className="required-mark">*</i></span><select name="genre" value={form.genre} onChange={updateField} required><option>Horror</option><option>Comedy</option><option>Drama</option></select></label>
              <label className="field"><span>Output format <i className="required-mark">*</i></span><select name="output_format" value={form.output_format} onChange={updateField} required><option>YouTube / Long-form</option><option>Short Film / Screenplay</option><option>Advertisement</option></select></label>
            </div>
          </div>
        </section>
        <section className="form-section">
          <div className="form-section-title"><span>02</span><div><h2>Story details</h2></div></div>
          <div className="form-fields">
            <div className="form-row form-row-three">
              <Field label="Language" name="language" value={form.language} onChange={updateField} maxLength={60} placeholder="English" />
              <Field label="Tone" name="tone" value={form.tone} onChange={updateField} maxLength={200} placeholder="Warm and thoughtful" />
              <Field label="Target audience" name="target_audience" value={form.target_audience} onChange={updateField} maxLength={200} placeholder="Young adults" />
            </div>
            <div className="form-row">
              <label className="field"><span>Duration <i className="required-mark">*</i></span><select name="duration" value={form.duration} onChange={updateField} required><option value="">Select duration</option>{form.duration && !durationOptionsByFormat[form.output_format].includes(form.duration) && <option value={form.duration}>{form.duration}</option>}{durationOptionsByFormat[form.output_format].map((duration) => <option key={duration} value={duration}>{duration}</option>)}</select></label>
              <Field label="Characters" name="characters" value={form.characters} onChange={updateField} maxLength={2000} placeholder="Who is in this story?" textarea />
            </div>
            <div className="field-group">
              <Field label="Where & when?" name="setting" value={form.setting} onChange={updateField} maxLength={1000} placeholder="Where does the story take place, and when?" />
              <p className="field-hint">Example: A college campus in Bengaluru, during the present day.</p>
            </div>
          </div>
        </section>
        <section className="form-section">
          <div className="form-section-title"><span>03</span><div><h2>Key points and instructions</h2></div></div>
          <div className="form-fields">
            <div className="field-group">
              <Field label="Key points" name="key_points" value={form.key_points} onChange={updateField} required={false} maxLength={2000} placeholder="Add your ideas here, or leave this blank and let AI decide..." textarea rows={3} />
              <p className="field-hint">No key points? No problem. AI will develop suitable story elements based on your creative brief.</p>
            </div>
            <div className="form-row">
              <label className="field"><span>Level of detail <i className="required-mark">*</i></span><select name="detail_level" value={form.detail_level} onChange={updateField} required><option>Concise</option><option>Standard</option><option>Detailed</option></select></label>
              <Field label="Special instructions" name="special_instructions" value={form.special_instructions} onChange={updateField} required={false} maxLength={5000} placeholder="Anything else to keep in mind…" textarea />
            </div>
            <p className="form-footnote">* Required. Fields are saved with the surrounding whitespace trimmed.</p>
          </div>
        </section>
        <div className="form-submit-row">
          <Link to={editing ? `/briefs/${briefId}` : '/briefs'} className="button button-quiet">Cancel</Link>
          <button type="submit" className="button button-dark" disabled={busy}>{busy ? <><span className="spinner spinner-light" /> Saving…</> : <>{editing ? 'Save changes' : 'Save creative brief'} <ArrowUpRight size={16} /></>}</button>
        </div>
      </form>
    </div>
  )
}
