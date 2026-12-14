import { lazy, Suspense } from "react";
import { Routes, Route, useLocation } from "react-router-dom";
import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import ProtectedRoute from "./components/ProtectedRoute";
import AdminRoute from "./components/AdminRoute";
import ScrollToTop from "./components/ScrollToTop";
import MDNLoader from "./components/MDNLoader";
import ErrorBoundary from "./components/ErrorBoundary";
import ScrollProgressBar from "./components/motion/ScrollProgressBar";
import { useSmoothScroll } from "./lib/useSmoothScroll";
import Home from "./pages/Home"; // kept eager — it's the landing page, no point lazy-loading it

// Everything else loads on demand, so the first paint only ships the code
// the home page actually needs.
const Login = lazy(() => import("./pages/Login"));
const Signup = lazy(() => import("./pages/Signup"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Products = lazy(() => import("./pages/Products"));
const SectionProducts = lazy(() => import("./pages/SectionProducts"));
const ProductDetail = lazy(() => import("./pages/ProductDetail"));
const Cart = lazy(() => import("./pages/Cart"));
const Checkout = lazy(() => import("./pages/Checkout"));
const Orders = lazy(() => import("./pages/Orders"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminProducts = lazy(() => import("./pages/AdminProducts"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AdminCoupons = lazy(() => import("./pages/AdminCoupons"));
const AdminPincodes = lazy(() => import("./pages/AdminPincodes"));
const Sale = lazy(() => import("./pages/Sale"));
const AdminOrders = lazy(() => import("./pages/AdminOrders"));
const AdminSettings = lazy(() => import("./pages/AdminSettings"));
const SearchResults = lazy(() => import("./pages/SearchResults"));
// New: Customer Support page (linked from Navbar "Customer Support" and
// Footer "Customer Support"), lazy-loaded like the other secondary pages.
const CustomerSupportPage = lazy(() => import("./pages/CustomerSupportPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const AdminEnquiries = lazy(() => import("./pages/AdminEnquiries"));
const Blogs = lazy(() => import("./pages/Blogs"));
const BlogDetail = lazy(() => import("./pages/BlogDetail"));

export default function App() {
  const location = useLocation();
  useSmoothScroll();

  return (
    <div className="flex min-h-screen flex-col bg-mdn-black">
      <ScrollProgressBar />
      <ScrollToTop />
      <Navbar />
      {/* No `container` here on purpose. Tailwind's `container` caps width
          at the CURRENT BREAKPOINT's value rather than the viewport, so a
          1023px-wide window was pinned to 768px and a 1279px one to
          1024px — that's the empty band down both sides of every page, at
          its worst just below each breakpoint. It also silently overrode
          the per-section `max-w-shell`, which only lined up by coincidence
          at >=1536px. Width and gutters belong to the sections themselves
          (`mx-auto max-w-shell px-4 sm:px-6 lg:px-[34px]`), so main just fills. */}
      <main className="flex-1">
        {/* Wraps the routed page content only (not Navbar/Footer) — a
            render-time crash on one page (e.g. unexpected API shape) now
            shows this fallback instead of unmounting the entire app to a
            blank white screen. Keyed by pathname so navigating away from
            the crashed page remounts the boundary instead of it staying
            stuck on the fallback for the rest of the session. */}
        <ErrorBoundary
          key={location.pathname}
          fallback={
            <div className="mx-auto max-w-lg px-4 py-24 text-center">
              <p className="text-lg font-semibold text-mdn-white">Something went wrong loading this page.</p>
              <p className="mt-2 text-sm text-mdn-gray">Please refresh, or go back and try again.</p>
            </div>
          }
        >
          <Suspense fallback={<MDNLoader label="Loading" className="py-24" />}>
            {/* Har route change pe halka fade + rise (key se remount) */}
            <div key={location.pathname} className="page-enter">
              <Routes>
                {/* Public — browsable without login */}
                <Route path="/" element={<Home />} />
                <Route path="/login" element={<Login />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/forgot-password" element={<ForgotPassword />} />
                <Route path="/products" element={<Products />} />
                <Route path="/products/section/:section" element={<SectionProducts />} />
                <Route path="/products/:slug" element={<ProductDetail />} />
                <Route path="/search" element={<SearchResults />} />
                <Route path="/cart" element={<Cart />} />
                <Route path="/support" element={<CustomerSupportPage />} />
                <Route path="/sale" element={<Sale />} />
                <Route path="/blogs" element={<Blogs />} />
                <Route path="/blogs/:slug" element={<BlogDetail />} />

                {/* Requires login — contacting support is gated so every
                    enquiry is tied to a real account and the email field can
                    be trusted (and therefore locked) in the form. */}
                <Route
                  path="/contact"
                  element={
                    <ProtectedRoute>
                      <ContactPage />
                    </ProtectedRoute>
                  }
                />

                {/* Requires login */}
                <Route
                  path="/checkout"
                  element={
                    <ProtectedRoute>
                      <Checkout />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/orders"
                  element={
                    <ProtectedRoute>
                      <Orders />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <Profile />
                    </ProtectedRoute>
                  }
                />

                {/* Admin */}
                <Route
                  path="/admin/products"
                  element={
                    <AdminRoute>
                      <AdminProducts />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/orders"
                  element={
                    <AdminRoute>
                      <AdminOrders />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/users"
                  element={
                    <AdminRoute>
                      <AdminUsers />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/coupons"
                  element={
                    <AdminRoute>
                      <AdminCoupons />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/pincodes"
                  element={
                    <AdminRoute>
                      <AdminPincodes />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/settings"
                  element={
                    <AdminRoute>
                      <AdminSettings />
                    </AdminRoute>
                  }
                />
                <Route
                  path="/admin/enquiries"
                  element={
                    <AdminRoute>
                      <AdminEnquiries />
                    </AdminRoute>
                  }
                />
              </Routes>
            </div>
          </Suspense>
        </ErrorBoundary>
      </main>
      {!location.pathname.startsWith("/admin") && <Footer />}
    </div>
  );
}
