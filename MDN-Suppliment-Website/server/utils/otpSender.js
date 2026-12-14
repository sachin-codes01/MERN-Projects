const { sendMail, isMailConfigured, paragraph, C } = require("./mailer");

// OTP delivery provider env se tay hota hai:
//
//   OTP_EMAIL_PROVIDER=resend → Resend transactional API only (recommended on Render Free).
//   Otherwise, RESEND_API_KEY + RESEND_FROM → Resend; SMTP_USER + SMTP_PASS → SMTP fallback.
//   OTP_TEST_MODE=true → no provider configured ho to code server console me print
//                         (sirf local testing ke liye!).
//   SECUREOTP_API_KEY + SECUREOTP_APP → phone OTP via SECUREOTP.
//
// Without a provider, checkout cannot verify new email addresses.

const testMode = () => process.env.NODE_ENV !== "production" && process.env.OTP_TEST_MODE === "true";
const hasSmtp = isMailConfigured;
const hasResend = () => !!process.env.RESEND_API_KEY;
const hasSecureOtp = () => !!process.env.SECUREOTP_API_KEY && !!process.env.SECUREOTP_APP;
const resendRequired = () => (process.env.OTP_EMAIL_PROVIDER || "auto").trim().toLowerCase() === "resend";
const resendReady = () => hasResend() && !!process.env.RESEND_FROM;
const channelMode = (channel) => {
  if (channel === "phone") return hasSecureOtp() ? "live" : "off";
  if (channel !== "email") return "off";
  if (resendRequired()) return resendReady() ? "live" : "off";
  if (hasResend() || hasSmtp()) return "live";
  return testMode() ? "test" : "off";
};

// Code bada aur saaf, bina box ke
const codeLine = (code) =>
  `<p style="margin:6px 0 18px;font-size:34px;font-weight:bold;letter-spacing:10px;color:${C.ink};font-family:'Courier New',monospace">${code}</p>`;

// Code bhejo. { mode: "live" | "test" } lautata hai; band channel pe throw.
const sendOtp = async (channel, target, code, purpose = "checkout") => {
  if (channel === "phone") {
    if (!hasSecureOtp()) throw Object.assign(new Error("Phone verification is not configured. Set SECUREOTP_API_KEY and SECUREOTP_APP on the server."), { status: 503 });
    const params = new URLSearchParams({ API: process.env.SECUREOTP_API_KEY, PHONE: target, OTP: code, APP: process.env.SECUREOTP_APP });
    let response;
    let result;
    try {
      response = await fetch(`https://api.secureotp.cc/?${params}`, { signal: AbortSignal.timeout(10_000) });
      result = await response.json().catch(() => ({}));
    } catch (err) {
      console.error(`[otp] SECUREOTP request failed (${err.name || "network error"})`);
      throw Object.assign(new Error("We couldn't connect to the phone SMS service. Please try again shortly."), { status: 424 });
    }
    if (!response.ok || String(result.status || "").toUpperCase() !== "SUCCESS") {
      // Include only a short provider explanation; remove every request secret
      // and recipient value before logging or returning it to the customer.
      const providerMessage = String(result.message || result.error || "")
        .replaceAll(process.env.SECUREOTP_API_KEY, "[redacted]")
        .replaceAll(target, "[redacted]")
        .replaceAll(code, "[redacted]")
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 160);
      const providerStatus = String(result.status || "unknown").replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 40);
      console.error(`[otp] SECUREOTP rejected request: HTTP ${response.status}, provider status ${providerStatus}${providerMessage ? `, message: ${providerMessage}` : ""}`);
      throw Object.assign(
        new Error(`Phone SMS was rejected by SECUREOTP (HTTP ${response.status}${providerStatus !== "unknown" ? `, ${providerStatus}` : ""})${providerMessage ? `: ${providerMessage}` : ". Check the API key, APP name, authorized server IP/domain, and balance in SECUREOTP."}`),
        { status: 424 }
      );
    }
    return { mode: "live" };
  }
  if (channel === "email" && resendRequired()) {
    if (!hasResend()) {
      throw Object.assign(new Error("OTP_EMAIL_PROVIDER=resend requires RESEND_API_KEY on the hosted service"), { status: 503 });
    }
    if (!process.env.RESEND_FROM) {
      throw Object.assign(new Error("OTP_EMAIL_PROVIDER=resend requires RESEND_FROM on the hosted service"), { status: 503 });
    }
  }
  if (channel === "email" && hasResend() && !process.env.RESEND_FROM) {
    throw Object.assign(new Error("RESEND_FROM must be set when RESEND_API_KEY is configured"), { status: 503 });
  }
  const mode = channelMode(channel);
  if (mode === "off") throw Object.assign(new Error(`${channel} verification is not available right now; configure Resend email API for hosted OTP`), { status: 503 });

  if (mode === "test") {
    console.log(`\n[OTP TEST MODE] ${channel} ${target} → code ${code}\n`);
    return { mode };
  }

  if (channel === "email") {
    const subject = `${code} is your MDN verification code`;
    const text = `Your MDN verification code is ${code}. It expires in 10 minutes. Never share this code.`;
    const intro = purpose === "login"
      ? "Use this code to sign in to your MDN account:"
      : purpose === "profile"
        ? "Use this code to verify your new sign-in email:"
        : purpose === "password reset"
          ? "Use this code to reset your MDN account password:"
          : "Use this code to verify your email address at checkout:";
    const html = `<div style="max-width:560px;margin:24px auto;padding:28px;font-family:Arial,Helvetica,sans-serif;color:${C.ink};border:1px solid #e6e1d6;border-radius:8px">
      <h1 style="margin:0 0 20px;font-size:22px">Your MDN verification code</h1>
      ${paragraph("Hi,")}${paragraph(intro)}${codeLine(code)}
      ${paragraph("The code expires in 10 minutes. Please don't share it with anyone — MDN will never ask you for it.")}
      ${paragraph("If you didn't request this code, you can ignore this email.")}
      <p style="margin:28px 0 0;font-size:12px;color:${C.muted}">MDN – My Daily Nutritions</p>
    </div>`;

    if (resendReady() && (resendRequired() || hasResend())) {
      const startedAt = Date.now();
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from: process.env.RESEND_FROM, to: [target], subject, text, html }),
        signal: AbortSignal.timeout(10_000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw Object.assign(new Error(result.message || "Email provider rejected the message"), { status: 502 });
      }
      console.info(`[email] OTP accepted by Resend in ${Date.now() - startedAt}ms`);
    } else {
      await sendMail({
        to: target,
        subject,
        text,
        preheader: "Your MDN verification code expires in 10 minutes.",
        title: "Your verification code",
        footerNote: purpose === "login" || purpose === "password reset"
          ? "You're receiving this email because someone requested a sign-in code for an MDN account."
          : "You're receiving this email because this address was entered at checkout on the MDN website.",
        body: `${paragraph("Hi,")}${paragraph(intro)}${codeLine(code)}
          ${paragraph("The code expires in 10 minutes. Please don't share it with anyone — MDN will never ask you for it.")}
          ${paragraph("If you didn't request this code, you can ignore this email.")}`,
      });
    }
  }
  return { mode };
};

module.exports = { sendOtp, channelMode };
