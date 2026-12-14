import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout";
import { useToast } from "../context/ToastContext";
import { api } from "../api/api";
import { normalisePhone } from "../utils/phone";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const { success } = useToast();
  const [channel, setChannel] = useState("phone");
  const [target, setTarget] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [step, setStep] = useState("target");
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    if (!resendIn) return undefined;
    const timer = setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const normalizedTarget = channel === "phone" ? normalisePhone(target) : target.trim().toLowerCase();
  const sendCode = async (event) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.sendPasswordResetCode(channel, normalizedTarget);
      setStep("verify");
      setResendIn(result.data?.resendIn || 30);
      setNotice(result.message || "If your account exists, a code has been sent.");
    } catch (err) {
      setError(err.message || "We couldn't send a code.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    if (password.length < 8 || password.length > 128 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setError("Use at least 8 characters with a letter and a number.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api.resetPassword(channel, normalizedTarget, code, password);
      success(result.message || "Password updated. Please log in.");
      navigate("/login", { replace: true, state: { phone: channel === "phone" ? normalizedTarget : "" } });
    } catch (err) {
      setError(err.message || "We couldn't update your password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title="Reset Password" switchText="Remember your password?" switchLabel="Log In" switchTo="/login" showGoogle={false}>
      {step === "target" ? (
        <form onSubmit={sendCode} className="space-y-4" noValidate>
          <p className="text-sm text-mdn-gray">Verify your account by a one-time code, then choose a new password.</p>
          <div className="grid grid-cols-2 rounded-full bg-mdn-charcoal2 p-1 text-sm">
            {[ ["phone", "Phone"], ["email", "Email"] ].map(([value, label]) => <button key={value} type="button" onClick={() => { setChannel(value); setTarget(""); setError(""); setNotice(""); }} className={`rounded-full px-4 py-2 ${channel === value ? "bg-mdn-green font-semibold text-mdn-on-primary shadow-sm" : "text-mdn-gray"}`}>{label}</button>)}
          </div>
          <label className="sr-only" htmlFor="reset-target">{channel === "phone" ? "Phone number" : "Email address"}</label>
          <input id="reset-target" required type={channel === "phone" ? "tel" : "email"} autoComplete={channel === "phone" ? "tel" : "email"} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={channel === "phone" ? "Phone number" : "Email address"} className="input-field w-full rounded-full border-0 bg-mdn-charcoal2 text-mdn-ink px-5" />
          {error && <p role="alert" className="text-sm text-mdn-danger">{error}</p>}
          {notice && <p className="text-sm text-mdn-green">{notice}</p>}
          <button type="submit" disabled={busy} className="btn-primary rounded-full">{busy ? "Sending code…" : "Send verification code"}</button>
        </form>
      ) : (
        <form onSubmit={submit} className="space-y-4" noValidate>
          <p className="text-sm text-mdn-gray">Enter the code sent to {target} and your new password.</p>
          <label className="sr-only" htmlFor="reset-code">Verification code</label>
          <input id="reset-code" required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" className="input-field w-full rounded-full border-0 bg-mdn-charcoal2 text-mdn-ink px-5 text-center tracking-[0.4em]" />
          <label className="sr-only" htmlFor="reset-password">New password</label>
          <input id="reset-password" required type="password" autoComplete="new-password" maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password (8+ characters)" className="input-field w-full rounded-full border-0 bg-mdn-charcoal2 text-mdn-ink px-5" />
          <label className="sr-only" htmlFor="reset-confirm">Confirm new password</label>
          <input id="reset-confirm" required type="password" autoComplete="new-password" maxLength={128} value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Confirm new password" className="input-field w-full rounded-full border-0 bg-mdn-charcoal2 text-mdn-ink px-5" />
          {error && <p role="alert" className="text-sm text-mdn-danger">{error}</p>}
          <div className="flex items-center justify-between text-sm"><button type="button" onClick={() => { setStep("target"); setError(""); }} className="text-mdn-green">Change contact</button><button type="button" disabled={busy || resendIn > 0} onClick={sendCode} className="text-mdn-green disabled:text-mdn-gray">{resendIn ? `Resend in ${resendIn}s` : "Resend code"}</button></div>
          <button type="submit" disabled={busy || code.length !== 6} className="btn-primary rounded-full">{busy ? "Updating…" : "Verify and change password"}</button>
        </form>
      )}
      <p className="mt-5 text-xs text-mdn-gray"><Link to="/signup" className="text-mdn-green hover:underline">Create an account</Link></p>
    </AuthLayout>
  );
}

