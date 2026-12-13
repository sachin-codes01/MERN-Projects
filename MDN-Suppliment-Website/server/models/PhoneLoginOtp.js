const mongoose = require("mongoose");

const phoneLoginOtpSchema = new mongoose.Schema({
  phone: { type: String, required: true, trim: true, unique: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
}, { timestamps: true });

phoneLoginOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("PhoneLoginOtp", phoneLoginOtpSchema);
