import Customer, { toCustomerView } from '../models/Customer.js'
import { httpError } from '../utils/httpError.js'
import { isValidDateStr, todayStr } from '../utils/dates.js'
import { makeCustomerId, nextSequence } from '../utils/ids.js'
import { signCustomerToken, verifyToken } from '../utils/token.js'
import { tierFor } from '../services/settingsService.js'
import { notifyCustomer, notifyStaff } from '../services/notificationService.js'
import { hashPassword } from '../utils/password.js'
import { EMAIL_REGEX } from '../config/constants.js'

const validateDob = (dob) => {
  if (!isValidDateStr(dob) || dob > todayStr() || dob < '1900-01-01') {
    throw httpError(400, 'Please enter a valid date of birth')
  }
  const today = todayStr()
  const age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0)
  if (age < 12) throw httpError(400, 'You must be 12 or older to create an account')
}

// Wellness form se sirf ye 4 fields lete hain
const pickWellness = (w = {}) => ({
  concern: w.concern,
  bodyArea: w.bodyArea,
  details: w.details || '',
  history: w.history || '',
})

// POST /api/customers/register — OTP verify ke baad poora form yahan aata hai
export const register = async (req, res) => {
  const { registrationToken, phoneVerificationToken, name, dob, gender, address, mobile, email, password, wellness, consent } = req.body || {}
  const normalizedMobile = typeof mobile === 'string' ? mobile.replace(/\D/g, '') : ''
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

  let payload = null
  if (registrationToken) {
    try { payload = verifyToken(registrationToken) } catch {
      throw httpError(401, 'Email verification expired. Please verify your email again.')
    }
    if (payload.purpose !== 'email-register' || !payload.email) throw httpError(401, 'Please verify your email first.')
  }
  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) throw httpError(400, 'Enter a valid email address')
  if (payload?.email && payload.email !== normalizedEmail) throw httpError(401, 'Please use the email address you verified.')
  if (phoneVerificationToken && (typeof password !== 'string' || password.length < 8 || password.length > 128)) throw httpError(400, 'Password must be at least 8 characters')
  if (password !== undefined && (typeof password !== 'string' || password.length < 8 || password.length > 128)) throw httpError(400, 'Password must be at least 8 characters')
  if (phoneVerificationToken) {
    let phonePayload
    try { phonePayload = verifyToken(phoneVerificationToken) } catch { throw httpError(401, 'Phone verification expired. Please verify your mobile number again.') }
    if (phonePayload.purpose !== 'phone-register' || phonePayload.mobile !== normalizedMobile) throw httpError(401, 'Please verify the mobile number on your profile.')
  } else if (!payload) {
    throw httpError(401, 'Please verify your phone number before creating an account.')
  }
  if (!consent?.privacy) throw httpError(400, 'Please accept the Privacy Policy and Terms to continue')
  validateDob(dob)
  await Customer.init()

  if (await Customer.exists({ $or: [{ mobile: normalizedMobile }, { email: normalizedEmail }] })) {
    throw httpError(409, 'An account already exists. Please log in with your registered phone number or contact the centre.')
  }

  // Pehle validate karo, phir hi ID number lo — warna galat form pe bhi number barbaad hota
  const customer = new Customer({
    customerId: 'pending',
    name,
    dob,
    gender: gender || '',
    mobile: normalizedMobile,
    address,
    email: normalizedEmail,
    customerType: 'customer',
    profileImage: '',
    ...(password ? { passwordHash: await hashPassword(password) } : {}),
    wellness: pickWellness(wellness),
    consent: {
      privacy: true,
      followUp: Boolean(consent.followUp),
      promotional: Boolean(consent.promotional),
      acceptedAt: new Date(),
    },
  })
  await customer.validate()
  customer.customerId = makeCustomerId(await nextSequence('customer'))
  await customer.save()

  notifyCustomer(customer._id, {
    type: 'registration',
    title: 'Welcome to our wellness family!',
    message: `Your Customer ID is ${customer.customerId}. Show your QR code at the centre for quick check-in.`,
    link: '/profile',
  })
  notifyStaff({
    type: 'registration',
    title: 'New registration',
    message: `${customer.name} (${customer.customerId}) registered — concern: ${customer.wellness.concern}`,
    link: `/admin/customers/${customer._id}`,
  })

  res.status(201).json({
    success: true,
    message: 'Registration successful',
    token: signCustomerToken(customer),
    customer: toCustomerView(customer, await tierFor(0)),
  })
}

// GET /api/customers/me
export const getMe = async (req, res) => {
  const c = req.customer
  res.json({ success: true, data: toCustomerView(c, await tierFor(c.visitsCount)) })
}

// PATCH /api/customers/me — profile edit (mobile number nahi badal sakta)
export const updateMe = async (req, res) => {
  const { name, dob, gender, address, email, wellness, consent } = req.body || {}
  const c = req.customer

  if (dob !== undefined) {
    validateDob(dob)
    c.dob = dob
  }
  if (name !== undefined) c.name = name
  if (gender !== undefined) c.gender = gender
  if (address !== undefined) c.address = address
  if (email !== undefined && email.trim().toLowerCase() !== c.email) throw httpError(400, 'Your login email cannot be changed here. Please contact the centre.')
  if (wellness) c.wellness = { ...c.wellness.toObject(), ...pickWellness({ ...c.wellness.toObject(), ...wellness }) }
  if (consent) {
    if (consent.followUp !== undefined) c.consent.followUp = Boolean(consent.followUp)
    if (consent.promotional !== undefined) c.consent.promotional = Boolean(consent.promotional)
  }

  await c.save()
  res.json({ success: true, message: 'Profile updated', data: toCustomerView(c, await tierFor(c.visitsCount)) })
}

// GET /api/customers/scan/:customerId — QR scan pe public ko sirf naam + ID (health data private)
export const scanLookup = async (req, res) => {
  const customer = await Customer.findOne({ customerId: req.params.customerId.toUpperCase() })
    .select('customerId name')
    .lean()
  if (!customer) throw httpError(404, 'No customer found for this QR code')

  const [first, ...rest] = customer.name.split(' ')
  const lastInitial = rest.length ? ` ${rest.at(-1)[0]}.` : ''
  res.json({ success: true, data: { customerId: customer.customerId, displayName: `${first}${lastInitial}` } })
}
