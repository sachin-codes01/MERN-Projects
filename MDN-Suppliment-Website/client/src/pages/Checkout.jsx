import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import MDNLoader from "../components/MDNLoader";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import AddressFields, { Field, inputClass } from "../components/AddressFields";
import OtpVerify from "../components/OtpVerify";
import { addressRules, cleanAddress, hasErrors, LIMITS, rules, validateFields } from "../utils/validators";
import { usePincodeDetails } from "../hooks/usePincodeDetails";
import { getLenis } from "../lib/useSmoothScroll";

// Address ke rules + email (Razorpay prefill / receipt ke liye)
const CHECKOUT_RULES = { ...addressRules, email: rules.email };

const emptyForm = {
  fullName: "", email: "", phone: "", line1: "", line2: "", city: "", district: "", state: "", pincode: "", country: "India",
};

export default function Checkout() {
  const { token, user } = useAuth();
  const { success, error: toastError } = useToast();
  const navigate = useNavigate();

  const [cart, setCart] = useState(null);
  const [addresses, setAddresses] = useState([]);
  const [otpStatus, setOtpStatus] = useState(null);
  const [checkoutOtpVerifiedEmail, setCheckoutOtpVerifiedEmail] = useState("");
  const [checkoutOtpVerifiedPhone, setCheckoutOtpVerifiedPhone] = useState("");
  const [checkoutStep, setCheckoutStep] = useState("details");
  const [selectedAddressId, setSelectedAddressId] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveAddress, setSaveAddress] = useState(true);
  const [couponCode, setCouponCode] = useState("");
  const [couponError, setCouponError] = useState("");
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponMessage, setCouponMessage] = useState("");
  const [error, setError] = useState("");
  const [placing, setPlacing] = useState(false);
  // Ref turant badalta hai (state agle render pe) — bahut tez double-tap me
  // bhi doosra click yahin ruk jata hai, Razorpay do baar nahi khulta
  const payLockRef = useRef(false);
  const couponLockRef = useRef(false);
  const setPayLocked = (v) => {
    payLockRef.current = v;
    setPlacing(v);
  };
  const setCouponLocked = (v) => {
    couponLockRef.current = v;
    setCouponBusy(v);
  };
  const [pageLoading, setPageLoading] = useState(true);
  // User ne khud pincode badla? Tabhi city/state auto-fill — saved address
  // load hote waqt uski apni city overwrite nahi karni
  const pincodeTypedRef = useRef(false);

  useEffect(() => {
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [checkoutStep]);

  useEffect(() => {
    Promise.all([
      api.getCart(token),
      api.getMyAddresses(token),
      api.otpStatus(token).catch(() => ({ data: { email: { enabled: false, testMode: false }, phone: { enabled: false, testMode: false }, verifiedEmails: [], verifiedPhones: [] } })),
    ])
      .then(([cartData, addrData, otpData]) => {
        setCart(cartData.data);
        setAddresses(addrData.data);
        setOtpStatus(otpData.data);

        const def = addrData.data.find((a) => a.isDefault) || addrData.data[0];
        if (def) {
          setSelectedAddressId(def._id);
          applyAddressToForm(def);
          setSaveAddress(false); // existing address — don't save it again
        } else {
          setForm((f) => ({ ...f, fullName: user?.name || "", email: user?.email || "", phone: user?.phone || "" }));
          setSaveAddress(true); // no saved address yet, so the new one will be saved
        }
      })
      .catch((err) => setError(err.message))
      .finally(() => setPageLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyAddressToForm = (addr) => {
    const next = {
      ...emptyForm,
      fullName: addr?.fullName || user?.name || "",
      email: user?.email || "",
      phone: addr?.phone || user?.phone || "",
      line1: addr?.line1 || "",
      line2: addr?.line2 || "",
      city: addr?.city || "",
      district: addr?.district || "",
      state: addr?.state || "",
      pincode: addr?.pincode || "",
      country: addr?.country || "India",
    };
    setForm(next);
    // Purane saved address me koi galti ho (e.g. galat pincode) to turant
    // dikhao — warna Pay button bina wajah bataye band rehta
    setFieldErrors(validateFields(next, CHECKOUT_RULES));
  };

  const handleSelectAddress = (e) => {
    const id = e.target.value;
    setSelectedAddressId(id);
    setFieldErrors({});

    if (id === "") {
      // "Enter a new address" chosen
      setForm({ ...emptyForm, fullName: user?.name || "", email: user?.email || "", phone: user?.phone || "" });
      setSaveAddress(true);
      return;
    }

    const addr = addresses.find((a) => a._id === id);
    applyAddressToForm(addr);
    setSaveAddress(false); // address is already saved — no need to re-save
  };

  // Ek field ki galti — blur pe dikhai jati hai, aur galti ke baad type
  // karte hi live update hoti hai (theek hote hi gayab)
  const checkField = (name, values = form) => CHECKOUT_RULES[name]?.(values[name], values) || "";

  const handleChange = (name, value) => {
    if (name === "pincode") pincodeTypedRef.current = true;
    const next = { ...form, [name]: value };
    setForm(next);
    if (fieldErrors[name]) setFieldErrors((fe) => ({ ...fe, [name]: checkField(name, next) }));
  };

  const handleBlur = (name) => setFieldErrors((fe) => ({ ...fe, [name]: checkField(name) }));

  const validate = () => {
    const errs = validateFields(form, CHECKOUT_RULES);
    setFieldErrors(errs);
    return !hasErrors(errs);
  };

  // Pay button tabhi chalega jab saari fields sahi hon
  const formValid = !hasErrors(validateFields(form, CHECKOUT_RULES));

  // Pincode 6 sahi digits ka hote hi check: delivery list me hai ya nahi
  // (admin panel), aur city/state auto-fill
  const pincodeInfo = usePincodeDetails(form.pincode, token);
  const delivery = {
    pincode: pincodeInfo.pincode,
    area: pincodeInfo.area,
    status:
      pincodeInfo.status === "done" ? (pincodeInfo.available ? "available" : "unavailable") : pincodeInfo.status,
  };

  useEffect(() => {
    if (pincodeInfo.status !== "done" || !pincodeTypedRef.current) return;
    pincodeTypedRef.current = false;
    if (!pincodeInfo.city && !pincodeInfo.state) return;
    setForm((f) => {
      const next = {
        ...f,
        city: pincodeInfo.city || f.city,
        district: pincodeInfo.district || f.district,
        state: pincodeInfo.state || f.state,
      };
      // Purani "City can only contain letters" jaisi galti hatao
      setFieldErrors((fe) => ({
        ...fe,
        city: checkField("city", next),
        district: checkField("district", next),
        state: checkField("state", next),
      }));
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pincodeInfo]);

  // "error" (network) pe rokte nahi — server payment se pehle khud check karta hai
  const deliveryOk = delivery.status === "available" || delivery.status === "error";
  const checkoutEmail = form.email.trim().toLowerCase();
  const checkoutPhone = form.phone.replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "").replace(/^0(?=\d{10}$)/, "");
  const emailVerified = checkoutOtpVerifiedEmail === checkoutEmail || (otpStatus?.verifiedEmails || []).includes(checkoutEmail);
  const phoneVerified = checkoutOtpVerifiedPhone === checkoutPhone || (otpStatus?.verifiedPhones || []).includes(checkoutPhone);
  const canContinue = formValid && deliveryOk;

  const deliveryStatus =
    delivery.status === "checking" ? (
      <p className="mt-1 text-xs text-mdn-gray" aria-live="polite">
        Checking delivery for {delivery.pincode}…
      </p>
    ) : delivery.status === "available" ? (
      <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-mdn-green" aria-live="polite">
        <CheckCircleRoundedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
        Delivery available{delivery.area ? ` in ${delivery.area}` : pincodeInfo.city ? ` in ${pincodeInfo.city}` : ""}
      </p>
    ) : delivery.status === "unavailable" ? (
      <div id="checkout-pincode-error" role="alert" className="mt-1 text-xs">
        <p className="flex items-center gap-1 font-semibold text-mdn-danger">
          <LocalShippingOutlinedIcon sx={{ fontSize: 14 }} aria-hidden="true" />
          Shipping not available in this pincode
        </p>
        {/* Delivery nahi hai to customer support se baat karne ka seedha rasta */}
        <Link
          to="/support?topic=shipping#contact-form"
          className="mt-0.5 inline-block font-semibold text-mdn-green underline-offset-2 hover:underline"
        >
          Contact customer support →
        </Link>
      </div>
    ) : null;

  const handleApplyCoupon = async () => {
    if (couponLockRef.current) return;
    setError("");
    setCouponMessage("");
    const code = couponCode.trim().toUpperCase();
    const msg = rules.couponCode(code);
    setCouponError(msg);
    if (msg) return;

    setCouponLocked(true);
    try {
      const data = await api.applyCoupon(token, code);
      setCart(data.data);
      setCouponMessage("Coupon applied!");
      success("Coupon applied!");
    } catch (err) {
      setCouponError(err.message);
      toastError(err.message);
    } finally {
      setCouponLocked(false);
    }
  };

  const handleRemoveCoupon = async () => {
    if (couponLockRef.current) return;
    setCouponLocked(true);
    try {
      const data = await api.removeCoupon(token);
      setCart(data.data);
      setCouponCode("");
      setCouponMessage("");
      success("Coupon removed.");
    } catch (err) {
      toastError(err.message);
    } finally {
      setCouponLocked(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setError("");
    if (!validate()) {
      toastError("Some fields need fixing — please check the highlighted fields.");
      return;
    }
    if (delivery.status === "unavailable") {
      toastError(`Sorry, we don't ship to pincode ${delivery.pincode} yet.`);
      return;
    }
    if (delivery.status === "checking") return; // check pura hone do
    setCheckoutStep(emailVerified && phoneVerified ? "payment" : "verify");
  };

  const handlePayment = async () => {
    if (payLockRef.current) return;
    setError("");
    if (!emailVerified || !phoneVerified) {
      setCheckoutStep("verify");
      return;
    }
    if (!window.Razorpay) {
      toastError("The payment system failed to load. Please refresh the page and try again.");
      return;
    }

    // Trim + phone sirf 10 digits — server bhi yahi rules dobara check karta hai
    const shippingAddress = cleanAddress(form);

    setPayLocked(true);
    try {
      const rpOrderRes = await api.createRazorpayOrder(token, {
        shippingAddress,
        saveAddress: saveAddress
          ? { label: addresses.find((a) => a._id === selectedAddressId)?.label || "Home" }
          : null,
        addressId: selectedAddressId || null,
        email: form.email.trim().toLowerCase(),
      });
      const rpOrder = rpOrderRes.data;

      const options = {
        key: import.meta.env.VITE_RAZORPAY_KEY_ID,
        amount: rpOrder.amount,
        currency: rpOrder.currency,
        name: "MDN Store",
        description: "Order Payment",
        order_id: rpOrder.razorpayOrderId,
        prefill: {
          name: shippingAddress.fullName,
          email: form.email.trim().toLowerCase(),
          contact: shippingAddress.phone,
        },
        theme: { color: "#3f5524" },

        handler: async function (response) {
          try {
            // Address and items were already fixed when the payment was
            // created — only the payment proof is sent now.
            const data = await api.verifyPayment(token, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (data.refunded) {
              // Paid, but an item sold out meanwhile — the server already
              // refunded in full and recorded a cancelled order.
              toastError(data.message || "An item sold out, so your payment has been refunded in full.");
              navigate("/orders");
              return;
            }
            navigate("/orders", { state: { justPlaced: data.data.orderNumber } });
          } catch (err) {
            // The money may already be taken at this point. The server's
            // webhook still places the order, so point the customer there
            // instead of implying the payment was lost.
            const msg = `${err.message} If money was deducted, your order will appear in Your Orders within a few minutes.`;
            setError(msg);
            toastError(msg);
          } finally {
            setPayLocked(false);
          }
        },

        modal: {
          ondismiss: function () {
            setPayLocked(false);
            toastError("Payment was cancelled.");
          },
        },
      };

      const rzp = new window.Razorpay(options);

      rzp.on("payment.failed", function (response) {
        setPayLocked(false);
        toastError("Payment failed: " + response.error.description);
      });

      rzp.open();
    } catch (err) {
      setError(err.message);
      if (/verify your receipt email/i.test(err.message)) {
        setCheckoutOtpVerifiedEmail("");
        setCheckoutStep("verify");
      }
      toastError(err.message);
      setPayLocked(false);
    }
  };

  if (pageLoading) {
    return <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6"><MDNLoader label="Loading checkout" /></div>;
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center px-4 text-center">
        <p className="text-mdn-gray">Your cart is empty.</p>
      </div>
    );
  }

  if (checkoutStep !== "details") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
        <h2 className="display-xl">Checkout</h2>
        {error && <p role="alert" className="mt-3 text-sm text-mdn-danger">{error}</p>}

        {checkoutStep === "verify" ? (
          <section className="card mt-6 space-y-5 p-5 sm:p-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mdn-green">Step 2 of 3</p>
              <h3 className="mt-2 font-heading text-2xl font-semibold text-mdn-ink">Verify your contact details</h3>
              <p className="mt-2 text-sm text-mdn-gray">We’ll remember each verified email and phone, so you won’t need to verify the same contact again on future orders.</p>
            </div>

            {otpStatus?.email?.enabled ? (
              <OtpVerify
                channel="email"
                target={checkoutEmail}
                valid={!rules.email(checkoutEmail)}
                verified={emailVerified}
                testMode={otpStatus.email.testMode}
                token={token}
                onVerified={(verifiedEmail) => {
                  setCheckoutOtpVerifiedEmail(verifiedEmail);
                  setOtpStatus((current) => ({ ...current, verifiedEmails: [...new Set([...(current?.verifiedEmails || []), verifiedEmail])] }));
                }}
              />
            ) : (
              <p role="alert" className="rounded-md border border-mdn-danger/30 bg-mdn-danger/5 p-3 text-sm text-mdn-danger">
                Email verification is temporarily unavailable. Please try again later.
              </p>
            )}

            {otpStatus?.phone?.enabled ? (
              <OtpVerify
                channel="phone"
                target={checkoutPhone}
                valid={!rules.phone(checkoutPhone)}
                verified={phoneVerified}
                testMode={otpStatus.phone.testMode}
                token={token}
                onVerified={(verifiedPhone) => {
                  setCheckoutOtpVerifiedPhone(verifiedPhone);
                  setOtpStatus((current) => ({ ...current, verifiedPhones: [...new Set([...(current?.verifiedPhones || []), verifiedPhone])] }));
                }}
              />
            ) : (
              <p role="alert" className="rounded-md border border-mdn-danger/30 bg-mdn-danger/5 p-3 text-sm text-mdn-danger">
                Phone verification is temporarily unavailable. Please try again later.
              </p>
            )}

            {emailVerified && phoneVerified && (
              <button type="button" onClick={() => setCheckoutStep("payment")} className="btn-primary w-full sm:w-auto">
                Continue to payment
              </button>
            )}

            <button type="button" onClick={() => setCheckoutStep("details")} className="btn-secondary w-full sm:w-auto">
              Back to shipping details
            </button>
          </section>
        ) : (
          <section className="card mt-6 space-y-5 p-5 sm:p-7">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-mdn-green">Step 3 of 3</p>
              <h3 className="mt-2 font-heading text-2xl font-semibold text-mdn-ink">Choose payment</h3>
              <p className="mt-2 text-sm text-mdn-gray">Your email and phone are verified. Continue securely with Razorpay.</p>
            </div>

            <div className="rounded-xl border border-mdn-green/30 bg-mdn-green/5 p-4">
              <p className="font-semibold text-mdn-ink">Razorpay</p>
              <p className="mt-1 text-sm text-mdn-gray">Pay securely using UPI, cards, net banking, or wallets.</p>
              <p className="mt-4 border-t border-mdn-border pt-3 text-lg font-bold text-mdn-ink">Order total: ₹{cart.total}</p>
            </div>

            <button type="button" onClick={handlePayment} disabled={placing} className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50">
              {placing ? "Opening Razorpay…" : `Pay ₹${cart.total} with Razorpay`}
            </button>
            <button type="button" onClick={() => setCheckoutStep("verify")} disabled={placing} className="btn-secondary w-full sm:w-auto">
              Back to contact verification
            </button>
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h2 className="display-xl">Checkout</h2>

      {error && <p className="mt-3 text-sm text-mdn-danger">{error}</p>}

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-8">
        <section className="card space-y-4 p-4 sm:p-5">
          <h3 className="font-heading text-base font-semibold text-mdn-ink">Shipping details</h3>

          {addresses.length > 0 && (
            <div>
              <label htmlFor="checkout-saved-address" className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-mdn-gray">
                Choose a saved address
              </label>
              <select id="checkout-saved-address" value={selectedAddressId} onChange={handleSelectAddress} className="input-field w-full">
                {addresses.map((addr) => (
                  <option key={addr._id} value={addr._id}>
                    {addr.label || "Address"} — {addr.line1}, {addr.city} {addr.isDefault ? "(Default)" : ""}
                  </option>
                ))}
                <option value="">+ Enter a new address</option>
              </select>
            </div>
          )}

          <p className="text-xs text-mdn-gray/70">
            {selectedAddressId
              ? "The selected address is shown below — you can edit it here if needed."
              : "Enter a new address — you can also save it to your profile."}
          </p>

          <AddressFields
            idPrefix="checkout"
            values={form}
            errors={fieldErrors}
            onChange={handleChange}
            onBlur={handleBlur}
            addons={{
              pincode: deliveryStatus,
            }}
          />

          <Field id="checkout-email" label="Email (for your receipt)" error={fieldErrors.email}>
            <input
              id="checkout-email"
              name="email"
              type="email"
              value={form.email}
              onChange={(e) => handleChange("email", e.target.value)}
              onBlur={() => handleBlur("email")}
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              required
              aria-invalid={!!fieldErrors.email}
              aria-describedby={fieldErrors.email ? "checkout-email-error" : undefined}
              className={inputClass(fieldErrors.email)}
            />
          </Field>
          <label className="flex items-center gap-2.5 text-sm text-mdn-gray">
            <input type="checkbox" checked={saveAddress} onChange={(e) => setSaveAddress(e.target.checked)} className="h-4 w-4 shrink-0 accent-mdn-green" />
            <span>{selectedAddressId ? "Update these changes in my profile" : "Save this address to my profile"}</span>
          </label>
        </section>

        <section>
          <h3 className="font-heading text-base font-semibold text-mdn-ink">Coupon</h3>
          {cart.couponApplied ? (
            <div className="card mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
              <span className="text-sm text-mdn-green">Coupon applied — you saved ₹{cart.discount}</span>
              <button
                type="button"
                onClick={handleRemoveCoupon}
                disabled={couponBusy}
                className="btn-secondary !px-4 !py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-50"
              >
                {couponBusy ? "Removing..." : "Remove"}
              </button>
            </div>
          ) : (
            <div className="mt-3">
              <label htmlFor="checkout-coupon" className="sr-only">Coupon code</label>
              <div className="flex gap-3">
                <input
                  id="checkout-coupon"
                  placeholder="Enter coupon code"
                  value={couponCode}
                  // Sirf A-Z aur 0-9, apne aap capital
                  onChange={(e) => {
                    setCouponCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                    setCouponError("");
                  }}
                  onKeyDown={(e) => {
                    // Enter se poora checkout form submit na ho — sirf coupon apply
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleApplyCoupon();
                    }
                  }}
                  maxLength={LIMITS.couponMax}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  aria-invalid={!!couponError}
                  aria-describedby={couponError ? "checkout-coupon-error" : undefined}
                  className={`${inputClass(couponError)} flex-1`}
                />
                <button
                  type="button"
                  onClick={handleApplyCoupon}
                  disabled={couponBusy || !couponCode}
                  className="btn-primary !px-5 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {couponBusy ? "Applying..." : "Apply"}
                </button>
              </div>
              {couponError && (
                <p id="checkout-coupon-error" role="alert" className="mt-1.5 text-xs text-mdn-danger">
                  {couponError}
                </p>
              )}
            </div>
          )}
          {couponMessage && <p className="mt-2 text-sm text-mdn-green">{couponMessage}</p>}
        </section>

        {/* Every line the customer is actually charged, itemised — these
            numbers come from the server's cart totals, which share one
            calculation with the Razorpay order amount (see
            server/utils/orderPricing.js), so what's shown here is exactly
            what the payment popup will ask for. */}
        <section className="card space-y-1.5 p-4 sm:p-5">
          <h3 className="mb-1 font-heading text-base font-semibold text-mdn-ink">Price details</h3>

          <div className="flex items-center justify-between text-sm text-mdn-gray">
            <span>Subtotal</span><span>₹{cart.subtotal}</span>
          </div>

          {cart.discount > 0 && (
            <div className="flex items-center justify-between text-sm text-mdn-green">
              <span>Discount{cart.couponDetails?.code ? ` (${cart.couponDetails.code})` : ""}</span>
              <span>-₹{cart.discount}</span>
            </div>
          )}

          <div className="flex items-center justify-between text-sm text-mdn-gray">
            <span>Shipping</span>
            {cart.shippingFee > 0 ? (
              <span>₹{cart.shippingFee}</span>
            ) : (
              <span className="font-semibold text-mdn-green">FREE</span>
            )}
          </div>

          <div className="flex items-center justify-between text-sm text-mdn-gray">
            <span>GST ({Math.round((cart.taxRate ?? 0.05) * 100)}%)</span>
            <span>₹{cart.tax}</span>
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-mdn-border pt-2 text-base font-bold text-mdn-white">
            <span>Total payable</span><span className="text-mdn-green">₹{cart.total}</span>
          </div>

          <p className="pt-1 text-xs text-mdn-gray/70">
            All taxes included. This is the final amount — the payment popup will show ₹{cart.total}, nothing extra
            is added later.
          </p>

        </section>

        <div>
          <button
            type="submit"
            disabled={placing || !canContinue}
            aria-describedby={!canContinue ? "checkout-pay-hint" : undefined}
            className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {placing ? "Processing..." : `Pay ₹${cart.total} & Place Order`}
          </button>
          {!canContinue && !placing && (
            <p id="checkout-pay-hint" className="mt-2 text-xs text-mdn-gray">
              {!formValid
                ? "Fill in all required delivery details to continue."
                : delivery.status === "unavailable"
                  ? "We don't deliver to this pincode yet. Use a different address or contact customer support."
                  : "Checking delivery for your pincode…"}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
