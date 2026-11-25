import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Check,
  Clapperboard,
  FileText,
  Lightbulb,
  MessageSquareText,
  Sparkles,
} from 'lucide-react'
import { Link } from 'react-router-dom'

const steps = [
  { number: '01', title: 'Create a brief', copy: 'Add a premise, genre, format and story details.' },
  { number: '02', title: 'Approve an outline', copy: 'Generate, edit and approve an outline before drafting.' },
  { number: '03', title: 'Write and revise', copy: 'Generate a script, keep versions and evaluate drafts.' },
]

const features = [
  { icon: FileText, title: 'Creative briefs', copy: 'Capture the premise, audience, tone and story details.' },
  { icon: Clapperboard, title: 'Outline-first workflow', copy: 'Review and approve the outline before generating a script.' },
  { icon: MessageSquareText, title: 'Script revisions', copy: 'Request changes and keep drafts in version history.' },
  { icon: Sparkles, title: 'Version evaluations', copy: 'Review structured feedback for a specific script version.' },
]

function FooterCta() {
  return (
    <section className="footer-cta">
      <h2>Create and save your scripts.</h2>
      <Link className="button button-dark" to="/signup">Create your account <ArrowUpRight size={16} /></Link>
    </section>
  )
}

export function LandingPage() {
  return (
    <div className="public-page">
      <section className="hero page-width">
        <div className="hero-copy">
          <h1>From your idea<br />to a <span>complete script.</span></h1>
          <div className="hero-actions">
            <Link to="/signup" className="button button-dark">Start writing <ArrowUpRight size={16} /></Link>
            <Link to="/demo" className="text-link">Explore the workflow <ArrowRight size={16} /></Link>
          </div>
        </div>
        <div className="hero-art" aria-label="Illustration of a story moving from idea to script">
          <div className="paper paper-back"><span>ACT II</span><i /><i /><i /></div>
          <div className="paper paper-front">
            <span className="paper-label">SCRIPT DRAFT</span>
            <div className="paper-rule" />
          </div>
          <div className="idea-sticker"><Lightbulb size={18} /></div>
          <div className="art-foot"><span>IDEA → OUTLINE → SCRIPT</span><ArrowDownRight size={18} /></div>
        </div>
      </section>

      <section className="intro-band">
        <div className="page-width intro-grid">
          <p className="eyebrow">WORKFLOW</p>
          <p>Create a brief, approve an outline, then generate and revise a script.</p>
        </div>
      </section>

      <section className="section page-width">
        <div className="section-heading">
          <h2>How it works</h2>
          <Link className="text-link" to="/demo">See the walkthrough <ArrowRight size={16} /></Link>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <span className="step-number">{step.number}</span><ArrowUpRight className="step-arrow" size={19} />
              <h3>{step.title}</h3><p>{step.copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="feature-section">
        <div className="page-width">
          <div className="section-heading">
            <h2>Features</h2>
          </div>
          <div className="feature-grid">
            {features.map(({ icon: Icon, title, copy }, index) => (
              <article className="feature-card" key={title}>
                <span className={`feature-icon feature-icon-${index}`}><Icon size={20} /></span>
                <h3>{title}</h3><p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <FooterCta />
    </div>
  )
}

export function AboutPage() {
  return (
    <div className="page-width content-page about-page">
      <h1>About<br /><span>AI Script Writer</span></h1>
      <div className="about-body">
        <div className="about-callout"><span>OUTLINE APPROVAL</span><p>An outline must be approved before generating a script.</p></div>
        <div>
          <h2>Workflow and features</h2>
          <p>Create a brief, generate an outline, then build a script.</p>
          <p>Edit and approve outlines, revise scripts, restore earlier versions and evaluate a saved draft.</p>
          <Link className="button button-dark" to="/demo">See how it works <ArrowRight size={16} /></Link>
        </div>
      </div>
    </div>
  )
}

const demoSteps = [
  { number: '01', title: 'Create a creative brief', detail: 'Start with a topic, genre, format, language, tone, audience, duration, characters, setting and key points. Add special instructions if you have them.' },
  { number: '02', title: 'Generate an outline', detail: 'Ask the configured AI provider for a structured story outline. Review its title, logline and acts, then edit the outline while it is still unapproved.' },
  { number: '03', title: 'Approve the direction', detail: 'Approval locks the outline so it can guide the script. An approved outline cannot be edited or regenerated.' },
  { number: '04', title: 'Generate and refine', detail: 'Build a script from the approved outline. Edit the text directly or ask for a targeted revision; each change is kept in version history.' },
  { number: '05', title: 'Review the work', detail: 'Restore an earlier draft as a new version, or request an evaluation of any saved version and review its six criteria.' },
]

export function DemoPage() {
  return (
    <div className="page-width content-page demo-page">
      <p className="eyebrow">WORKFLOW DEMO</p>
      <div className="demo-heading"><div><h1>How it<br /><span>works</span></h1><p>This walkthrough explains the workflow; it does not show sample AI output.</p></div><div className="demo-stamp"><Sparkles size={19} /></div></div>
      <div className="demo-steps">
        {demoSteps.map((step) => (
          <article className="demo-step" key={step.number}>
            <span className="step-number">{step.number}</span>
            <div><h2>{step.title}</h2><p>{step.detail}</p></div>
            <Check className="demo-check" size={18} />
          </article>
        ))}
      </div>
      <div className="demo-bottom"><p>Start by creating a creative brief.</p><Link className="button button-dark" to="/dashboard">Continue to dashboard <ArrowUpRight size={16} /></Link></div>
    </div>
  )
}
