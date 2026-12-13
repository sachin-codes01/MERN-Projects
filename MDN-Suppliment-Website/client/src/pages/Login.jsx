import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { api } from "../api/api";

export default function Login() {
  const { loginWithGoogle, loginWithEmailOtp, loginWithPhoneOtp } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [channel, setChannel] = useState("email");
  const [code, setCode] = useState("");
  const [step, setStep] = useState("email");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [resendIn, setResendIn] = useState(0);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const finishLogin = (userData) => {
    success(`Welcome, ${userData.name?.split(" ")[0] || "there"}!`);
    if (userData.needsProfileSetup) {
      navigate("/profile", { replace: true, state: { completeProfile: true, returnTo: redirectTo } });
      return;
    }
    navigate(redirectTo, { replace: true });
  };

  const handleGoogleSuccess = async (credentialResponse) => {
    try {
      finishLogin(await loginWithGoogle(credentialResponse.credential));
    } catch {
      toastError("Google login failed. Please try again.");
    }
  };

  const target = channel === "email" ? email.trim().toLowerCase() : phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
  const sendLoginCode = () => channel === "email" ? api.sendEmailLoginCode(target) : api.sendPhoneLoginCode(target);

  const sendCode = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await sendLoginCode();
      setStep("code");
      setCode("");
      setResendIn(result.data?.resendIn || 30);
    } catch (err) {
      setError(err.message || "Couldn't send a code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const verifyCode = async (e) => {
    e.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      finishLogin(channel === "email" ? await loginWithEmailOtp(target, code) : await loginWithPhoneOtp(target, code));
    } catch (err) {
      setError(err.message || "That code couldn't be verified. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendCode = async () => {
    if (busy || resendIn > 0) return;
    setBusy(true);
    setError("");
    try {
      const result = await sendLoginCode();
      setResendIn(result.data?.resendIn || 30);
      setCode("");
    } catch (err) {
      setError(err.message || "Couldn't send a new code. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-[75vh] items-center justify-center px-4 py-10">
      <div className="card w-full max-w-sm animate-fade-up p-8 text-center">
        <h2 className="display-lg">Login to MDN</h2>
        {redirectTo === "/checkout" && (
          <p className="mt-2 rounded-md border border-mdn-green/30 bg-mdn-green/10 px-3 py-2 text-xs text-mdn-green">
            Please log in first to continue to checkout.
          </p>
        )}
        <p className="mt-3 text-sm text-mdn-gray">Sign in with a one-time code sent to your email or phone.</p>

        <div className="mt-5 grid grid-cols-2 rounded-lg bg-mdn-border/30 p-1 text-sm">
          {[["email", "Email"], ["phone", "Phone"]].map(([value, label]) => (
            <button key={value} type="button" onClick={() => { setChannel(value); setStep("email"); setCode(""); setResendIn(0); setError(""); }} disabled={busy} className={`rounded-md px-3 py-2 font-medium ${channel === value ? "bg-mdn-green text-mdn-ink" : "text-mdn-gray"}`}>{label}</button>
          ))}
        </div>

        <form onSubmit={step === "email" ? sendCode : verifyCode} className="mt-6 text-left">
          <label htmlFor="login-target" className="mb-1.5 block text-sm font-medium text-mdn-ink">{channel === "email" ? "Email address" : "Mobile number"}</label>
          <input
            id="login-target"
            type={channel === "email" ? "email" : "tel"}
            autoComplete={channel === "email" ? "email" : "tel"}
            inputMode={channel === "email" ? "email" : "tel"}
            required
            maxLength={channel === "email" ? 254 : 16}
            value={channel === "email" ? email : phone}
            onChange={(e) => {
              if (channel === "email") setEmail(e.target.value);
              else setPhone(e.target.value);
              if (step === "code") {
                setStep("email");
                setCode("");
                setResendIn(0);
              }
              setError("");
            }}
            disabled={busy || step === "code"}
            placeholder={channel === "email" ? "you@example.com" : "+91 98765 43210"}
            className="input-field w-full"
          />

          {step === "code" && (
            <>
              <label htmlFor="login-code" className="mb-1.5 mt-4 block text-sm font-medium text-mdn-ink">Verification code</label>
              <input
                id="login-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                maxLength={6}
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                  setError("");
                }}
                placeholder="6-digit code"
                className="input-field w-full text-center font-mono tracking-[0.4em]"
              />
              <div className="mt-2 flex items-center justify-between text-xs text-mdn-gray">
                <button type="button" onClick={() => { setStep("email"); setCode(""); setResendIn(0); setError(""); }} className="font-medium text-mdn-green hover:underline">
                  Change {channel === "email" ? "email" : "phone"}
                </button>
                <button type="button" onClick={resendCode} disabled={busy || resendIn > 0} className="font-medium text-mdn-green hover:underline disabled:text-mdn-gray disabled:no-underline">
                  {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
                </button>
              </div>
            </>
          )}

          {error && <p role="alert" className="mt-3 text-sm text-mdn-danger">{error}</p>}
          <button type="submit" disabled={busy || (step === "code" && code.length !== 6)} className="btn-primary mt-5 w-full disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? (step === "email" ? "Sending code…" : "Verifying…") : step === "email" ? `Send ${channel} code` : "Verify and log in"}
          </button>
          {step === "code" && <p className="mt-2 text-center text-xs text-mdn-gray">Enter the code sent to your {channel} to continue.</p>}
        </form>

        <div className="my-6 flex items-center gap-3 text-xs text-mdn-gray">
          <span className="h-px flex-1 bg-mdn-border" />
          <span>OR</span>
          <span className="h-px flex-1 bg-mdn-border" />
        </div>
        <div className="flex justify-center">
          <GoogleLogin
            onSuccess={handleGoogleSuccess}
            onError={() => toastError("Google login failed. Please try again.")}
            theme="filled_black"
            shape="pill"
          />
        </div>
      </div>
    </div>
  );
}
