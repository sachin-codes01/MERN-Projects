import { httpError } from './httpError.js'

const RESEND_EMAILS_URL = 'https://api.resend.com/emails'

export const showEmailDevOtp = () => process.env.EMAIL_OTP_DEV_MODE === 'true' && process.env.NODE_ENV === 'development'

export async function sendOtpEmail(email, otp) {
  if (showEmailDevOtp()) return

  const { RESEND_API_KEY, RESEND_FROM } = process.env
  const missing = [
    ['RESEND_API_KEY', RESEND_API_KEY],
    ['RESEND_FROM', RESEND_FROM],
  ].filter(([, value]) => !value).map(([key]) => key)
  if (missing.length) {
    console.error('Resend OTP email is not configured', { missing })
    throw httpError(503, `Email delivery is not configured on the server. Missing: ${missing.join(', ')}.`)
  }

  const subject = 'Your Shree Radhey Shyam verification code'
  const text = `Your verification code is ${otp}. It expires in 5 minutes. Do not share this code. If you did not request it, ignore this email.\n\nShree Radhey Shyam Health & Wellness Centre`
  const html = `<div style="font-family:Arial,sans-serif;color:#143522;max-width:560px;margin:0 auto;padding:24px"><h1 style="font-size:22px">Shree Radhey Shyam Health &amp; Wellness Centre</h1><p>Your email verification code is:</p><p style="font-size:32px;font-weight:700;letter-spacing:6px">${otp}</p><p>This code expires in 5 minutes. Do not share it. If you did not request it, you can ignore this email.</p></div>`

  let response
  try {
    response = await fetch(RESEND_EMAILS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from: RESEND_FROM, to: [email], subject, text, html }),
      signal: AbortSignal.timeout(10000),
    })
  } catch (err) {
    // Do not log request headers, credentials, recipient addresses, or OTPs.
    console.error('Resend OTP request failed', { name: err.name, code: err.code })
    throw httpError(503, 'We could not reach the email service. Please try again shortly.')
  }

  if (!response.ok) {
    const result = await response.json().catch(() => ({}))
    console.error('Resend rejected OTP email', {
      status: response.status,
      name: result.name,
      message: result.message,
    })
    throw httpError(503, 'The email service rejected the message. Check the Resend API key and verified sender domain.')
  }
}
