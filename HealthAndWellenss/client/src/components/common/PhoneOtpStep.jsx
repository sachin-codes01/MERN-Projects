import { useEffect, useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import OtpInput from './OtpInput.jsx'
import { authApi } from '../../api/index.js'
import { useToast } from '../../context/FeedbackContext.jsx'

const PhoneOtpStep = ({ mobile, purpose = 'register', devOtp: initialDevOtp, resendIn = 30, onVerified, onChangeNumber }) => {
  const [otp, setOtp] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [timer, setTimer] = useState(resendIn)
  const [devOtp, setDevOtp] = useState(initialDevOtp)
  const toast = useToast()
  useEffect(() => {
    if (timer <= 0) return undefined
    const id = setTimeout(() => setTimer(t => t - 1), 1000)
    return () => clearTimeout(id)
  }, [timer])
  const verify = async (code = otp) => {
    if (busy || code.length !== 6) return setError('Please enter the 6-digit OTP')
    setBusy(true); setError('')
    try { onVerified(await authApi.verifyPhoneOtp(mobile, code, purpose)) }
    catch (err) { setError(err.message); setOtp('') }
    finally { setBusy(false) }
  }
  const resend = async () => {
    setBusy(true); setError('')
    try {
      const res = purpose === 'reset' ? await authApi.sendResetOtp(mobile) : await authApi.sendPhoneOtp(mobile)
      setDevOtp(res.devOtp); setTimer(res.resendIn || 30); setOtp(''); toast.success(res.message)
    } catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }
  return <div className="text-center">
    <h2 className="heading text-3xl">Verify your phone</h2>
    <p className="mt-2 text-sm text-muted">We sent a 6-digit code to</p>
    <p className="font-semibold text-ink">+91 {mobile}</p>
    <button type="button" onClick={onChangeNumber} className="mt-1 text-xs font-medium text-brand-500 hover:underline">Change phone number</button>
    {devOtp && <Alert severity="info" sx={{ mt: 3, textAlign: 'left' }}>Test mode: your OTP is <b>{devOtp}</b></Alert>}
    <form className="mt-6" onSubmit={e=>{e.preventDefault();verify()}}>
      <OtpInput value={otp} onChange={v=>{setOtp(v);setError('')}} onComplete={verify} error={Boolean(error)} disabled={busy}/>
      {error&&<p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}
      <p className="mt-5 text-sm text-muted">{timer>0?<>Resend code in 00:{String(timer).padStart(2,'0')}</>:<button type="button" onClick={resend} disabled={busy} className="font-medium text-brand-700 hover:underline">Resend code</button>}</p>
      <Button type="submit" variant="contained" size="large" fullWidth sx={{mt:3}} disabled={busy||otp.length!==6}>{busy?<CircularProgress size={24} color="inherit"/>:'Verify phone'}</Button>
    </form>
  </div>
}
export default PhoneOtpStep
