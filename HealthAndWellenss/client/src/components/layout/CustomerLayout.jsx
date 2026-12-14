import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import HomeOutlined from '@mui/icons-material/HomeOutlined'
import PersonOutline from '@mui/icons-material/PersonOutlined'
import EventNoteOutlined from '@mui/icons-material/EventNoteOutlined'
import ForumOutlined from '@mui/icons-material/ForumOutlined'
import SpaOutlined from '@mui/icons-material/SpaOutlined'
import HelpOutlineOutlined from '@mui/icons-material/HelpOutlineOutlined'
import Logout from '@mui/icons-material/Logout'
import Logo from '../brand/Logo.jsx'
import NotificationBell from '../common/NotificationBell.jsx'
import { useAuth } from '../../context/AuthContext.jsx'
import { useConfirm, useToast } from '../../context/FeedbackContext.jsx'
import { useSettings } from '../../context/SettingsContext.jsx'

const NAV = [
  { to: '/home', label: 'Dashboard', icon: <HomeOutlined/> },
  { to: '/profile', label: 'Profile', icon: <PersonOutline/> },
  { to: '/appointments', label: 'Sessions', icon: <EventNoteOutlined/> },
  { to: '/history', label: 'My visits', icon: <ForumOutlined/> },
  { to: '/more', label: 'Self care', icon: <SpaOutlined/> },
  { to: '/therapies', label: 'Explore support', icon: <HelpOutlineOutlined/> },
]

const CustomerLayout = () => {
  const { customer, logoutCustomer } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const confirm = useConfirm()
  const toast = useToast()
  const logout = async () => {
    if (!await confirm({ title: 'Log out?', message: 'You can log in again anytime.', confirmText: 'Log out' })) return
    logoutCustomer(); toast.info('You have been logged out'); navigate('/')
  }
  return <div className={`customer-site ${customer ? 'customer-site--signed-in' : ''}`}>
    {customer ? <>
      <aside className="customer-sidebar"><Link to="/home" className="customer-sidebar-logo"><Logo size="sm" websiteName={settings.centreName}/></Link><nav aria-label="Dashboard navigation">{NAV.map(n=><NavLink key={n.to} to={n.to} className={({isActive})=>`customer-sidebar-link ${isActive?'is-active':''}`}>{n.icon}<span>{n.label}</span></NavLink>)}</nav><div className="customer-sidebar-bottom"><p>Here whenever you need us.</p><Button onClick={logout} startIcon={<Logout/>}>Log out</Button></div></aside>
      <div className="customer-workspace"><header className="customer-topbar"><Link to="/home" aria-label={`${settings.centreName} home`}><Logo size="sm" websiteName={settings.centreName}/></Link><div className="customer-topbar-tools"><span className="customer-user-name">Hello, {customer.name.split(' ')[0]}</span><NotificationBell role="customer"/></div></header><main className="customer-main"><Outlet/></main></div>
      <nav className="customer-mobile-nav" aria-label="Dashboard navigation">{NAV.map(n=><NavLink key={n.to} to={n.to} className={({isActive})=>isActive?'is-active':''}>{n.icon}<span>{n.label}</span></NavLink>)}</nav>
    </> : <>
      <header className="customer-public-header"><Link to="/welcome" aria-label={`${settings.centreName} home`}><Logo size="sm" websiteName={settings.centreName}/></Link><nav><Link to="/therapies">Our care</Link><a href="/welcome#specialties">Specialties</a><a href="/welcome#journal">Wellness hub</a></nav><div><Button component={Link} to="/register" variant="contained">Sign Up</Button><Button component={Link} to="/login" variant="outlined">Login</Button></div></header><main className="customer-public-main"><Outlet/></main><footer className="customer-public-footer"><span>© {new Date().getFullYear()} {settings.centreName}</span><span>{settings.phone}</span><span>{settings.email}</span></footer>
    </>}
  </div>
}
export default CustomerLayout
