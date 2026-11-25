import { ArrowUpRight, Feather, LogOut, Menu, X } from 'lucide-react'
import { useState } from 'react'
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/auth'

const currentYear = new Date().getFullYear()

export function PageLoading() {
  return (
    <main className="page-loading" aria-live="polite">
      <span className="spinner" />
      <p>Loading…</p>
    </main>
  )
}

function Brand() {
  return (
    <Link className="brand" to="/" aria-label="AI Script Writer home">
      <span className="brand-mark"><Feather size={17} strokeWidth={2.2} /></span>
      <span>script<span className="brand-dot">.</span>writer</span>
    </Link>
  )
}

export function ProtectedRoute() {
  const { user, loading, authError, retrySession } = useAuth()
  const location = useLocation()
  if (loading) return <PageLoading />
  if (authError) {
    return (
      <main className="page-loading">
        <p role="alert">{authError}</p>
        <button className="button button-dark" type="button" onClick={retrySession}>Retry session check</button>
      </main>
    )
  }
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  return <Outlet />
}

export function AppLayout() {
  const { user, logout } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const navigate = useNavigate()
  const closeMenu = () => setMenuOpen(false)

  function signOut() {
    logout()
    closeMenu()
    navigate('/')
  }

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="nav-wrap">
          <Brand />
          <button
            type="button"
            className="mobile-menu-button"
            aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <nav className={`main-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
            <NavLink to="/about" onClick={closeMenu}>About us</NavLink>
            <NavLink to="/demo" onClick={closeMenu}>How it works</NavLink>
            {user ? (
              <>
                <NavLink to="/dashboard" onClick={closeMenu}>Dashboard</NavLink>
                <NavLink to="/briefs" onClick={closeMenu}>My briefs</NavLink>
                <span className="nav-user" title={user.email}>
                  {user.name?.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}
                </span>
                <button className="nav-logout" type="button" onClick={signOut}>
                  <LogOut size={15} /> Sign out
                </button>
              </>
            ) : (
              <>
                <NavLink to="/login" onClick={closeMenu}>Log in</NavLink>
                <Link className="button button-dark nav-cta" to="/signup" onClick={closeMenu}>
                  Get started <ArrowUpRight size={15} />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main className="site-main"><Outlet /></main>
      <footer className="site-footer">
        <Brand />
        <Link to="/about">About the project</Link>
        <span className="footer-copy">© {currentYear} AI Script Writer</span>
      </footer>
    </div>
  )
}
