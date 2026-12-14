import { Link } from 'react-router-dom'
import Button from '@mui/material/Button'
import Logo from '../brand/Logo.jsx'
import { useSettings } from '../../context/SettingsContext.jsx'
import './AuthShell.css'

// Shared public header, centered account flow and centre details footer.
const AuthShell = ({ children, maxWidth = 'max-w-md', compact = false }) => {
  const { settings } = useSettings()
  return <div className={`auth-shell ${compact ? 'auth-shell--compact' : ''}`}>
    <header className="auth-public-header"><Link to="/welcome" aria-label={`${settings.centreName} home`}><Logo size="sm" websiteName={settings.centreName}/></Link><nav><Link to="/therapies">Our services</Link><a href="/welcome#specialties">Wellness support</a><a href="/welcome#contact">Contact</a></nav><div><Button component={Link} to="/register" variant="contained">Sign Up</Button><Button component={Link} to="/login" variant="outlined">Login</Button></div></header>
    <main className="auth-public-main"><div className={`auth-public-content ${maxWidth}`}>{children}</div></main>
    <footer className="auth-public-footer">
      <div className="auth-public-footer-inner">
        <div className="auth-footer-brand"><Link to="/welcome" aria-label={`${settings.centreName} home`}><Logo size="sm" websiteName={settings.centreName}/></Link><p>Care that meets you with warmth, respect and understanding.</p>{settings.address&&<small>{settings.address}</small>}</div>
        <div className="auth-footer-links"><h2>Explore</h2><Link to="/welcome#care">Our care</Link><Link to="/therapies">Therapies</Link><Link to="/welcome#specialties">Wellness support</Link><Link to="/welcome#journal">Wellness hub</Link></div>
        <div className="auth-footer-contact"><h2>We’re here to help</h2><p>Questions about your account or a visit? Get in touch with our team.</p>{settings.email&&<a href={`mailto:${settings.email}`}>{settings.email}</a>}{settings.phone&&<a href={`tel:${settings.phone}`}>{settings.phone}</a>}{settings.openingHours&&<small>{settings.openingHours}</small>}</div>
        <div className="auth-footer-cta"><h2>Take the next step</h2><p>Find the support that feels right for you.</p><Button component={Link} to="/therapies" variant="contained">Explore therapies</Button></div>
      </div>
      <div className="auth-footer-bottom"><span>If you are in immediate danger, contact your local emergency services.</span><span>© {new Date().getFullYear()} {settings.centreName}. All rights reserved.</span></div>
    </footer>
  </div>
}
export default AuthShell
