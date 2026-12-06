import nodemailer from 'nodemailer'
import { httpError } from './httpError.js'

export const showEmailDevOtp = () => process.env.EMAIL_OTP_DEV_MODE === 'true' && process.env.NODE_ENV === 'development'

export async function sendOtpEmail(email, otp) {
  if (showEmailDevOtp()) return
  const { SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_FROM } = process.env
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS || !SMTP_FROM) {
    throw httpError(503, 'Email delivery is not configured yet. Please contact the centre.')
  }
  const port = Number(process.env.SMTP_PORT || 465)
  const transport = nodemailer.createTransport({
    host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
    disableFileAccess: true, disableUrlAccess: true,
  })
  try {
    const result = await transport.sendMail({
      from: SMTP_FROM, to: email,
      subject: 'Your Shree Radhey Shyam verification code',
      text: `Your verification code is ${otp}. It expires in 5 minutes. Do not share this code. If you did not request it, ignore this email.\n\nShree Radhey Shyam Health & Wellness Centre`,
    })
    if (!result.accepted?.length) throw new Error('Recipient rejected')
  } catch {
    throw httpError(503, 'We could not send your verification email. Please try again shortly.')
  } finally { transport.close() }
}
