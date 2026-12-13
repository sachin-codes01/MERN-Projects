const User = require("../models/User");
const crypto = require("crypto");
const ProfileContactOtp = require("../models/ProfileContactOtp");
const { sendOtp, channelMode } = require("../utils/otpSender");

const PROFILE_OTP_TTL_MS = 10 * 60 * 1000;
const PROFILE_OTP_RESEND_MS = 30 * 1000;
const PROFILE_OTP_MAX_ATTEMPTS = 5;
const hashProfileCode = (userId, channel, target, code) =>
  crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${userId}:${channel}:${target}:${code}`).digest("hex");
const matchingHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Body pehle hi validate() se guzar chuka hai (validators/schemas.js
// addressBody) — sirf whitelisted, trimmed, checked fields aate hain.
// Fir bhi yahan naam se field uthaye jate hain, taaki schema me kabhi
// koi field jud bhi jaye to woh seedha address me na likh jaye.
const ADDRESS_KEYS = ["label", "fullName", "phone", "line1", "line2", "city", "district", "state", "pincode", "country"];
const pickAddress = (body) =>
  Object.fromEntries(ADDRESS_KEYS.filter((k) => body[k] !== undefined).map((k) => [k, body[k]]));

const MAX_ADDRESSES = 10;

// GET /api/users/me/addresses
exports.getMyAddresses = async (req, res) => {
  const user = await User.findById(req.user._id).select("addresses");
  res.json({ success: true, data: user.addresses || [] });
};

// PUT /api/users/me/profile — update profile-only contact details without changing OTP sign-in identities.
exports.updateProfileDetails = async (req, res) => {
  const user = await User.findById(req.user._id);
  user.name = req.body.name;
  user.profileSetupComplete = true;
  await user.save();
  res.json({
    success: true,
    data: {
      id: user._id,
      name: user.name,
      email: user.email?.endsWith("@phone-login.mdn.invalid") ? null : user.email,
      phone: user.phone || null,
      needsProfileSetup: false,
      role: user.role,
      avatar: user.avatar,
    },
  });
};

// POST /api/users/me/profile/contact/send — prove ownership before changing a login identifier.
exports.sendProfileContactCode = async (req, res) => {
  const { channel, target } = req.body;
  const existingTarget = channel === "email" ? req.user.email : req.user.phone;
  if (existingTarget === target) return res.status(400).json({ success: false, message: `This is already your sign-in ${channel}.` });

  const duplicate = await User.exists({ [channel]: target, _id: { $ne: req.user._id } });
  if (duplicate) return res.status(409).json({ success: false, message: `That ${channel} is already linked to another account.` });
  if (channelMode(channel) === "off") return res.status(503).json({ success: false, message: `${channel} verification is not configured right now.` });

  const current = await ProfileContactOtp.findOne({ user: req.user._id, channel });
  if (current && Date.now() - current.lastSentAt.getTime() < PROFILE_OTP_RESEND_MS) {
    const wait = Math.ceil((PROFILE_OTP_RESEND_MS - (Date.now() - current.lastSentAt.getTime())) / 1000);
    return res.status(429).json({ success: false, message: `Please wait ${wait}s before requesting another code.` });
  }

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const now = new Date();
  await ProfileContactOtp.findOneAndUpdate(
    { user: req.user._id, channel },
    { target, codeHash: hashProfileCode(req.user._id, channel, target, code), expiresAt: new Date(now.getTime() + PROFILE_OTP_TTL_MS), attempts: 0, lastSentAt: now },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  try {
    await sendOtp(channel, target, code, "profile");
    return res.json({ success: true, data: { sent: true, expiresIn: PROFILE_OTP_TTL_MS / 1000, resendIn: PROFILE_OTP_RESEND_MS / 1000 } });
  } catch (err) {
    await ProfileContactOtp.deleteOne({ user: req.user._id, channel }).catch(() => {});
    console.error("Profile contact OTP send failed:", err.message);
    return res.status(err.status || 502).json({ success: false, message: err.status ? err.message : "We couldn't send the verification code." });
  }
};

// POST /api/users/me/profile/contact/verify — consume the code before changing email/phone.
exports.verifyProfileContactCode = async (req, res) => {
  const { channel, target, code } = req.body;
  const otp = await ProfileContactOtp.findOne({ user: req.user._id, channel });
  if (!otp || otp.target !== target || otp.expiresAt < new Date()) {
    return res.status(400).json({ success: false, message: "Invalid or expired code. Request a new one." });
  }
  if (otp.attempts >= PROFILE_OTP_MAX_ATTEMPTS) {
    return res.status(429).json({ success: false, message: "Too many wrong attempts. Request a new code." });
  }
  if (!matchingHash(otp.codeHash, hashProfileCode(req.user._id, channel, target, code))) {
    const updated = await ProfileContactOtp.findOneAndUpdate(
      { _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: PROFILE_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } },
      { $inc: { attempts: 1 } },
      { new: true }
    );
    const left = updated ? PROFILE_OTP_MAX_ATTEMPTS - updated.attempts : 0;
    return res.status(updated && left ? 400 : 429).json({ success: false, message: left ? `Incorrect code. ${left} attempts left.` : "Too many wrong attempts. Request a new code." });
  }

  const duplicate = await User.exists({ [channel]: target, _id: { $ne: req.user._id } });
  if (duplicate) return res.status(409).json({ success: false, message: `That ${channel} is already linked to another account.` });

  const consumed = await ProfileContactOtp.deleteOne({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: PROFILE_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } });
  if (!consumed.deletedCount) return res.status(400).json({ success: false, message: "This code is no longer valid. Request a new one." });

  const user = await User.findById(req.user._id);
  user[channel] = target;
  if (channel === "email") user.verifiedEmails = [target, ...(user.verifiedEmails || []).filter((value) => value !== target)];
  else user.verifiedPhones = [target, ...(user.verifiedPhones || []).filter((value) => value !== target)];
  await user.save();
  return res.json({
    success: true,
    data: {
      id: user._id,
      name: user.name,
      email: user.email?.endsWith("@phone-login.mdn.invalid") ? null : user.email,
      phone: user.phone || null,
      verifiedEmails: user.verifiedEmails || [],
      verifiedPhones: user.verifiedPhones || [],
      role: user.role,
      avatar: user.avatar,
      needsProfileSetup: user.profileSetupComplete === false,
    },
  });
};

// POST /api/users/me/addresses
exports.addAddress = async (req, res) => {
  const user = await User.findById(req.user._id);
  if (user.addresses.length >= MAX_ADDRESSES) {
    return res.status(400).json({ success: false, message: `You can save up to ${MAX_ADDRESSES} addresses` });
  }

  const newAddress = pickAddress(req.body);
  // first address is always the default
  newAddress.isDefault = user.addresses.length === 0 || req.body.isDefault === true;
  if (newAddress.isDefault) user.addresses.forEach((a) => (a.isDefault = false));

  user.addresses.push(newAddress);
  await user.save();
  res.status(201).json({ success: true, data: user.addresses });
};

// PUT /api/users/me/addresses/:addressId
exports.updateAddress = async (req, res) => {
  const user = await User.findById(req.user._id);
  const address = user.addresses.id(req.params.addressId);
  if (!address) return res.status(404).json({ success: false, message: "Address not found" });

  if (req.body.isDefault === true) {
    user.addresses.forEach((a) => (a.isDefault = false));
    address.isDefault = true;
  }
  Object.assign(address, pickAddress(req.body));
  await user.save();
  res.json({ success: true, data: user.addresses });
};

// DELETE /api/users/me/addresses/:addressId
exports.deleteAddress = async (req, res) => {
  const user = await User.findById(req.user._id);
  const address = user.addresses.id(req.params.addressId);
  if (!address) return res.status(404).json({ success: false, message: "Address not found" });

  const wasDefault = address.isDefault;
  user.addresses.pull(address._id);
  // Default address hata to bacha hua pehla address default ban jaye
  if (wasDefault && user.addresses.length) user.addresses[0].isDefault = true;
  await user.save();
  res.json({ success: true, data: user.addresses });
};
