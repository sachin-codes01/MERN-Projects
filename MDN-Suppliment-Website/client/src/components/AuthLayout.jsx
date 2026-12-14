import { Link } from "react-router-dom";
import { GoogleLogin } from "@react-oauth/google";

export default function AuthLayout({ title, switchText, switchLabel, switchTo, googleText, onGoogleSuccess, onGoogleError, children, notice, showGoogle = true, wide = false }) {
  return (
    <div className="flex min-h-[70vh] items-center justify-center px-3 py-5 sm:px-6 sm:py-8">
      <section className={`w-full ${wide ? "max-w-6xl" : "max-w-xl"} rounded-2xl border border-mdn-border bg-mdn-charcoal p-4 shadow-sm sm:rounded-3xl sm:p-6 lg:p-8`}>
        <header className="mb-5 text-center sm:mb-6">
          <h1 className="font-heading text-2xl font-semibold text-mdn-ink sm:text-3xl">{title}</h1>
          <span className="mx-auto mt-3 block h-0.5 w-20 bg-mdn-green" />
          <p className="mt-3 text-sm text-mdn-ink">{switchText} <Link to={switchTo} className="font-medium text-mdn-green underline underline-offset-2">{switchLabel}</Link></p>
          {notice && <p className="mx-auto mt-4 max-w-lg rounded-lg bg-mdn-green/10 px-3 py-2 text-sm text-mdn-green">{notice}</p>}
        </header>

        <div className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-md"}`}>{children}</div>
        {showGoogle && <div className={`mx-auto mt-5 flex w-full ${wide ? "max-w-5xl" : "max-w-md"} flex-col items-center gap-3`}>
          <div className="flex w-full items-center gap-3 text-xs text-mdn-gray"><span className="h-px flex-1 bg-mdn-border" /><span>OR</span><span className="h-px flex-1 bg-mdn-border" /></div>
          <GoogleLogin onSuccess={onGoogleSuccess} onError={onGoogleError} text={googleText} theme="outline" shape="pill" />
        </div>}
      </section>
    </div>
  );
}

