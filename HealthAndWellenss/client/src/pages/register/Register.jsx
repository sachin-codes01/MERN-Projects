import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import IconButton from '@mui/material/IconButton'
import Step from '@mui/material/Step'
import StepLabel from '@mui/material/StepLabel'
import Stepper from '@mui/material/Stepper'
import ArrowBack from '@mui/icons-material/ArrowBack'
import AuthShell from '../../components/layout/AuthShell.jsx'
import PhoneOtpStep from '../../components/common/PhoneOtpStep.jsx'
import PersonalStep from './PersonalStep.jsx'
import WellnessStep from './WellnessStep.jsx'
import ConsentStep from './ConsentStep.jsx'
import { authApi } from '../../api/index.js'
import { useAuth } from '../../context/AuthContext.jsx'
import { useToast } from '../../context/FeedbackContext.jsx'

const DRAFT_KEY = 'srs_email_registration_draft'
const STEP_LABELS = ['Personal & verification', 'Wellness', 'Consent']
const STEP_INDEX = { personal: 0, phoneOtp: 0, wellness: 1, consent: 2 }

const EMPTY = {
  name: '',
  dob: '',
  mobile: '',
  address: '',
  email: '',
  concern: '',
  bodyArea: '',
  details: '',
  history: '',
  privacy: false,
  followUp: true,
  promotional: false,
  password: '',
  confirmPassword: '',
}

// Refresh pe form ka data na jaaye isliye sessionStorage me draft (tab band hote hi saaf)
const loadDraft = () => {
  try {
    return JSON.parse(sessionStorage.getItem(DRAFT_KEY)) || null
  } catch {
    return null
  }
}

// Naya customer: Personal details → phone verification → wellness → consent → QR success
const Register = () => {
  const draft = loadDraft()
  const [form, setForm] = useState(() => draft?.form || EMPTY)
  const [step, setStep] = useState(!draft?.form?.password ? 'personal' : ['otp', 'phoneOtp'].includes(draft.step) ? 'personal' : draft.step || 'personal')
  // Kis number ka OTP verify hua aur uska token (30 min valid)
  const [verified, setVerified] = useState(() => draft?.verified || { mobile: '', phoneToken: '' })
  const [phoneOtpInfo, setPhoneOtpInfo] = useState(null)
  const { customer, loginCustomer } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ form: { ...form, password: '', confirmPassword: '' }, step, verified }))
    } catch {
      // storage band — koi baat nahi
    }
  }, [form, step, verified])

  if (customer && step !== 'consent') return <Navigate to="/home" replace />

  const update = (changes) => setForm((f) => ({ ...f, ...changes }))

  const startPhoneVerification = async () => {
    if (verified.phoneToken && verified.mobile === form.mobile) { setStep('wellness'); return }
    const res = await authApi.sendPhoneOtp(form.mobile)
    toast.success(res.message)
    setPhoneOtpInfo(res)
    setStep('phoneOtp')
  }

  const afterPersonal = startPhoneVerification

  const onPhoneOtpVerified = (res) => {
    setVerified(v => ({ ...v, mobile: form.mobile, phoneToken: res.phoneVerificationToken }))
    toast.success('Phone number verified')
    setStep('wellness')
  }

  const submit = async () => {
    const res = await authApi.register({
      phoneVerificationToken: verified.phoneToken,
      name: form.name.trim(),
      password: form.password,
      mobile: form.mobile,
      dob: form.dob,
      address: form.address.trim(),
      email: form.email.trim(),
      wellness: { concern: form.concern, bodyArea: form.bodyArea, details: form.details, history: form.history },
      consent: { privacy: form.privacy, followUp: form.followUp, promotional: form.promotional },
    })
    try {
      sessionStorage.removeItem(DRAFT_KEY)
    } catch {
      // ignore
    }
    loginCustomer(res.token, res.customer)
    navigate('/register/success', { replace: true })
  }

  // Verification expire ho gaya to wapas OTP pe
  const onVerificationExpired = () => {
    setVerified({ mobile: '', phoneToken: '' })
    setStep('personal')
  }

  const goBack = () => {
    if (step === 'personal') navigate('/')
    else if (step === 'phoneOtp' || step === 'wellness') setStep('personal')
    else setStep('wellness')
  }

  return (
    <AuthShell maxWidth="max-w-full" compact>
      <div className={`auth-account-layout auth-account-layout--signup ${step === 'personal' ? '' : 'auth-account-layout--form-only'}`}>
        {step === 'personal' && <aside className="auth-visual-panel">
          <img src="/images/wellness-support-portrait.png" alt="A welcoming portrait for your wellness journey" fetchPriority="high" />
          <div className="auth-visual-shade" />
          <div className="auth-visual-copy"><span>Care that starts with you</span><h2>Make space for your wellbeing.</h2><p>Share only what helps us support you, one step at a time.</p></div>
        </aside>}
        <div className="auth-form-panel">
        <header className="auth-account-heading">
          <p className="auth-eyebrow">A warm welcome awaits</p>
          <h1>Create your account</h1>
          <p>Already have an account? <Link to="/login">Log In</Link></p>
        </header>
      <div className="auth-account-form">
        <div className="mb-4 flex items-center gap-2">
          <IconButton onClick={goBack} aria-label="Go back" sx={{ ml: -1 }}>
            <ArrowBack />
          </IconButton>
          <p className="text-sm font-medium text-muted">New Customer Registration</p>
        </div>

        <Stepper activeStep={STEP_INDEX[step] ?? 0} alternativeLabel sx={{ mb: 4 }}>
          {STEP_LABELS.map((label) => (
            <Step key={label}>
              <StepLabel>{label}</StepLabel>
            </Step>
          ))}
        </Stepper>

        {step === 'personal' && (
          <>
            <PersonalStep form={form} update={update} onNext={afterPersonal} />
          </>
        )}
        {step === 'phoneOtp' && <PhoneOtpStep mobile={form.mobile} devOtp={phoneOtpInfo?.devOtp} resendIn={phoneOtpInfo?.resendIn} onVerified={onPhoneOtpVerified} onChangeNumber={() => setStep('personal')} />}
        {step === 'wellness' && <WellnessStep form={form} update={update} onBack={() => setStep('personal')} onNext={() => setStep('consent')} />}
        {step === 'consent' && <ConsentStep form={form} update={update} onSubmit={submit} onExpired={onVerificationExpired} onBack={() => setStep('wellness')} />}

      </div>
        </div>
      </div>
    </AuthShell>
  )
}

export default Register
