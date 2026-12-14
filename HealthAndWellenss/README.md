# Shree Radhey Shyam Health & Wellness Centre (MERN)

Customer website + staff/admin panel. React (Vite) + Tailwind CSS + Material UI on the front, Express + MongoDB on the back.

## Run locally

1. Start MongoDB (Compass → `mongodb://127.0.0.1:27017`, database **health_wellness**).
2. Backend
   ```bash
   cd server
   npm install
   npm run seed        # therapies, sample offers, first admin (login from server/.env)
   npm run seed:demo   # optional: 5 demo customers with visits (only if DB has no customers)
   npm run dev         # http://localhost:5000
   ```
3. Frontend (new terminal)
   ```bash
   cd client
   npm install
   npm run dev         # http://localhost:5173
   ```

Staff panel: http://localhost:5173/admin/login (admin email/password are in `server/.env` — change the password in Settings → My Account).

**OTP:** Email verification and login continue to use the configured email provider. New registrations also verify the mobile number through SecureOTP. Set `SECUREOTP_API_KEY` in `server/.env` from the SecureOTP dashboard, optionally set `SECUREOTP_APP_NAME=ShreeRadheyShyam`, then set `OTP_DEV_MODE=false` to send real SMS. Keep the key on the server; do not add it to `client/.env`. With `OTP_DEV_MODE=true`, phone OTPs are shown in the development UI and server console and no SMS is sent.

## Customer flow

Welcome → New Customer (Personal → email OTP → phone OTP → Wellness → Consent) → **Success with unique ID + QR** → Home dashboard → Therapies → Book (date, slot, offer) → Confirmation (+ Add to Calendar) → Appointments / Visit history → Rate visit → Follow-ups & reminders → Loyalty & offers → Profile (edit, consent, QR wallet card).

Returning customers log in with mobile + OTP. The QR links to `/scan/<ID>`: logged-in staff see the full profile, anyone else only sees name + ID.

## Staff & admin panel

| Page | Staff | Admin |
| --- | --- | --- |
| Dashboard (stats, growth, popularity, today's schedule) | ✓ | ✓ |
| Customers (search, profile, notes, book, call/WhatsApp) | ✓ | ✓ + deactivate |
| Appointment calendar (day/week, add, complete, cancel, no-show) | ✓ | ✓ |
| Therapies | view | add / edit / hide / delete |
| Follow-ups (WhatsApp link, mark sent) | ✓ | ✓ |
| Feedback | view | + testimonial toggle |
| Loyalty & offers | view | create / edit / delete |
| Reports (date range, charts, CSV export) | – | ✓ |
| Settings: centre info, time slots, slot capacity, booking window, loyalty rules, staff accounts | password only | ✓ |

## User-friendly extras

- Toast popups for every action, confirmation dialogs before cancel/delete/logout
- Notification bell (customer + staff) with unread count, polled every minute, popup on new items
- Automatic reminders: "appointment today/tomorrow" and due follow-ups (job runs every 30 min)
- Inline form validation (on blur + on submit) mirrored by server validation
- Registration draft survives a page refresh; OTP auto-submits, supports paste, 30s resend timer
- Double-click safe: buttons lock while saving, server uses atomic updates and unique indexes

## Folder structure

```
client/src/
  api/            client.js (fetch + token), index.js (all endpoints by name)
  context/        Auth (customer + staff), Feedback (toast + confirm), Settings
  components/
    brand/        Logo, LeafDecor
    common/       QR card, OTP input/step, notification bell, slot picker, guards...
    layout/       AuthShell, CustomerLayout (navbar + bottom tabs), AdminLayout (sidebar)
    admin/        Booking/Reminder dialogs, appointment actions, stat cards
  pages/          Welcome, Login, Scan, register/*, customer/*, admin/*
  utils/          format (dates, ₹), validators, downloads (.ics, QR card, CSV)
  theme.js        MUI theme   ·   index.css  Tailwind theme colours

server/src/
  config/         db.js, constants.js (defaults for settings)
  models/         Customer, Therapy, Appointment, Reminder, Feedback, Offer, Staff, Notification, Setting, Otp, Counter
  controllers/    auth, customer, therapy, appointment, engagement, staff, admin/*
  services/       booking (slots, capacity, offers), settings (cached), notifications
  jobs/           reminderJob.js
  routes/         index.js (public + customer), adminRoutes.js (staff/admin)
  middleware/     auth (protectCustomer / protectStaff / adminOnly), rate limits, errors
  seed/           seed.js, seedDemo.js
```

## Adding something new (example: Blog)

1. `server/src/models/Blog.js` → `controllers/blogController.js` → add routes in `routes/index.js` (public) and `routes/adminRoutes.js` (admin CRUD).
2. `client/src/api/index.js` → add `blogs: () => request('/blogs')`.
3. `client/src/pages/customer/Blog.jsx` → add `<Route>` in `App.jsx` and a link in `CustomerLayout.jsx`.
4. Admin page in `pages/admin/` + a `MENU` entry in `AdminLayout.jsx`.

Brand colours: `client/src/index.css` (`@theme`) and `client/src/theme.js`. Replace `client/public/logo.svg` with your real logo; add therapy photos from Admin → Therapies → Edit → Photo URL.

## Therapy images

Admin: Therapies -> Add/Edit -> Therapy images. Upload a card cover and gallery photos, or paste image URLs. Four gallery slots are available initially; up to 12 gallery images can be saved. Existing cover-only therapies remain editable. Gallery uploads automatically set a cover when one has not been chosen. JPEG, PNG and WebP uploads are limited to 5 MB per file.

Uploaded files are stored in server/uploads/therapies and served at /api/media. Keep this directory on persistent storage and include it in backups when deploying; it is excluded from Git. Removing a gallery entry unlinks the image from that therapy; original uploaded files are retained.

Integration check (uses an isolated temporary MongoDB database): run node --test src/tests/therapyImages.test.js from server.


## Email OTP login setup

Customer login now uses an email address and a six-digit emailed code. Registration verifies email; mobile remains a contact field. Staff login is unchanged. Existing customers must have a unique email on their profile. Profiles without email need a staff-assisted update before they can log in. Duplicate emails must be resolved before the unique email index can be created.

1. In Resend, add and verify the domain you will send from. Copy the DNS records Resend displays into the DNS provider for that domain, then wait for Resend to show the domain as verified. Do not guess or reuse DNS values from another domain.
2. Create a Resend API key with permission to send email.
3. Add these values to the Render backend service under **Environment** (keep the existing database, JWT, and `CLIENT_URL` settings):

```dotenv
RESEND_API_KEY=re_your_private_api_key
RESEND_FROM="Shree Radhey Shyam Health & Wellness Centre <otp@your-verified-domain>"
EMAIL_OTP_DEV_MODE=false
```

Replace the example sender domain with your verified domain. `RESEND_FROM` must use an address on that domain. Keep `RESEND_API_KEY` server-side; never add it to client/Vercel variables or commit it. The backend sends OTP email with an HTTPS `POST` to Resend and has no SMTP fallback.

4. Save the Render environment variables and redeploy the backend.
5. Register using an inbox you own, verify the emailed code, and finish registration. Later, use the same email on the login page, click Get OTP, and enter the new code. Check spam and your provider's delivery logs if necessary.

Never put email credentials in client environment variables or commit `server/.env`. Google credentials are not needed for the email OTP flow. For local preview only, `EMAIL_OTP_DEV_MODE=true` with `NODE_ENV=development` bypasses delivery. Production never returns preview codes, even if that flag is set.

## Google sign-in setup

Google sign-in is available on customer login and registration. Google verifies the account email; new customers still complete the centre's required profile, wellness, and consent fields. Existing customers with the same verified email are signed in directly.

1. In [Google Cloud Console](https://console.cloud.google.com/), create or select a project and configure the OAuth consent screen.
2. Create an OAuth client ID with application type **Web application**. Add these **Authorized JavaScript origins**:
   - `https://mern-projects-cyan.vercel.app`
   - `http://localhost:5173` for local development
   No redirect URI or client secret is used by this Google Identity Services flow.
   If the consent screen is in **Testing** mode, add the Google accounts you will test with as test users.
3. Add the resulting client ID as `VITE_GOOGLE_CLIENT_ID` in the Vercel frontend project's Environment Variables and as `GOOGLE_CLIENT_ID` in the Render backend service's Environment. Use the same client ID for both; it is public and is not an API secret.
4. Redeploy both frontend and backend. Confirm the production Vercel origin is listed in the Google OAuth client before trying the button.

Google ID tokens are verified by the backend against Google's published signing keys, audience, issuer, and expiry before they can log in or authorize a registration. See Google's [backend authentication guidance](https://developers.google.com/identity/sign-in/web/backend-auth) and [web client ID setup](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid).

Run the isolated database authentication tests from `server`:

```sh
node --test src/tests/emailAuth.test.js
```

Resend setup: https://resend.com/docs/dashboard/domains/introduction
