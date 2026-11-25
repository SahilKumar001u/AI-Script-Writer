import { ArrowRight, BookOpen, FilePlus2, FileText, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { briefsApi, scriptsApi } from '../services/api'

function dateLabel(value) {
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(value))
}

export function DashboardPage() {
  const [briefs, setBriefs] = useState([])
  const [recentScripts, setRecentScripts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    briefsApi.list()
      .then(async (items) => {
        if (!active) return
        setBriefs(items)
        const scripts = await Promise.all(items.slice(0, 8).map(async (brief) => {
          try {
            return { brief, script: await scriptsApi.get(brief.id) }
          } catch (reason) {
            if (reason.status !== 404) throw reason
            return null
          }
        }))
        if (active) setRecentScripts(scripts.filter(Boolean).slice(0, 4))
      })
      .catch((reason) => { if (active) setError(reason.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [reloadKey])

  return (
    <div className="page-width workspace-page">
      <div className="dashboard-welcome">
        <div><h1>Dashboard</h1></div>
        <Link to="/briefs/new" className="button button-dark"><FilePlus2 size={16} /> New creative brief</Link>
      </div>
      {error && <div className="notice notice-error" role="alert">{error}</div>}
      <div className="stats-row">
        <article className="stat-card"><span className="stat-icon stat-coral"><FileText size={18} /></span><span className="stat-label">CREATIVE BRIEFS</span><strong>{loading || error ? '—' : briefs.length}</strong><span className="stat-foot">in your workspace</span></article>
        <article className="stat-card"><span className="stat-icon stat-blue"><BookOpen size={18} /></span><span className="stat-label">SCRIPTS IN PROGRESS</span><strong>{loading || error ? '—' : recentScripts.length}</strong><span className="stat-foot">from your recent briefs</span></article>
        <article className="stat-card stat-card-note"><span className="stat-icon stat-yellow"><Sparkles size={18} /></span><span className="stat-label">WORKFLOW</span><strong>Outline first</strong><span className="stat-foot">Approve an outline before generating a script.</span></article>
      </div>

      <div className="dashboard-columns">
        <section className="panel">
          <div className="panel-heading"><div><h2>Recent creative briefs</h2></div><Link to="/briefs" className="text-link">View all <ArrowRight size={15} /></Link></div>
          {loading ? <div className="skeleton-list"><span /><span /><span /></div> : error ? (
            <div className="empty-state"><h3>Briefs are unavailable right now.</h3><button className="text-link" onClick={() => { setError(''); setLoading(true); setReloadKey((key) => key + 1) }}>Try again <ArrowRight size={15} /></button></div>
          ) : briefs.length ? (
            <div className="recent-list">{briefs.slice(0, 5).map((brief) => (
              <Link className="recent-row" to={`/briefs/${brief.id}`} key={brief.id}>
                <span className="row-index">{String(brief.id).padStart(2, '0')}</span>
                <span className="row-copy"><strong>{brief.topic}</strong><small>{brief.genre} <i /> {brief.output_format}</small></span>
                <span className="row-date">{dateLabel(brief.updated_at)} <ArrowRight size={15} /></span>
              </Link>
            ))}</div>
          ) :           <div className="empty-state"><span className="empty-icon"><FileText size={20} /></span><h3>No creative briefs yet.</h3><p>Create a brief to get started.</p><Link className="text-link" to="/briefs/new">Create a brief <ArrowRight size={15} /></Link></div>}
        </section>

        <section className="panel scripts-panel">
          <div className="panel-heading"><div><h2>Recent scripts</h2></div></div>
          {loading ? <div className="skeleton-list"><span /><span /></div> : error ? (
            <div className="empty-state empty-state-small"><h3>Saved scripts could not be checked.</h3></div>
          ) : recentScripts.length ? (
            <div className="recent-list">{recentScripts.map(({ brief, script }) => (
              <Link className="script-row" to={`/briefs/${brief.id}?tab=script`} key={script.id}>
                <span className="script-row-icon"><FileText size={17} /></span>
                <span className="row-copy"><strong>{brief.topic}</strong><small>Updated {dateLabel(script.updated_at)}</small></span>
                <ArrowRight size={15} />
              </Link>
            ))}</div>
          ) : <div className="empty-state empty-state-small"><span className="empty-icon"><BookOpen size={19} /></span><h3>No scripts yet.</h3><p>Approve an outline before generating a script.</p></div>}
          <div className="dashboard-tip"><Sparkles size={15} /><span>Edit an outline before approving it.</span></div>
        </section>
      </div>
      <div className="dashboard-bottom">
        <div><strong>Workflow guide</strong></div>
        <Link to="/demo" className="button button-outline">Explore the walkthrough <ArrowRight size={15} /></Link>
      </div>
    </div>
  )
}
