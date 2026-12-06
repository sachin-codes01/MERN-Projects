import mongoose from 'mongoose'

// Separate collection leaves legacy SMS challenges unusable for email authentication.
const schema = new mongoose.Schema({
  email: { type: String, required: true },
  purpose: { type: String, enum: ['register', 'login'], required: true },
  codeHash: { type: String, required: true },
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true },
  lastSentAt: { type: Date, required: true },
})
schema.index({ email: 1, purpose: 1 }, { unique: true })
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })
export default mongoose.model('EmailOtp', schema)
