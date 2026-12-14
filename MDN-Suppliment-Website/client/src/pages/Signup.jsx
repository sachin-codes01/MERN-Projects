import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AddressFields from "../components/AddressFields";
import AuthLayout from "../components/AuthLayout";
import { usePincodeDetails } from "../hooks/usePincodeDetails";
import { cleanAddress, hasErrors, rules, validateFields } from "../utils/validators";
import { normalisePhone } from "../utils/phone";
import { api } from "../api/api";

const emptyForm = { name: "", dateOfBirth: "", phone: "", email: "", password: "", confirmPassword: "", fullName: "", line1: "", line2: "", pincode: "", city: "", district: "", state: "" };
const addressRuleSet = { line1: rules.line1, line2: rules.line2, pincode: rules.pincode, city: rules.city, district: rules.district, state: rules.state };
const eighteenYearsAgo = () => {
  const today = new Date();
  const year = today.getUTCFullYear() - 18;
  const month = String(today.getUTCMonth() + 1).padStart(2, "0");
  const day = String(Math.min(today.getUTCDate(), new Date(Date.UTC(year, today.getUTCMonth() + 1, 0)).getUTCDate())).padStart(2, "0");
  return `${year}-${month}-${day}`;
};
const validAdultDate = (value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > eighteenYearsAgo()) return false;
  // Date inputs use YYYY-MM-DD. Parse at UTC midnight so local timezones
  // cannot shift an otherwise valid birthday to the previous calendar day.
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export default function Signup() {
  const { loginWithGoogle } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState({});
  const [code, setCode] = useState("");
  const [step, setStep] = useState("details");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const pincodeDetails = usePincodeDetails(form.pincode, null);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  useEffect(() => {
    if (pincodeDetails.status !== "done" || pincodeDetails.pincode !== form.pincode) return;
    setForm((current) => ({ ...current, city: pincodeDetails.city || current.city, district: pincodeDetails.district || current.district, state: pincodeDetails.state || current.state }));
  }, [pincodeDetails, form.pincode]);

  const change = (field, value) => {
    setForm((current) => ({ ...current, [field]: value, ...(field === "name" ? { fullName: value } : {}), ...(field === "phone" ? { addressPhone: value } : {}) }));
    setErrors((current) => ({ ...current, [field]: "" }));
    setNotice("");
    setError("");
  };
  const validate = () => {
    const next = validateFields(form, { name: rules.fullName, dateOfBirth: (v) => validAdultDate(v) ? "" : "You must be at least 18 years old to sign up", phone: rules.phone, email: rules.email, ...addressRuleSet });
    if (form.password.length < 8 || form.password.length > 128 || !/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) next.password = "Use at least 8 characters with a letter and a number";
    if (form.confirmPassword !== form.password) next.confirmPassword = "Passwords do not match";
    setErrors(next);
    return !hasErrors(next);
  };

  const sendCode = async (event) => {
    event.preventDefault();
    if (busy || !validate()) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const phone = normalisePhone(form.phone);
      const result = await api.signupSendCode({
        name: form.name.trim(), dateOfBirth: form.dateOfBirth, phone, email: form.email.trim().toLowerCase(), password: form.password,
        address: { ...cleanAddress({ ...form, fullName: form.name, phone }), phone },
      });
      setStep("verify");
      setResendIn(result.data?.resendIn || 30);
      setNotice("Enter the code sent to your phone to finish creating your account.");
    } catch (err) {
      setError(err.message || "We couldn't send a verification code.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event) => {
    event.preventDefault();
    if (busy || code.length !== 6) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const phone = normalisePhone(form.phone);
      const result = await api.signupVerifyCode(phone, code);
      success(result.message || "Account created. You can now log in.");
      navigate("/login", { replace: true, state: { phone } });
    } catch (err) {
      setError(err.message || "That verification code could not be confirmed.");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (busy || resendIn > 0) return;
    await sendCode({ preventDefault: () => {} });
  };

  const onGoogleSuccess = async ({ credential }) => {
    try {
      const user = await loginWithGoogle(credential);
      success(`Welcome, ${user.name?.split(" ")[0] || "there"}!`);
      navigate(user.needsProfileSetup ? "/profile" : "/", { replace: true });
    } catch (err) {
      toastError(err.message || "Google sign-up failed. Please try again.");
    }
  };

  return (
    <AuthLayout wide title="Sign Up" switchText="Already have an account?" switchLabel="Log In" switchTo="/login" googleText="signup_with" onGoogleSuccess={onGoogleSuccess} onGoogleError={() => toastError("Google sign-up failed. Please try again.")}>
      {step === "details" ? (
        <form onSubmit={sendCode} className="space-y-2.5" noValidate>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            <div><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-name">Full name</label><input id="signup-name" autoComplete="name" maxLength={50} required value={form.name} onChange={(e) => change("name", e.target.value)} placeholder="Your name" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 text-mdn-ink" />{errors.name && <p className="mt-1 text-xs text-mdn-danger">{errors.name}</p>}</div>
            <div><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-dob">Date of birth</label><input id="signup-dob" type="date" autoComplete="bday" max={eighteenYearsAgo()} required value={form.dateOfBirth} onChange={(e) => change("dateOfBirth", e.target.value)} className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 text-mdn-ink" />{errors.dateOfBirth && <p className="mt-1 text-xs text-mdn-danger">{errors.dateOfBirth}</p>}</div>
            <div><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-phone">Phone number</label><input id="signup-phone" type="tel" inputMode="tel" autoComplete="tel" maxLength={16} required value={form.phone} onChange={(e) => change("phone", e.target.value)} placeholder="+91 mobile number" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 text-mdn-ink" />{errors.phone && <p className="mt-1 text-xs text-mdn-danger">{errors.phone}</p>}</div>
            <div><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-email">Email address</label><input id="signup-email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={(e) => change("email", e.target.value)} placeholder="you@example.com" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 text-mdn-ink" />{errors.email && <p className="mt-1 text-xs text-mdn-danger">{errors.email}</p>}</div>
          </div>
          <div className="rounded-2xl bg-mdn-charcoal2/60 p-3 sm:p-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-mdn-gray">Delivery address</p>
            <AddressFields compact idPrefix="signup-address" values={form} errors={errors} onChange={change} onBlur={(field) => setErrors((current) => ({ ...current, [field]: addressRuleSet[field]?.(form[field]) || "" }))} exclude={["fullName", "phone"]} />
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div className="relative"><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-password">Password</label><input id="signup-password" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} required value={form.password} onChange={(e) => change("password", e.target.value)} placeholder="At least 8 characters" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 pr-14 text-mdn-ink" />{errors.password && <p className="mt-1 text-xs text-mdn-danger">{errors.password}</p>}</div>
            <div className="relative"><label className="mb-1 block text-xs font-semibold text-mdn-gray" htmlFor="signup-confirm-password">Confirm password</label><input id="signup-confirm-password" type={showPassword ? "text" : "password"} autoComplete="new-password" maxLength={128} required value={form.confirmPassword} onChange={(e) => change("confirmPassword", e.target.value)} placeholder="Re-enter password" className="input-field w-full rounded-xl border-0 bg-mdn-charcoal2 px-4 pr-14 text-mdn-ink" />{errors.confirmPassword && <p className="mt-1 text-xs text-mdn-danger">{errors.confirmPassword}</p>}</div>
          </div>
          <button type="button" onClick={() => setShowPassword((value) => !value)} className="text-xs font-medium text-mdn-green">{showPassword ? "Hide passwords" : "Show passwords"}</button>
          {error && <p role="alert" className="text-sm text-mdn-danger">{error}</p>}
          <p className="text-xs text-mdn-gray">You must be 18 or older. We’ll verify your phone by text before creating your account.</p>
          <button type="submit" disabled={busy} className="btn-primary rounded-full">{busy ? "Sending code…" : "Verify phone and sign up"}</button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-4" noValidate>
          <p className="text-sm text-mdn-gray">Enter the 6-digit code sent to {form.phone}.</p>
          <label className="sr-only" htmlFor="signup-code">Verification code</label>
          <input id="signup-code" type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" className="input-field w-full rounded-full border-0 bg-mdn-charcoal2 text-mdn-ink px-5 text-center tracking-[0.4em]" />
          {notice && <p className="text-sm text-mdn-green">{notice}</p>}
          {error && <p role="alert" className="text-sm text-mdn-danger">{error}</p>}
          <div className="flex items-center justify-between text-sm"><button type="button" onClick={() => { setStep("details"); setNotice(""); }} className="text-mdn-green hover:underline">Edit details</button><button type="button" disabled={busy || resendIn > 0} onClick={resend} className="text-mdn-green disabled:text-mdn-gray">{resendIn ? `Resend in ${resendIn}s` : "Resend code"}</button></div>
          <button type="submit" disabled={busy || code.length !== 6} className="btn-primary rounded-full">{busy ? "Verifying…" : "Verify and create account"}</button>
          <p className="text-xs text-mdn-gray">Your password is protected and your account will be created only after your phone is verified.</p>
        </form>
      )}
      <div className="mt-4 text-xs text-mdn-gray"><Link to="/login" className="hover:text-mdn-green">Already registered? Log in</Link></div>
    </AuthLayout>
  );
}

