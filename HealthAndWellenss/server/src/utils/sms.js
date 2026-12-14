import { httpError } from './httpError.js'

// Dev mode me OTP SMS ki jagah server console me print hota hai (aur screen pe dikhta hai)
export const isOtpDevMode = () => process.env.OTP_DEV_MODE === 'true'

// Production me OTP kabhi bhi response me nahi bhejna
export const showDevOtp = () => isOtpDevMode() && process.env.NODE_ENV !== 'production'

export const sendOtpSms = async (mobile, otp) => {
  if (isOtpDevMode()) {
    console.log(`[DEV OTP] +91 ${mobile} → ${otp}`)
    return
  }
  const apiKey = process.env.SECUREOTP_API_KEY
  if (!apiKey) throw httpError(503, 'Phone verification is not configured. Please contact the centre.')
  const params = new URLSearchParams({ API: apiKey, PHONE: mobile, OTP: otp, APP: process.env.SECUREOTP_APP_NAME || 'Felicity' })
  let response
  try {
    response = await fetch(`https://api.secureotp.cc/?${params}`, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw httpError(503, 'Could not send the verification code. Please try again.')
  }
  if (!response.ok) throw httpError(503, 'The SMS provider could not send your verification code. Please try again.')
  let result
  try { result = await response.json() } catch { throw httpError(503, 'The SMS provider returned an invalid response.') }
  if (String(result.status || '').toUpperCase() !== 'SUCCESS') {
    console.error('SecureOTP rejected an OTP request:', result.message || result.status || 'unknown provider response')
    throw httpError(503, 'The SMS provider could not send your verification code. Please try again.')
  }
}
