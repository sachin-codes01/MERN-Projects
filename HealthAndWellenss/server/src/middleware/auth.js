import Customer from '../models/Customer.js'
import Staff from '../models/Staff.js'
import { httpError } from '../utils/httpError.js'
import { verifyToken } from '../utils/token.js'

// "Authorization: Bearer <token>" header se token nikaalta hai
const readToken = (req) => {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  if (!token) throw httpError(401, 'Please log in to continue')
  return verifyToken(token)
}

// Sirf logged-in customer aage ja sakta hai — req.customer me poora customer milta hai
export const protectCustomer = async (req, res, next) => {
  const payload = readToken(req)
  if (payload.role !== 'customer') throw httpError(401, 'Please log in to continue')
  const { id } = payload
  const customer = await Customer.findById(id)
  if (!customer || !customer.isActive) throw httpError(401, 'Your session has ended. Please log in again.')
  req.customer = customer
  next()
}

// Sirf staff/admin — req.staff me staff user
export const protectStaff = async (req, res, next) => {
  const payload = readToken(req)
  if (payload.role === 'staff') {
    const staff = await Staff.findById(payload.id)
    if (!staff || !staff.isActive) throw httpError(401, 'Your session has ended. Please log in again.')
    req.staff = staff
  } else if (payload.role === 'customer') {
    // Customer admin access is sourced from MongoDB each request, so Atlas role changes
    // take effect immediately and a browser cannot grant itself admin privileges.
    const customer = await Customer.findById(payload.id).select('name email customerType isActive')
    if (!customer || !customer.isActive || customer.customerType !== 'admin') {
      throw httpError(403, 'Administrator access is not enabled for this account.')
    }
    req.staff = {
      _id: customer._id,
      name: customer.name,
      email: customer.email,
      role: 'admin',
      isActive: customer.isActive,
      customerAdmin: true,
    }
  } else {
    throw httpError(401, 'Please log in to continue')
  }
  next()
}

// Settings, staff, offers jaise kaam sirf admin kar sakta hai
export const adminOnly = (req, res, next) => {
  if (req.staff?.role !== 'admin') throw httpError(403, 'Only admins can do this')
  next()
}
