import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import IconButton from '@mui/material/IconButton'
import InputAdornment from '@mui/material/InputAdornment'
import TextField from '@mui/material/TextField'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import AuthShell from '../components/layout/AuthShell.jsx'
import PhoneOtpStep from '../components/common/PhoneOtpStep.jsx'
import { authApi } from '../api/index.js'
import { useToast } from '../context/FeedbackContext.jsx'
import { mobileError } from '../utils/validators.js'

const ForgotPassword = () => {
  const [step, setStep] = useState('phone')
  const [mobile, setMobile] = useState('')
  const [otpInfo, setOtpInfo] = useState(null)
  const [verificationToken, setVerificationToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const toast = useToast()

  const sendOtp = async (e) => {
    e.preventDefault()
    const validation = mobileError(mobile)
    if (validation) return setError(validation)
    setBusy(true); setError('')
    try {
      const response = await authApi.sendResetOtp(mobile)
      setOtpInfo(response); setStep('otp'); toast.success(response.message)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  const onVerified = (response) => {
    setVerificationToken(response.phoneVerificationToken)
    setStep('password')
    toast.success('Phone number verified')
  }

  const updatePassword = async (e) => {
    e.preventDefault()
    if (password.length < 8) return setError('Use at least 8 characters for your password')
    if (password !== confirmPassword) return setError('Passwords do not match')
    setBusy(true); setError('')
    try {
      const response = await authApi.resetPassword(verificationToken, password)
      toast.success(response.message)
      navigate('/login', { replace: true })
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  return <AuthShell maxWidth="max-w-full">
    <section className="auth-account-page auth-account-page--login auth-reset-page">
      <header className="auth-account-heading">
        <h1>Reset password</h1>
        <p>Remembered it? <Link to="/login">Log In</Link></p>
      </header>
      <div className="auth-account-grid auth-account-grid--single">
        <div className="auth-account-form">
          {step === 'phone' && <form onSubmit={sendOtp} noValidate>
            <p className="auth-account-form-intro">Enter the phone number linked to your account. We’ll text you a verification code.</p>
            <TextField label="Phone number" value={mobile} onChange={e => { setMobile(e.target.value.replace(/\D/g, '').slice(0, 10)); setError('') }} error={Boolean(error)} helperText={error || ' '} autoFocus autoComplete="tel-national" slotProps={{ input: { startAdornment: <InputAdornment position="start">+91</InputAdornment> }, htmlInput: { inputMode: 'numeric', maxLength: 10 } }} />
            <Button type="submit" variant="contained" disabled={busy}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Send verification code'}</Button>
          </form>}
          {step === 'otp' && <PhoneOtpStep mobile={mobile} purpose="reset" devOtp={otpInfo?.devOtp} resendIn={otpInfo?.resendIn} onVerified={onVerified} onChangeNumber={() => setStep('phone')} />}
          {step === 'password' && <form onSubmit={updatePassword} noValidate>
            <p className="auth-account-form-intro">Choose a new password for +91 {mobile}.</p>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField label="New password" type={showPassword ? 'text' : 'password'} value={password} onChange={e => { setPassword(e.target.value); setError('') }} autoComplete="new-password" helperText="Use at least 8 characters" slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)} edge="end" size="small">{showPassword ? <VisibilityOff /> : <Visibility />}</IconButton></InputAdornment> } }} />
            <TextField label="Confirm password" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={e => { setConfirmPassword(e.target.value); setError('') }} autoComplete="new-password" />
            <Button type="submit" variant="contained" disabled={busy}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Update password'}</Button>
          </form>}
        </div>
      </div>
    </section>
  </AuthShell>
}

export default ForgotPassword
