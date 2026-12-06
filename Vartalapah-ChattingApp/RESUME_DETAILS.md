# Vārtālāpaḥ — Resume Reference Sheet

Everything below is taken from the actual codebase (verified against `package.json`,
routes, models, hooks and configs), so nothing here is padding you can't defend in
an interview.

---

## 1. One-line project descriptions (pick one)

- **Short:** Full-stack MERN real-time chat application with Socket.IO, hybrid Google OAuth + JWT authentication, group chats and Cloudinary media sharing.
- **Medium:** Vārtālāpaḥ — a production-deployed MERN chat platform supporting one-to-one and group messaging over WebSockets, with Google OAuth 2.0 and email-OTP-verified password auth, httpOnly JWT sessions, CSRF protection, rate limiting, read receipts, typing indicators and presence.
- **Long (resume bullet block):** Built and deployed a full-stack real-time chat application (MERN + Socket.IO) serving one-to-one and group conversations with live typing indicators, online presence, read receipts and media sharing; implemented a dual authentication system (Google OAuth 2.0 + bcrypt password login unified onto a single account) secured with httpOnly JWT cookies, double-submit CSRF tokens, tiered rate limiting and HMAC-hashed email OTPs.

---

## 2. Languages

- JavaScript (ES2022+) — the entire stack
- JSX (React)
- HTML5
- CSS3 (Tailwind utility CSS + custom CSS variables + `@theme`)
- JSON (config, API payloads)
- Markdown (project documentation)

---

## 3. Frameworks & Core Libraries

### Frontend
| Tech | Version | Used for |
|---|---|---|
| React | 19 | Component UI, hooks-based architecture |
| Vite | 7 | Dev server + production bundler |
| React Router DOM | 7 | Client-side routing / protected routes |
| Tailwind CSS | 4 | Utility-first styling, theme tokens |
| Material UI (MUI) | 7 | Dialogs, inputs, action sheets, icons |
| Emotion (`@emotion/react`, `@emotion/styled`) | 11 | MUI's styling engine |
| `@react-oauth/google` | 0.13 | Google Sign-In button + ID token flow |
| Socket.IO Client | 4.8 | Real-time WebSocket transport |
| ESLint 10 (flat config) | — | Linting (`react-hooks`, `react-refresh` plugins) |

### Backend
| Tech | Version | Used for |
|---|---|---|
| Node.js | 18+ | Runtime |
| Express | 5 | REST API + middleware pipeline |
| MongoDB + Mongoose | 8 | Database + ODM schemas |
| Socket.IO | 4.8 | Real-time messaging, typing, presence |
| jsonwebtoken | 9 | JWT signing/verification |
| bcryptjs | 3 | Password hashing |
| google-auth-library | 11 | Server-side Google ID token verification |
| Nodemailer | 9 | SMTP mail transport (dev) |
| Brevo HTTPS API | — | Transactional email in production |
| Multer + multer-storage-cloudinary | 2 | Multipart upload handling |
| Cloudinary SDK | 2 | Image/video storage + delivery |
| express-rate-limit | 8 | Tiered rate limiting |
| cookie-parser, cors, dotenv | — | Cookies, CORS, env config |
| nodemon | 3 | Dev auto-reload |

---

## 4. Authentication & Security (the part interviewers ask about)

- **Hybrid authentication** — Google OAuth 2.0 *and* username/email + password both resolve to a **single user account** (no duplicate records); a Google-only user can add a password later and log in either way.
- **Google OAuth 2.0** — ID token is verified **server-side** with `google-auth-library`, including Google's own `email_verified` claim; the frontend token is never trusted.
- **JWT session tokens** stored in **httpOnly cookies** (not localStorage) — immune to XSS token theft; `secure: true` + `sameSite: 'none'` in production for cross-domain (Vercel ↔ Render) auth.
- **"Remember me"** — 30-day session vs. the 7-day default, driven by JWT expiry + cookie maxAge.
- **bcrypt password hashing** — passwords are never stored or returned in plain text; a password-strength checklist is enforced on both client and server.
- **Email OTP (6-digit one-time codes)** for signup, password reset and account deletion:
  - codes stored as **HMAC hashes**, never plaintext
  - 10-minute expiry (TTL-indexed `EmailOtp` collection)
  - 5 wrong attempts → code destroyed
  - 60-second per-address resend cooldown
- **CSRF protection** — custom **double-submit cookie** middleware on every state-changing request, with a `GET /api/auth/csrf` fallback endpoint because the SPA and API live on different domains in production.
- **Tiered rate limiting** — separate limits for sensitive auth (login/register), lightweight lookups (email existence checks) and outbound email routes.
- **Route-level auth middleware** (`protect.js`) guarding all private REST endpoints.
- **Socket.IO handshake authentication** — the JWT cookie is validated before a socket joins any room, so WebSockets are not an unauthenticated back door.
- **Server-enforced blocking** — a blocked user's messages are rejected at the API/socket layer, not merely hidden in the UI.
- **Soft delete** of accounts — the other participant's conversation history stays intact.
- **Centralised error handler** — no stack traces or internal details leaked to clients.
- **CORS locked to a single configured origin** (`CLIENT_URL`) for both REST and Socket.IO.

---

## 5. Real-Time Engineering (Socket.IO)

- Per-user **socket rooms** for private chats and per-group rooms for group chats
- Live events: message send/receive, **typing / stop-typing** indicators, **online-users** presence broadcast, **user-status** (online/offline + `lastSeen`), read receipts
- Presence tracking with a `lastSeen` timestamp persisted to MongoDB on disconnect
- Instant reflection of message **edit** and **delete/unsend** on both sides
- Web Audio API notification "ping" generated at runtime (no audio asset shipped)

---

## 6. Feature List (product side)

**Messaging**
- One-to-one private chats with any registered user
- Group chats with admin role, add/remove members, group rename, group avatar
- Photo & short-video sharing via Cloudinary (5 MB image / 20 MB video limits, type + duration validation)
- Reply-to-message, forward message, edit, delete-for-me, unsend
- Typing indicators, online/offline presence, "last seen", blue-tick read receipts
- User search by name or email
- Screenshot-taken notice (desktop keyboard detection + native-wrapper bridge, deliberately avoiding false-positive heuristics)

**Chat management**
- Block / unblock (server-enforced)
- Pin chats, archive chats, hide conversations
- Sidebar with last-message preview, unread state and timestamp

**Account**
- Profile page & profile image upload
- Light/dark theme toggle, persisted, with a pre-paint script preventing flash-of-dark
- Account deletion gated behind an emailed OTP, then soft-deleted

**Mobile UX**
- Composer stays above the on-screen keyboard using the `visualViewport` API
- Safe-area padding (notch, Dynamic Island, gesture bar)
- Long-press bottom sheet for message actions
- Full-screen media viewer with pinch/double-tap zoom and swipe navigation
- Android hardware Back closes the open chat/sheet/dialog instead of exiting
- 44px minimum tap targets, bottom navigation bar

**Landing page**
- Animated hero with sliding poster marquee and floating chat-bubble animation whose lane geometry is **measured from the live layout at runtime** (nothing hard-coded)
- Sticky navbar revealed on scroll, scroll-reveal animations, click-spark canvas effect
- Stats, features, how-it-works, testimonials carousel, FAQ accordion
- All motion disabled under `prefers-reduced-motion` (accessibility)

---

## 7. Architecture & Code Quality

- **Layered frontend architecture**: `api/` (single `httpClient` + one module per resource — nothing else calls `fetch`), `context/`, `hooks/chat` + `hooks/ui`, `components/{auth,chat,home,ui}`, `pages/`, `routes/`, `constants/`, `utils/`
- **Custom React hooks** for all stateful logic — `useMessages`, `useChatList`, `useChatSocket`, `useGroupActions`, `useChatRelations`, `useMessageActions`, `useProfileActions`, plus UI hooks `useVisualViewport`, `useLongPress`, `useBackGuard`, `useReveal`, `useToast`, `useMediaQuery`, `useSelection`
- **Context API** providers for Auth, Socket and Theme (no Redux needed)
- **`@/` path alias** (Vite + jsconfig) so files can move without breaking imports
- **Manual vendor chunk splitting** in Vite (`react-vendor`, `mui-vendor`, `vendor`) to cut initial bundle size and maximise browser cache reuse across deploys
- **RESTful API** with 4 Mongoose models (User, Message, Group, EmailOtp) and 5 route modules (auth, users, messages, groups, upload)
- **Unified relation endpoint** — block/pin/archive/hide all handled through one `PUT /api/users/:id/relation` route
- **Automated API test suite** (`npm test`) covering auth, users, blocking, messages, groups, uploads and deletion — creates its own fixtures and cleans up afterwards
- **Zero-warning ESLint** flat config
- Full project documentation set: README, PROJECT_EXPLANATION, SETUP, TESTING, REFACTOR_REPORT

---

## 8. Deployment / DevOps

- **Frontend:** Vercel (Vite build, SPA rewrite via `vercel.json`, `VITE_*` build-time env vars)
- **Backend:** Render (Express + Socket.IO web service)
- **Database:** MongoDB Atlas (free shared cluster)
- **Media CDN:** Cloudinary
- **Email:** dual transport chosen by environment — Nodemailer/SMTP locally, **Brevo HTTPS API in production** because Render's free tier blocks outbound SMTP ports 25/465/587
- Cross-domain cookie auth configured for the Vercel ↔ Render split (`secure` + `sameSite=none` + exact-origin CORS)
- Environment-based configuration via `dotenv`; secrets never committed
- Git / GitHub version control
- Entire stack runs on free tiers — **zero running cost**

---

## 9. Skills you can list on the resume

`JavaScript` · `React 19` · `Node.js` · `Express 5` · `MongoDB` · `Mongoose` ·
`Socket.IO / WebSockets` · `REST API design` · `JWT authentication` ·
`Google OAuth 2.0` · `bcrypt` · `CSRF protection` · `Rate limiting` ·
`OTP / email verification` · `Nodemailer & SMTP` · `Cloudinary` · `Multer` ·
`Tailwind CSS` · `Material UI` · `Vite` · `React Router` · `React Context API` ·
`Custom React Hooks` · `Responsive & mobile-first design` · `Web accessibility (prefers-reduced-motion, tap targets)` ·
`Vercel` · `Render` · `MongoDB Atlas` · `Git & GitHub` · `ESLint` · `API testing`

---

## 10. Ready-to-paste resume bullets

> **Vārtālāpaḥ — Real-Time Chat Application** · React, Node.js, Express, MongoDB, Socket.IO
> *[live: vartalapah-chatting-webapp.vercel.app]*
>
> - Developed a full-stack MERN chat platform supporting one-to-one and group messaging over Socket.IO, with live typing indicators, online presence, read receipts and edit/unsend, deployed on Vercel + Render with MongoDB Atlas.
> - Implemented a hybrid authentication system combining Google OAuth 2.0 (server-side ID-token verification) with bcrypt password login on a single unified account, using JWT sessions in httpOnly cookies configured for cross-domain deployment.
> - Hardened the API with double-submit-cookie CSRF protection, tiered express-rate-limit rules, route-level auth middleware and HMAC-hashed 6-digit email OTPs (expiry, attempt limits, resend cooldown) for signup, password reset and account deletion.
> - Built group chat with admin-controlled membership and Cloudinary-backed image/video sharing via Multer, with server-side type, size and duration validation.
> - Architected the frontend around custom React hooks and Context API with a single-entry API layer, Tailwind CSS + MUI theming (light/dark), and manual Vite chunk splitting to reduce initial bundle size.
> - Engineered a mobile-first chat UI using the `visualViewport` API for keyboard-aware input, safe-area insets, long-press action sheets and Android back-button handling; wrote an automated API test suite covering auth, messaging, groups and uploads.
