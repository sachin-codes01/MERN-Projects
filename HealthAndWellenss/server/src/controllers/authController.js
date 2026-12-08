import crypto from 'node:crypto'
import Customer, { toCustomerView } from '../models/Customer.js'
import EmailOtp from '../models/EmailOtp.js'
import { EMAIL_REGEX } from '../config/constants.js'
import { httpError } from '../utils/httpError.js'
import { signCustomerToken, signToken } from '../utils/token.js'
import { sendOtpEmail, showEmailDevOtp } from '../utils/email.js'
import { tierFor } from '../services/settingsService.js'
import { verifyGoogleCredential } from '../utils/googleAuth.js'

const TTL = 5 * 60 * 1000
const COOLDOWN = 30 * 1000
const MAX_ATTEMPTS = 5
export const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const hashOtp = (email, purpose, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${purpose}:${otp}`).digest('hex')
const validate = (email, purpose) => {
  if (!email || email.length > 254 || !EMAIL_REGEX.test(email)) throw httpError(400, 'Enter a valid email address')
  if (!['register', 'login'].includes(purpose)) throw httpError(400, 'Invalid request')
}
async function lookup(email, purpose) {
  const matches = await Customer.find({ email }).limit(2)
  if (matches.length > 1) throw httpError(409, 'More than one profile uses this email. Please contact the centre to update your login email.')
  if (purpose === 'register' && matches.length) throw httpError(409, 'This email is already registered. Please log in instead.')
  if (purpose === 'login' && !matches.length) throw httpError(404, 'No account found with this email. Please register or ask the centre to update your existing profile.')
  if (matches[0] && !matches[0].isActive) throw httpError(403, 'Your account is inactive. Please contact the centre.')
  return matches[0]
}

export const sendOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const purpose = req.body?.purpose
  validate(email, purpose)
  await lookup(email, purpose)
  const now = new Date()
  const otp = String(crypto.randomInt(100000, 1000000))
  const codeHash = hashOtp(email, purpose, otp)
  // Unique email/purpose index makes concurrent sends obey the cooldown.
  let record
  try {
    record = await EmailOtp.findOneAndUpdate(
      { email, purpose, lastSentAt: { $lte: new Date(now.getTime() - COOLDOWN) } },
      { $set: { codeHash, attempts: 0, expiresAt: new Date(now.getTime() + TTL), lastSentAt: now } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    )
  } catch (err) {
    if (err.code === 11000) throw httpError(429, 'Please wait 30 seconds before requesting another code.')
    throw err
  }
  try { await sendOtpEmail(email, otp) } catch (err) {
    await EmailOtp.deleteOne({ _id: record._id, codeHash })
    throw err
  }
  res.json({ success: true, message: `Verification code sent to ${email}`, resendIn: 30, ...(showEmailDevOtp() && { devOtp: otp }) })
}

export const verifyOtp = async (req, res) => {
  const email = normalizeEmail(req.body?.email)
  const { purpose, otp } = req.body || {}
  validate(email, purpose)
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw httpError(400, 'Please enter the 6-digit OTP')
  // Reserve one of five attempts atomically, including concurrent requests.
  const record = await EmailOtp.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }, { returnDocument: 'after' },
  )
  if (!record) throw httpError(400, 'This code has expired or reached its attempt limit. Please request a new one.')
  const matches = crypto.timingSafeEqual(Buffer.from(record.codeHash), Buffer.from(hashOtp(email, purpose, otp)))
  if (!matches) throw httpError(400, record.attempts < MAX_ATTEMPTS ? `Incorrect OTP. ${MAX_ATTEMPTS - record.attempts} attempts left.` : 'Too many wrong attempts. Please request a new OTP.')
  const { deletedCount } = await EmailOtp.deleteOne({ _id: record._id, codeHash: record.codeHash, expiresAt: { $gt: new Date() } })
  if (!deletedCount) throw httpError(400, 'This code has already been used or replaced. Please request a new one.')
  const customer = await lookup(email, purpose)
  if (purpose === 'register') return res.json({ success: true, message: 'Email verified', registrationToken: signToken({ email, purpose: 'email-register' }, '30m') })
  res.json({ success: true, message: `Welcome back, ${customer.name.split(' ')[0]}!`, token: signCustomerToken(customer), customer: toCustomerView(customer, await tierFor(customer.visitsCount)) })
}

export const googleAuth = async (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID
  if (!clientId) {
    console.error('Google sign-in is not configured: missing GOOGLE_CLIENT_ID')
    throw httpError(503, 'Google sign-in is not configured on the server yet.')
  }
  const claims = await verifyGoogleCredential(req.body?.credential, clientId)
  const email = normalizeEmail(claims.email)
  const matches = await Customer.find({ email }).limit(2)
  if (matches.length > 1) throw httpError(409, 'More than one profile uses this email. Please contact the centre to update your login email.')

  const customer = matches[0]
  if (customer && !customer.isActive) throw httpError(403, 'Your account is inactive. Please contact the centre.')
  if (customer) {
    return res.json({
      success: true,
      isNew: false,
      message: `Welcome back, ${customer.name.split(' ')[0]}!`,
      token: signCustomerToken(customer),
      customer: toCustomerView(customer, await tierFor(customer.visitsCount)),
    })
  }

  res.json({
    success: true,
    isNew: true,
    email,
    name: typeof claims.name === 'string' ? claims.name.slice(0, 100) : '',
    registrationToken: signToken({ email, purpose: 'email-register', provider: 'google', googleSub: claims.sub }, '30m'),
  })
}
