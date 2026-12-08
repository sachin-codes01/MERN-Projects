import 'dotenv/config'
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import mongoose from 'mongoose'
import app from '../app.js'
import Customer from '../models/Customer.js'
import EmailOtp from '../models/EmailOtp.js'
import { verifyToken } from '../utils/token.js'
import { showEmailDevOtp } from '../utils/email.js'

test('email OTP: delivery failures, cooldown, expiry, attempt limits, single use and registration identity', async () => {
  const dbName = 'email_auth_test_' + crypto.randomUUID().replaceAll('-', '')
  process.env.JWT_SECRET = crypto.randomBytes(48).toString('hex')
  process.env.NODE_ENV = 'development'
  process.env.EMAIL_OTP_DEV_MODE = 'true'
  let server
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017', { dbName, serverSelectionTimeoutMS: 5000 })
    await Promise.all([Customer.init(), EmailOtp.init()])
    server = app.listen(0, '127.0.0.1')
    await new Promise(resolve => server.once('listening', resolve))
    const base = `http://127.0.0.1:${server.address().port}/api`
    let requestNumber = 0
    const post = async (path, body) => {
      // Distinct proxy clients exercise per-email limits independently of the IP limiter.
      const response = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `192.0.2.${++requestNumber}` }, body: JSON.stringify(body) })
      return { status: response.status, body: await response.json() }
    }
    await Customer.create({ customerId: 'TEST-1', name: 'Test Customer', dob: '1990-01-01', mobile: '9876543210', address: 'Test address', email: 'customer@example.test', wellness: { concern: 'Relaxation', bodyArea: 'Full Body' }, consent: { privacy: true } })
    const request = { email: 'customer@example.test', purpose: 'login' }
    assert.equal((await post('/auth/otp/send', { email: 'bad', purpose: 'login' })).status, 400)
    const sent = await post('/auth/otp/send', { ...request, email: ' CUSTOMER@example.test ' })
    assert.equal(sent.status, 200)
    assert.match(sent.body.devOtp, /^\d{6}$/)
    assert.equal((await post('/auth/otp/send', request)).status, 429)
    const attempts = await Promise.all([1, 2].map(() => post('/auth/otp/verify', { ...request, otp: sent.body.devOtp })))
    assert.equal(attempts.filter(r => r.status === 200).length, 1)
    assert.equal(verifyToken(attempts.find(r => r.status === 200).body.token).role, 'customer')
    assert.equal((await post('/auth/otp/verify', { ...request, otp: sent.body.devOtp })).status, 400)
    const next = await post('/auth/otp/send', request)
    const wrong = next.body.devOtp === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) assert.equal((await post('/auth/otp/verify', { ...request, otp: wrong })).status, 400)
    assert.equal((await post('/auth/otp/verify', { ...request, otp: next.body.devOtp })).status, 400)
    await EmailOtp.deleteMany({})
    const expired = await post('/auth/otp/send', request)
    await EmailOtp.updateOne({ email: request.email }, { $set: { expiresAt: new Date(0) } })
    assert.equal((await post('/auth/otp/verify', { ...request, otp: expired.body.devOtp })).status, 400)
    const newUser = { email: 'new@example.test', purpose: 'register' }
    const newCode = await post('/auth/otp/send', newUser)
    const verified = await post('/auth/otp/verify', { ...newUser, otp: newCode.body.devOtp })
    assert.equal(verifyToken(verified.body.registrationToken).email, newUser.email)
    const registered = await post('/customers/register', { registrationToken: verified.body.registrationToken, name: 'New Customer', dob: '1990-01-01', mobile: '9876543211', email: 'spoof@example.test', address: 'Test address', wellness: { concern: 'Relaxation', bodyArea: 'Full Body' }, consent: { privacy: true } })
    assert.equal(registered.status, 201)
    assert.equal(registered.body.customer.email, newUser.email)
    process.env.NODE_ENV = 'production'
    assert.equal(showEmailDevOtp(), false)
    process.env.RESEND_API_KEY = ''
    process.env.RESEND_FROM = ''
    const failed = await post('/auth/otp/send', { email: 'delivery@example.test', purpose: 'register' })
    assert.equal(failed.status, 503)
    assert.equal(failed.body.devOtp, undefined)
    assert.equal(await EmailOtp.countDocuments({ email: 'delivery@example.test' }), 0)
  } finally {
    if (server) await new Promise(resolve => server.close(resolve))
    if (mongoose.connection.name === dbName && dbName.startsWith('email_auth_test_')) await mongoose.connection.dropDatabase()
    await mongoose.disconnect()
  }
})
