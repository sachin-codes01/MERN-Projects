const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { OAuth2Client } = require("google-auth-library");
const User = require("../models/User");
const LoginOtp = require("../models/LoginOtp");
const PhoneLoginOtp = require("../models/PhoneLoginOtp");
const SignupOtp = require("../models/SignupOtp");
const { sendWelcomeEmail, sendLoginAlertEmail } = require("../utils/emails");
const { sendOtp } = require("../utils/otpSender");
const { hashPassword, verifyPassword } = require("../utils/passwords");

const client = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const signAccessToken = (id) => jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: "15m" });
const signRefreshToken = (id) => jwt.sign({ id }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
const LOGIN_OTP_TTL_MS = 10 * 60 * 1000;
const LOGIN_OTP_RESEND_MS = 30 * 1000;
const LOGIN_OTP_MAX_ATTEMPTS = 5;
const hashLoginCode = (email, code) => crypto.createHmac("sha256", process.env.JWT_SECRET).update(`${email}:${code}`).digest("hex");
const matchingHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

exports.passwordLogin = async (req, res) => {
  try {
    const user = await User.findOne({ phone: req.body.phone }).select("+passwordHash");
    if (!user || !user.passwordHash || !(await verifyPassword(req.body.password, user.passwordHash))) {
      return res.status(401).json({ success: false, message: "Phone number or password is incorrect. If this is an older account, use Forgot password to set a password." });
    }
    return await issueSession(user, req, res);
  } catch (err) {
    console.error("Password login failed:", err.message);
    return res.status(500).json({ success: false, message: "Sign-in failed. Please try again." });
  }
};

exports.sendSignupCode = async (req, res) => {
  const { name, dateOfBirth, phone, email, address, password } = req.body;
  try {
    if (await User.exists({ $or: [{ phone }, { email }] })) {
      return res.status(409).json({ success: false, message: "An account already uses this phone or email. Log in or use Forgot password." });
    }
    const previous = await SignupOtp.findOne({ phone });
    if (previous && Date.now() - previous.lastSentAt.getTime() < LOGIN_OTP_RESEND_MS) {
      const wait = Math.ceil((LOGIN_OTP_RESEND_MS - (Date.now() - previous.lastSentAt.getTime())) / 1000);
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before requesting another code` });
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const now = new Date();
    const signupData = {
      name,
      dateOfBirth: new Date(`${dateOfBirth}T00:00:00.000Z`),
      phone,
      email,
      passwordHash: await hashPassword(password),
      address: { ...address, fullName: name, phone, country: "India", isDefault: true },
    };
    await SignupOtp.findOneAndUpdate({ phone }, {
      codeHash: hashLoginCode(`signup:${phone}`, code),
      signupData,
      expiresAt: new Date(now.getTime() + LOGIN_OTP_TTL_MS),
      attempts: 0,
      lastSentAt: now,
    }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await sendOtp("phone", phone, code, "signup");
    return res.json({ success: true, message: "A verification code has been sent to your phone.", data: { expiresIn: LOGIN_OTP_TTL_MS / 1000, resendIn: LOGIN_OTP_RESEND_MS / 1000 } });
  } catch (err) {
    await SignupOtp.deleteOne({ phone }).catch(() => {});
    console.error("Signup OTP send failed:", err.message);
    return res.status(err.status || 502).json({ success: false, message: err.status ? err.message : "We couldn't send a code. Please try again." });
  }
};

exports.verifySignupCode = async (req, res) => {
  const { phone, code } = req.body;
  try {
    const otp = await SignupOtp.findOne({ phone }).select("+signupData");
    if (!otp || otp.expiresAt < new Date()) return res.status(400).json({ success: false, message: "That code is invalid or expired. Request a new one." });
    if (otp.attempts >= LOGIN_OTP_MAX_ATTEMPTS) return res.status(429).json({ success: false, message: "Too many incorrect codes. Request a new one." });
    if (!matchingHash(otp.codeHash, hashLoginCode(`signup:${phone}`, code))) {
      const updated = await SignupOtp.findOneAndUpdate({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } }, { $inc: { attempts: 1 } }, { new: true });
      const left = updated ? LOGIN_OTP_MAX_ATTEMPTS - updated.attempts : 0;
      return res.status(left ? 400 : 429).json({ success: false, message: left ? `Incorrect code. ${left} attempts left.` : "Too many incorrect codes. Request a new one." });
    }
    const consumed = await SignupOtp.findOneAndDelete({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } }).select("+signupData");
    if (!consumed) return res.status(400).json({ success: false, message: "That code has expired. Request a new one." });
    await User.create({
      name: consumed.signupData.name,
      email: consumed.signupData.email,
      phone,
      googleId: `phone_password:${phone}`,
      passwordHash: consumed.signupData.passwordHash,
      dateOfBirth: consumed.signupData.dateOfBirth,
      addresses: [consumed.signupData.address],
      verifiedPhones: [phone],
    });
    return res.json({ success: true, message: "Your phone is verified and your account is ready. Please log in with your phone number and password." });
  } catch (err) {
    console.error("Signup verification failed:", err.message);
    if (err.code === 11000) return res.status(409).json({ success: false, message: "An account already uses this phone or email. Log in or use Forgot password." });
    return res.status(500).json({ success: false, message: "We couldn't finish creating your account. Please request a new code." });
  }
};

const resetOtpModel = (channel) => channel === "phone" ? PhoneLoginOtp : LoginOtp;
const resetHash = (channel, target, code) => hashLoginCode(`${channel}:${target}`, code);

exports.sendPasswordResetCode = async (req, res) => {
  const { channel, target } = req.body;
  const Otp = resetOtpModel(channel);
  try {
    const user = await User.findOne(channel === "phone" ? { phone: target } : { email: target });
    if (user) {
      const previous = await Otp.findOne(channel === "phone" ? { phone: target } : { email: target });
      if (previous && Date.now() - previous.lastSentAt.getTime() < LOGIN_OTP_RESEND_MS) {
        const wait = Math.ceil((LOGIN_OTP_RESEND_MS - (Date.now() - previous.lastSentAt.getTime())) / 1000);
        return res.status(429).json({ success: false, message: `Please wait ${wait}s before requesting another code` });
      }
      const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
      const now = new Date();
      await Otp.findOneAndUpdate(channel === "phone" ? { phone: target } : { email: target }, {
        codeHash: resetHash(channel, target, code), expiresAt: new Date(now.getTime() + LOGIN_OTP_TTL_MS), attempts: 0, lastSentAt: now,
      }, { upsert: true, new: true, setDefaultsOnInsert: true });
      try {
        await sendOtp(channel, target, code, "password reset");
      } catch (err) {
        await Otp.deleteOne(channel === "phone" ? { phone: target } : { email: target }).catch(() => {});
        throw err;
      }
    }
    return res.json({ success: true, message: `If an account uses that ${channel}, a reset code has been sent.`, data: { expiresIn: LOGIN_OTP_TTL_MS / 1000, resendIn: LOGIN_OTP_RESEND_MS / 1000 } });
  } catch (err) {
    console.error("Password reset OTP send failed:", err.message);
    return res.status(err.status || 502).json({ success: false, message: err.status ? err.message : "We couldn't send a code. Please try again." });
  }
};

exports.resetPassword = async (req, res) => {
  const { channel, target, code, password } = req.body;
  const Otp = resetOtpModel(channel);
  const filter = channel === "phone" ? { phone: target } : { email: target };
  try {
    const otp = await Otp.findOne(filter);
    if (!otp || otp.expiresAt < new Date()) return res.status(400).json({ success: false, message: "That code is invalid or expired. Request a new one." });
    if (otp.attempts >= LOGIN_OTP_MAX_ATTEMPTS) return res.status(429).json({ success: false, message: "Too many incorrect codes. Request a new one." });
    if (!matchingHash(otp.codeHash, resetHash(channel, target, code))) {
      const updated = await Otp.findOneAndUpdate({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } }, { $inc: { attempts: 1 } }, { new: true });
      const left = updated ? LOGIN_OTP_MAX_ATTEMPTS - updated.attempts : 0;
      return res.status(left ? 400 : 429).json({ success: false, message: left ? `Incorrect code. ${left} attempts left.` : "Too many incorrect codes. Request a new one." });
    }
    const consumed = await Otp.deleteOne({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } });
    if (!consumed.deletedCount) return res.status(400).json({ success: false, message: "That code has expired. Request a new one." });
    const user = await User.findOne(filter);
    if (!user) return res.status(400).json({ success: false, message: "That code is invalid or expired. Request a new one." });
    user.passwordHash = await hashPassword(password);
    user.refreshToken = null;
    if (channel === "phone" && !(user.verifiedPhones || []).includes(target)) user.verifiedPhones = [...(user.verifiedPhones || []), target];
    if (channel === "email" && !(user.verifiedEmails || []).includes(target)) user.verifiedEmails = [...(user.verifiedEmails || []), target];
    await user.save();
    return res.json({ success: true, message: "Password updated. You can now log in." });
  } catch (err) {
    console.error("Password reset failed:", err.message);
    return res.status(500).json({ success: false, message: "We couldn't update your password. Please try again." });
  }
};

const issueSession = async (user, req, res) => {
  if (user.isBlocked) return res.status(403).json({ success: false, message: "Account is blocked" });
  const isNewAccount = user.isNew;
  const accessToken = signAccessToken(user._id);
  const refreshToken = signRefreshToken(user._id);
  user.refreshToken = refreshToken;
  user.lastLogin = new Date();
  await user.save();
  const hasDeliverableEmail = !user.email.endsWith("@phone-login.mdn.invalid");
  if (hasDeliverableEmail && isNewAccount) sendWelcomeEmail(user);
  else if (hasDeliverableEmail) sendLoginAlertEmail(user, { userAgent: req.get("user-agent") });
  return res.json({
    success: true,
    data: {
      id: user._id,
      name: user.name,
      email: hasDeliverableEmail ? user.email : null,
      phone: user.phone || null,
      verifiedEmails: user.verifiedEmails || [],
      verifiedPhones: user.verifiedPhones || [],
      needsProfileSetup: user.profileSetupComplete === false,
      role: user.role,
      avatar: user.avatar,
    },
    accessToken,
    refreshToken,
  });
};

// POST /api/auth/google   body: { credential }
exports.googleLogin = async (req, res) => {
  try {
    const { credential } = req.body;
    if (!credential) return res.status(400).json({ success: false, message: "Google credential missing" });

    const ticket = await client.verifyIdToken({ idToken: credential, audience: process.env.GOOGLE_CLIENT_ID });
    const payload = ticket.getPayload();

    if (!payload.email_verified) {
      return res.status(401).json({ success: false, message: "Google email not verified" });
    }

    let user = await User.findOne({ googleId: payload.sub });
    if (!user) {
      user = await User.findOne({ email: payload.email });
      if (user) {
        user.googleId = payload.sub;
        user.avatar = user.avatar || payload.picture;
      } else {
        user = new User({ name: payload.name, email: payload.email, googleId: payload.sub, avatar: payload.picture });
      }
    }

    if (user.isBlocked) return res.status(403).json({ success: false, message: "Account is blocked" });
    return await issueSession(user, req, res);
  } catch (err) {
    res.status(401).json({ success: false, message: "Google sign-in failed" });
  }
};

// POST /api/auth/email/send — generic response avoids exposing account existence
exports.sendEmailLoginCode = async (req, res) => {
  const startedAt = Date.now();
  const email = req.body.email;
  try {
    const existing = await LoginOtp.findOne({ email });
    if (existing && Date.now() - existing.lastSentAt.getTime() < LOGIN_OTP_RESEND_MS) {
      const wait = Math.ceil((LOGIN_OTP_RESEND_MS - (Date.now() - existing.lastSentAt.getTime())) / 1000);
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before requesting a new code` });
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const now = new Date();
    await LoginOtp.findOneAndUpdate({ email }, {
      codeHash: hashLoginCode(email, code),
      expiresAt: new Date(now.getTime() + LOGIN_OTP_TTL_MS),
      attempts: 0,
      lastSentAt: now,
    }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await sendOtp("email", email, code, "login");
    console.info(`[auth] Email OTP request completed in ${Date.now() - startedAt}ms`);
    return res.json({ success: true, message: "A sign-in code has been sent to your email.", data: { sent: true, expiresIn: LOGIN_OTP_TTL_MS / 1000, resendIn: LOGIN_OTP_RESEND_MS / 1000 } });
  } catch (err) {
    await LoginOtp.deleteOne({ email }).catch(() => {});
    console.error(`[auth] Email login OTP send failed after ${Date.now() - startedAt}ms:`, err.message);
    return res.status(err.status || 502).json({ success: false, message: err.status ? err.message : "We couldn't send a code. Please try again." });
  }
};

// POST /api/auth/email/verify — consume a one-use code then issue the normal JWT session
exports.verifyEmailLoginCode = async (req, res) => {
  const email = req.body.email;
  const { code } = req.body;
  try {
    const otp = await LoginOtp.findOne({ email });
    if (!otp || otp.expiresAt < new Date()) return res.status(400).json({ success: false, message: "Invalid or expired code. Request a new code and try again." });
    if (otp.attempts >= LOGIN_OTP_MAX_ATTEMPTS) return res.status(429).json({ success: false, message: "Too many wrong attempts. Request a new code." });
    const codeHash = hashLoginCode(email, code);
    if (!matchingHash(otp.codeHash, codeHash)) {
      const updated = await LoginOtp.findOneAndUpdate({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } }, { $inc: { attempts: 1 } }, { new: true });
      const left = updated ? LOGIN_OTP_MAX_ATTEMPTS - updated.attempts : 0;
      return res.status(updated && left ? 400 : 429).json({ success: false, message: left ? `Incorrect code. ${left} attempts left.` : "Too many wrong attempts. Request a new code." });
    }
    const consumed = await LoginOtp.deleteOne({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } });
    if (!consumed.deletedCount) return res.status(400).json({ success: false, message: "This code is no longer valid. Request a new code." });

    let user = await User.findOne({ email });
    if (!user) {
      const localPart = email.split("@")[0].replace(/[._+-]+/g, " ").replace(/\s+/g, " ").trim();
      const name = localPart.split(" ").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ").slice(0, 100) || "MDN Customer";
      user = new User({ name, email, googleId: `email_otp:${email}`, profileSetupComplete: false, verifiedEmails: [email] });
      await user.save();
    } else if (!(user.verifiedEmails || []).includes(email)) {
      user.verifiedEmails = [...(user.verifiedEmails || []), email];
      await user.save({ validateModifiedOnly: true });
    }
    return await issueSession(user, req, res);
  } catch (err) {
    console.error("Email login OTP verify failed:", err.message);
    return res.status(500).json({ success: false, message: "Sign-in failed. Please try again." });
  }
};

// POST /api/auth/phone/send — phone number is normalized by the request schema.
exports.sendPhoneLoginCode = async (req, res) => {
  const phone = req.body.phone;
  try {
    const existing = await PhoneLoginOtp.findOne({ phone });
    if (existing && Date.now() - existing.lastSentAt.getTime() < LOGIN_OTP_RESEND_MS) {
      const wait = Math.ceil((LOGIN_OTP_RESEND_MS - (Date.now() - existing.lastSentAt.getTime())) / 1000);
      return res.status(429).json({ success: false, message: `Please wait ${wait}s before requesting a new code` });
    }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
    const now = new Date();
    await PhoneLoginOtp.findOneAndUpdate({ phone }, {
      codeHash: hashLoginCode(phone, code),
      expiresAt: new Date(now.getTime() + LOGIN_OTP_TTL_MS),
      attempts: 0,
      lastSentAt: now,
    }, { upsert: true, new: true, setDefaultsOnInsert: true });
    await sendOtp("phone", phone, code, "login");
    return res.json({ success: true, message: "A sign-in code has been sent to your phone.", data: { sent: true, expiresIn: LOGIN_OTP_TTL_MS / 1000, resendIn: LOGIN_OTP_RESEND_MS / 1000 } });
  } catch (err) {
    await PhoneLoginOtp.deleteOne({ phone }).catch(() => {});
    console.error("Phone login OTP send failed:", err.message);
    return res.status(err.status || 502).json({ success: false, message: err.status ? err.message : "We couldn't send a code. Please try again." });
  }
};

// POST /api/auth/phone/verify — consume a one-use code then issue the usual session.
exports.verifyPhoneLoginCode = async (req, res) => {
  const phone = req.body.phone;
  const { code } = req.body;
  try {
    const otp = await PhoneLoginOtp.findOne({ phone });
    if (!otp || otp.expiresAt < new Date()) return res.status(400).json({ success: false, message: "Invalid or expired code. Request a new code and try again." });
    if (otp.attempts >= LOGIN_OTP_MAX_ATTEMPTS) return res.status(429).json({ success: false, message: "Too many wrong attempts. Request a new code." });
    if (!matchingHash(otp.codeHash, hashLoginCode(phone, code))) {
      const updated = await PhoneLoginOtp.findOneAndUpdate({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } }, { $inc: { attempts: 1 } }, { new: true });
      const left = updated ? LOGIN_OTP_MAX_ATTEMPTS - updated.attempts : 0;
      return res.status(updated && left ? 400 : 429).json({ success: false, message: left ? `Incorrect code. ${left} attempts left.` : "Too many wrong attempts. Request a new code." });
    }
    const consumed = await PhoneLoginOtp.deleteOne({ _id: otp._id, codeHash: otp.codeHash, attempts: { $lt: LOGIN_OTP_MAX_ATTEMPTS }, expiresAt: { $gt: new Date() } });
    if (!consumed.deletedCount) return res.status(400).json({ success: false, message: "This code is no longer valid. Request a new code." });

    let user = await User.findOne({ phone });
    if (!user) {
      user = new User({
        name: `MDN Customer ${phone.slice(-4)}`,
        phone,
        email: `${phone}@phone-login.mdn.invalid`,
        googleId: `phone_otp:${phone}`,
        profileSetupComplete: false,
        verifiedPhones: [phone],
      });
      await user.save();
    } else if (!(user.verifiedPhones || []).includes(phone)) {
      user.verifiedPhones = [...(user.verifiedPhones || []), phone];
      await user.save({ validateModifiedOnly: true });
    }
    return await issueSession(user, req, res);
  } catch (err) {
    console.error("Phone login OTP verify failed:", err.message);
    return res.status(500).json({ success: false, message: "Sign-in failed. Please try again." });
  }
};

exports.refreshToken = async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(401).json({ success: false, message: "No refresh token" });
    const decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const user = await User.findById(decoded.id).select("+refreshToken");
    if (!user || user.refreshToken !== refreshToken) {
      return res.status(401).json({ success: false, message: "Invalid refresh token" });
    }
    const accessToken = signAccessToken(user._id);
    res.json({ success: true, accessToken });
  } catch (err) {
    res.status(401).json({ success: false, message: "Invalid or expired refresh token" });
  }
};

exports.logout = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { refreshToken: null });
    res.json({ success: true, message: "Logged out" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

exports.getMe = async (req, res) => {
  res.json({ success: true, data: req.user });
};
