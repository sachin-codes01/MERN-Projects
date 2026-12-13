const mongoose = require("mongoose");

const profileContactOtpSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  channel: { type: String, enum: ["email", "phone"], required: true },
  target: { type: String, required: true, trim: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  lastSentAt: { type: Date, required: true },
}, { timestamps: true });

profileContactOtpSchema.index({ user: 1, channel: 1 }, { unique: true });
profileContactOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model("ProfileContactOtp", profileContactOtpSchema);
