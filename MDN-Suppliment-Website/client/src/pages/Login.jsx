import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/AuthLayout";
import { normalisePhone } from "../utils/phone";

export default function Login() {
  const { loginWithGoogle, loginWithPassword } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from || "/";
  const [phone, setPhone] = useState(location.state?.phone || "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const finishLogin = (user) => {
    success(`Welcome, ${user.name?.split(" ")[0] || "there"}!`);
    navigate(user.needsProfileSetup ? "/profile" : redirectTo, { replace: true, state: user.needsProfileSetup ? { completeProfile: true, returnTo: redirectTo } : undefined });
  };

  const onGoogleSuccess = async ({ credential }) => {
    try {
      finishLogin(await loginWithGoogle(credential));
    } catch (err) {
      toastError(err.message || "Google sign-in failed. Please try again.");
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      finishLogin(await loginWithPassword(normalisePhone(phone), password));
    } catch (err) {
      setError(err.message || "Phone number or password is incorrect.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Log In"
      switchText="New to MY DAILY NUTRITIONS?"
      switchLabel="Sign Up"
      switchTo="/signup"
      googleText="signin_with"
      onGoogleSuccess={onGoogleSuccess}
      onGoogleError={() => toastError("Google sign-in failed. Please try again.")}
      notice={redirectTo === "/checkout" ? "Please log in first to continue to checkout." : ""}
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-mdn-gray" htmlFor="login-phone">Phone number</label>
          <input id="login-phone" type="tel" inputMode="tel" autoComplete="tel" required maxLength={16} value={phone} onChange={(e) => { setPhone(e.target.value); setError(""); }} placeholder="+91 mobile number" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 text-mdn-ink" />
        </div>
        <div className="relative">
          <label className="mb-1.5 block text-xs font-semibold text-mdn-gray" htmlFor="login-password">Password</label>
          <input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required maxLength={128} value={password} onChange={(e) => { setPassword(e.target.value); setError(""); }} placeholder="Enter your password" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 pr-16 text-mdn-ink" />
          <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)} className="absolute inset-y-0 right-3 mt-5 rounded-lg px-2 text-xs font-medium text-mdn-green hover:bg-mdn-green/10">{showPassword ? "Hide" : "Show"}</button>
        </div>
        {error && <p role="alert" className="text-sm text-mdn-danger">{error}</p>}
        <div className="flex justify-end text-sm">
          <Link to="/forgot-password" className="font-medium text-mdn-green hover:underline">Forgot password?</Link>
        </div>
        <button type="submit" disabled={busy} className="btn-primary rounded-full">{busy ? "Signing in…" : "Submit"}</button>
      </form>
    </AuthLayout>
  );
}

