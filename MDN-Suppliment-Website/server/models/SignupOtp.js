const mongoose = require("mongoose");

const signupOtpSchema = new mongoose.Schema({
  phone: { type: String, required: true, trim: true, unique: true },
  codeHash: { type: String, required: true },
  signupData: { type: mongoose.Schema.Types.Mixed, required: true, select: false },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
}, { timestamps: true });

signupOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("SignupOtp", signupOtpSchema);
