import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import TextField from '@mui/material/TextField'
import AuthShell from '../components/layout/AuthShell.jsx'
import OtpStep from '../components/common/OtpStep.jsx'
import GoogleSignInButton from '../components/common/GoogleSignInButton.jsx'
import { authApi } from '../api/index.js'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../context/FeedbackContext.jsx'
import { emailError } from '../utils/validators.js'

// Purana customer: email number → OTP → dashboard
const Login = () => {
  const { customer, loginCustomer } = useAuth()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [otpInfo, setOtpInfo] = useState(null) // OTP bhejne ke baad { devOtp, resendIn }
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()
  const redirectTo = location.state?.from?.pathname ? `${location.state.from.pathname}${location.state.from.search || ''}` : '/home'

  if (customer && !otpInfo) return <Navigate to={redirectTo} replace />

  const sendOtp = async (e) => {
    e.preventDefault()
    if (sending) return
    const normalizedEmail = email.trim().toLowerCase()
    const err = emailError(normalizedEmail, true)
    if (err) return setError(err)
    setSending(true)
    try {
      const res = await authApi.sendOtp(normalizedEmail, 'login')
      setEmail(normalizedEmail)
      setOtpInfo(res)
      toast.success(res.message)
    } catch (err) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  const onVerified = (res) => {
    loginCustomer(res.token, res.customer)
    toast.success(res.message)
    navigate(redirectTo, { replace: true })
  }

  const onGoogleCredential = async (credential) => {
    const res = await authApi.google(credential)
    if (res.isNew) {
      navigate('/register', { state: { googleRegistration: res } })
      return
    }
    loginCustomer(res.token, res.customer)
    toast.success(res.message)
    navigate(redirectTo, { replace: true })
  }

  return (
    <AuthShell>
      <div className="surface px-6 py-8 sm:px-10">
        {otpInfo ? (
          <OtpStep email={email} purpose="login" devOtp={otpInfo.devOtp} resendIn={otpInfo.resendIn} onVerified={onVerified} onChangeEmail={() => setOtpInfo(null)} />
        ) : (
          <form onSubmit={sendOtp} noValidate>
            <div className="text-center">
              <h1 className="heading text-3xl">Welcome Back</h1>
              <p className="mt-2 text-sm text-muted">Please enter your registered email address to access your profile.</p>
            </div>
            <TextField
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setError('')
              }}
              error={Boolean(error)}
              helperText={error || ' '}
              autoFocus
              sx={{ mt: 4 }}
              slotProps={{

                htmlInput: { inputMode: 'email', autoComplete: 'email' },
              }}
            />
            <Button type="submit" variant="contained" size="large" fullWidth sx={{ mt: 1 }} disabled={sending}>
              {sending ? <CircularProgress size={24} color="inherit" /> : 'Get OTP'}
            </Button>
            <p className="mt-4 text-center text-xs uppercase tracking-wider text-muted">or</p>
            <GoogleSignInButton mode="signin" onCredential={onGoogleCredential} />
            <p className="mt-6 text-center text-sm text-muted">
              New to our centre?{' '}
              <Link to="/register" className="font-medium text-brand-700 hover:underline">
                Register Now
              </Link>
            </p>
          </form>
        )}
      </div>
    </AuthShell>
  )
}

export default Login
