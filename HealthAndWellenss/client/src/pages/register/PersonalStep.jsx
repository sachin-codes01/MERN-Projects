import { useState } from 'react'
import Alert from '@mui/material/Alert'
import Button from '@mui/material/Button'
import CircularProgress from '@mui/material/CircularProgress'
import InputAdornment from '@mui/material/InputAdornment'
import IconButton from '@mui/material/IconButton'
import TextField from '@mui/material/TextField'
import Visibility from '@mui/icons-material/Visibility'
import VisibilityOff from '@mui/icons-material/VisibilityOff'
import { ageFromDob, todayStr } from '../../utils/format.js'
import { onlyDigits, validatePersonal } from '../../utils/validators.js'

// Step 1: naam, DOB, mobile, address, email — har field ka error uske neeche dikhta hai
const PersonalStep = ({ form, update, onNext }) => {
  const [errors, setErrors] = useState({})
  const [touched, setTouched] = useState({})
  const [serverError, setServerError] = useState('')
  const [loading, setLoading] = useState(false)
  const [showPasswords, setShowPasswords] = useState(false)

  const validateForm = (values) => {
    const next = validatePersonal(values)
    if (!next.dob && ageFromDob(values.dob) < 12) next.dob = 'You must be 12 or older to create an account'
    if (!values.password || values.password.length < 8) next.password = 'Use at least 8 characters'
    if (values.password !== values.confirmPassword) next.confirmPassword = 'Passwords do not match'
    return next
  }

  // Field chhodte hi (blur) us field ko check karo — submit ka wait nahi
  const blur = (field) => {
    setTouched((t) => ({ ...t, [field]: true }))
    setErrors(validateForm(form))
  }

  const change = (field, value) => {
    update({ [field]: value })
    setServerError('')
    if (touched[field]) setErrors(validateForm({ ...form, [field]: value }))
  }

  const fieldProps = (field) => ({
    value: form[field],
    onChange: (e) => change(field, e.target.value),
    onBlur: () => blur(field),
    error: Boolean(touched[field] && errors[field]),
    helperText: (touched[field] && errors[field]) || ' ',
  })

  const submit = async (e) => {
    e.preventDefault()
    const errs = validateForm(form)
    setErrors(errs)
    setTouched({ name: true, dob: true, mobile: true, address: true, email: true, password: true, confirmPassword: true })
    if (Object.keys(errs).length) return

    setLoading(true)
    try {
      await onNext()
    } catch (err) {
      setServerError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate>
      <h2 className="heading mb-4 text-2xl">Create your account</h2>
      {serverError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {serverError}
        </Alert>
      )}
      <div className="grid min-w-0 gap-x-4 [&>*]:min-w-0 sm:grid-cols-2">
        <div>
          <TextField label="Full Name" required placeholder="Enter your full name" autoComplete="name" {...fieldProps('name')} />
        </div>
        <TextField
          label="Date of Birth"
          type="date"
          required
          {...fieldProps('dob')}
          helperText={(touched.dob && errors.dob) || (ageFromDob(form.dob) !== null ? `Age: ${ageFromDob(form.dob)} years` : 'Your age is calculated from your date of birth')}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: todayStr(), min: '1900-01-01' } }}
        />
        <TextField
          label="Mobile Number"
          required
          {...fieldProps('mobile')}
          onChange={(e) => change('mobile', onlyDigits(e.target.value))}
          slotProps={{
            input: { startAdornment: <InputAdornment position="start">+91</InputAdornment> },
            htmlInput: { inputMode: 'numeric', autoComplete: 'tel-national' },
          }}
        />
        <div className="auth-signup-email">
          <TextField label="Email Address" required type="email" placeholder="For direct updates and information" autoComplete="email" {...fieldProps('email')} />
        </div>
        <div className="auth-signup-address sm:col-span-2">
          <TextField label="Address" required placeholder="House no., street, city" multiline minRows={2} autoComplete="street-address" {...fieldProps('address')} />
        </div>
        <TextField
          label="Password"
          required
          type={showPasswords ? 'text' : 'password'}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          value={form.password || ''}
          onChange={(e) => change('password', e.target.value)}
          onBlur={() => blur('password')}
          error={Boolean(touched.password && errors.password)}
          helperText={(touched.password && errors.password) || ' '}
          slotProps={{ input: { endAdornment: <InputAdornment position="end"><IconButton aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'} size="small" onClick={() => setShowPasswords(v => !v)} edge="end">{showPasswords ? <VisibilityOff /> : <Visibility />}</IconButton></InputAdornment> } }}
        />
        <TextField
          label="Confirm password"
          required
          type={showPasswords ? 'text' : 'password'}
          placeholder="Re-enter password"
          autoComplete="new-password"
          value={form.confirmPassword || ''}
          onChange={(e) => change('confirmPassword', e.target.value)}
          onBlur={() => blur('confirmPassword')}
          error={Boolean(touched.confirmPassword && errors.confirmPassword)}
          helperText={(touched.confirmPassword && errors.confirmPassword) || ' '}
        />
      </div>
      <p className="auth-signup-note">You must be 12 or older. We’ll verify your phone by text before creating your account.</p>
      <Button type="submit" variant="contained" size="large" disabled={loading}>
        {loading ? <CircularProgress size={24} color="inherit" /> : 'Verify phone and sign up'}
      </Button>
    </form>
  )
}

export default PersonalStep
