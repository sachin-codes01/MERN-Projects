import crypto from 'node:crypto'
import Customer, { toCustomerView } from '../models/Customer.js'
import EmailOtp from '../models/EmailOtp.js'
import Otp from '../models/Otp.js'
import { EMAIL_REGEX } from '../config/constants.js'
import { httpError } from '../utils/httpError.js'
import { signCustomerToken, signToken, verifyToken } from '../utils/token.js'
import { sendOtpEmail, showEmailDevOtp } from '../utils/email.js'
import { tierFor } from '../services/settingsService.js'
import { verifyGoogleCredential } from '../utils/googleAuth.js'
import { sendOtpSms, showDevOtp } from '../utils/sms.js'
import { hashPassword, verifyPassword } from '../utils/password.js'

const TTL = 5 * 60 * 1000
const COOLDOWN = 30 * 1000
const MAX_ATTEMPTS = 5
export const normalizeEmail = value => typeof value === 'string' ? value.trim().toLowerCase() : ''
const hashOtp = (email, purpose, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`${email}:${purpose}:${otp}`).digest('hex')
const hashPhoneOtp = (mobile, otp) => crypto.createHmac('sha256', process.env.JWT_SECRET).update(`phone:${mobile}:${otp}`).digest('hex')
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

export const sendPhoneOtp = async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.replace(/\D/g, '') : ''
  const purpose = req.body?.purpose || 'register'
  if (!/^\d{10}$/.test(mobile)) throw httpError(400, 'Enter a valid 10-digit mobile number')
  if (!['register', 'reset'].includes(purpose)) throw httpError(400, 'Invalid request')
  const customerExists = await Customer.exists({ mobile, isActive: true })
  if (purpose === 'register' && customerExists) throw httpError(409, 'This mobile number is already registered. Please log in instead.')
  if (purpose === 'reset' && !customerExists) throw httpError(404, 'No active account found with this phone number.')
  const now = new Date()
  const otp = String(crypto.randomInt(100000, 1000000))
  const codeHash = hashPhoneOtp(mobile, otp)
  let record
  try {
    record = await Otp.findOneAndUpdate(
      { mobile, purpose, lastSentAt: { $lte: new Date(now.getTime() - COOLDOWN) } },
      { $set: { codeHash, attempts: 0, expiresAt: new Date(now.getTime() + TTL), lastSentAt: now } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    )
  } catch (err) {
    if (err.code === 11000) throw httpError(429, 'Please wait 30 seconds before requesting another code.')
    throw err
  }
  try { await sendOtpSms(mobile, otp) } catch (err) {
    await Otp.deleteOne({ _id: record._id, codeHash })
    throw err
  }
  res.json({ success: true, message: `Verification code sent to +91 ${mobile}`, resendIn: 30, ...(showDevOtp() && { devOtp: otp }) })
}

export const verifyPhoneOtp = async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.replace(/\D/g, '') : ''
  const otp = req.body?.otp
  const purpose = req.body?.purpose || 'register'
  if (!/^\d{10}$/.test(mobile)) throw httpError(400, 'Enter a valid 10-digit mobile number')
  if (!['register', 'reset'].includes(purpose)) throw httpError(400, 'Invalid request')
  if (typeof otp !== 'string' || !/^\d{6}$/.test(otp)) throw httpError(400, 'Please enter the 6-digit OTP')
  const record = await Otp.findOneAndUpdate(
    { mobile, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }, { returnDocument: 'after' },
  )
  if (!record) throw httpError(400, 'This code has expired or reached its attempt limit. Please request a new one.')
  if (!crypto.timingSafeEqual(Buffer.from(record.codeHash), Buffer.from(hashPhoneOtp(mobile, otp)))) {
    throw httpError(400, record.attempts < MAX_ATTEMPTS ? `Incorrect OTP. ${MAX_ATTEMPTS - record.attempts} attempts left.` : 'Too many wrong attempts. Please request a new OTP.')
  }
  const { deletedCount } = await Otp.deleteOne({ _id: record._id, codeHash: record.codeHash, expiresAt: { $gt: new Date() } })
  if (!deletedCount) throw httpError(400, 'This code has already been used or replaced. Please request a new one.')
  const tokenPurpose = purpose === 'reset' ? 'phone-reset' : 'phone-register'
  res.json({ success: true, message: 'Phone number verified', phoneVerificationToken: signToken({ mobile, purpose: tokenPurpose }, '30m') })
}

export const loginWithPassword = async (req, res) => {
  const mobile = typeof req.body?.mobile === 'string' ? req.body.mobile.replace(/\D/g, '') : ''
  const password = req.body?.password
  if (!/^\d{10}$/.test(mobile)) throw httpError(400, 'Enter a valid 10-digit mobile number')
  if (typeof password !== 'string' || !password) throw httpError(400, 'Enter your password')
  const customer = await Customer.findOne({ mobile }).select('+passwordHash')
  if (!customer || !customer.isActive || !customer.passwordHash || !(await verifyPassword(password, customer.passwordHash))) {
    throw httpError(401, 'Phone number or password is incorrect. If you forgot your password, reset it using your phone number.')
  }
  res.json({ success: true, message: `Welcome back, ${customer.name.split(' ')[0]}!`, token: signCustomerToken(customer), customer: toCustomerView(customer, await tierFor(customer.visitsCount)) })
}

export const resetPassword = async (req, res) => {
  const token = req.body?.phoneVerificationToken
  const password = req.body?.password
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw httpError(400, 'Password must be at least 8 characters')
  let payload
  try { payload = verifyToken(token) } catch { throw httpError(401, 'Phone verification expired. Please verify your mobile number again.') }
  if (payload.purpose !== 'phone-reset' || !/^\d{10}$/.test(payload.mobile || '')) throw httpError(401, 'Please verify your phone number first.')
  const customer = await Customer.findOne({ mobile: payload.mobile, isActive: true }).select('+passwordHash')
  if (!customer) throw httpError(404, 'No active account found with this phone number.')
  customer.passwordHash = await hashPassword(password)
  await customer.save()
  res.json({ success: true, message: 'Password updated. You can now log in.' })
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
