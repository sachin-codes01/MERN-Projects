import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import AuthShell from '../components/layout/AuthShell.jsx'
import { authApi } from '../api/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/FeedbackContext.jsx'
import { mobileError } from '../utils/validators.js'

const Login = () => {
  const { customer, loginCustomer } = useAuth()
  const [mobile, setMobile] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [sending, setSending] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const requestedRedirect = location.state?.from?.pathname ? `${location.state.from.pathname}${location.state.from.search || ''}` : null
  const redirectTo = customer?.customerType === 'admin' ? '/admin' : requestedRedirect || '/home'
  const phoneValidation = mobileError(mobile)

  if (customer) return <Navigate to={redirectTo} replace />

  const submit = async (e) => {
    e.preventDefault()
    if (sending) return
    const mobileValidation = mobileError(mobile)
    if (mobileValidation) return setError(mobileValidation)
    if (!password) return setError('Enter your password')
    setSending(true); setError('')
    try {
      const res = await authApi.login(mobile, password)
      loginCustomer(res.token, res.customer)
      toast.success(res.message)
      navigate(res.customer.customerType === 'admin' ? '/admin' : redirectTo, { replace: true })
    } catch (err) { setError(err.message) }
    finally { setSending(false) }
  }

  return (
    <AuthShell maxWidth="max-w-full">
      <section className="auth-account-layout auth-account-layout--login">
        <aside className="auth-visual-panel">
          <img src="/images/wellness-support-portrait.png" alt="A welcoming portrait for your wellness journey" fetchPriority="high" />
          <div className="auth-visual-shade" />
          <div className="auth-visual-copy"><span>Your wellbeing matters</span><h2>A calmer moment can be a lovely place to begin.</h2><p>Thoughtful care, at your pace.</p></div>
        </aside>
        <div className="auth-form-panel">
          <header className="auth-account-heading">
            <p className="auth-eyebrow">Welcome back</p>
            <h1>Log In</h1>
            <p>New to our centre? <Link to="/register">Create an account</Link></p>
          </header>
          <form className="auth-account-form auth-login-form" onSubmit={submit} noValidate>
            <TextField
              label="Phone number"
              value={mobile}
              onChange={(e) => { setMobile(e.target.value.replace(/\D/g, '').slice(0, 10)); setError('') }}
              error={Boolean(error && error === phoneValidation)}
              helperText={error === phoneValidation ? error : ' '}
              autoFocus
              autoComplete="tel-national"
              slotProps={{ input: { startAdornment: <InputAdornment position="start">+91</InputAdornment> }, htmlInput: { inputMode: 'numeric', maxLength: 10 } }}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => { setPassword(e.target.value); setError('') }}
              error={error === 'Enter your password'}
              helperText={error === 'Enter your password' ? error : ' '}
              autoComplete="current-password"
              slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((v) => !v)} edge="end" size="small">{showPassword ? <VisibilityOff /> : <Visibility />}</IconButton></InputAdornment> } }}
            />
            <div className="auth-forgot-row"><Link to="/forgot-password">Forgot password?</Link></div>
            <Button type="submit" variant="contained" size="large" disabled={sending}>
              {sending ? <CircularProgress size={22} color="inherit" /> : 'Submit'}
            </Button>
            {error && error !== phoneValidation && error !== 'Enter your password' && <p className="auth-form-error" role="alert">{error}</p>}
          </form>
        </div>
      </section>
    </AuthShell>
  )
}

export default Login
