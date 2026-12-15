# CampusSwap

CampusSwap is a campus-only second-hand marketplace where verified college students buy and sell textbooks, electronics, hostel essentials, stationery, furniture, and other items inside their own campus community.

## What CampusSwap Does

Students register with their college email, complete a 6-digit email OTP check, and submit a college ID for campus admin verification. Every listing browse request, search, report, favorite, and moderation action is scoped to the student's assigned campus (`campusCode`), keeping listings relevant to students who can complete in-person handovers on campus.

## Main Features

- **Student Accounts & Verification**: Registration, login, and logout using Argon2 password hashing, cryptographically generated 6-digit email OTP verification, and private college ID uploads reviewed by campus administrators.
- **Strict Campus Isolation**: Listings, searches, favorites, reports, and moderation views are filtered server-side by `campusCode`.
- **Listing Management**: Create, edit, mark as sold, or delete listings across supported categories (`books`, `electronics`, `stationery`, `hostel`, `chairs and tables`, `other`) with up to 2 product photos.
- **Discovery, Search & Filtering**: Combined `/api/listings/home` bootstrap endpoint, text search, category filtering, study material shelf, and cursor/page navigation (`limit + 1` pagination).
- **Saved Items (Favorites)**: Toggle and view saved campus listings with localized client cache patching.
- **Direct Campus Handovers**: One-tap WhatsApp contact link populated for active listings so verified buyers and sellers can coordinate physical handovers without sharing sensitive account internals.
- **Safety, Reporting & Auto-Block**: Users can report listings, sellers, or submit admin support messages; sellers accumulating 5 distinct verified open peer reports are automatically blocked and their active sessions invalidated.
- **Admin Dashboard**: Campus-scoped and global management for student verification approvals/rejections, blocking/unblocking, user deletion cascade, listing moderation, report resolution, campus management, and homepage announcement banners.
- **Responsive UI & Single-Loader UX**: Mobile-first Vanilla HTML/CSS layout with responsive Cloudinary images (`srcset`/`sizes`) and one themed CSS/SVG `GooeyLoader` per page with `prefers-reduced-motion` support.

## Technologies Used

- **Frontend**: HTML5, Vanilla CSS3, Vanilla JavaScript (ES Modules)
- **Backend**: Node.js (`>=24`), Express 5
- **Database**: MongoDB Atlas, Mongoose 9
- **Authentication & Security**: JWT in `HttpOnly` cookies (`authVersion` revocation), Argon2, Helmet, `express-rate-limit`, `Origin`/CORS checks
- **Media Processing & Storage**: Multer, Sharp (EXIF stripping and WebP conversion), Cloudinary
- **Email Delivery**: Nodemailer over SMTP
- **Hosting Configuration**: Vercel static frontend delivery + Node serverless API (`api/index.js`)

## Architecture & Folder Structure

### Request Flow

```
Browser (HTML / CSS / ES Modules in frontend/)
   │
   ├── Static HTML, CSS, JS, assets ──▶ Served directly by Vercel CDN (or Express static locally)
   │
   └── /api/* requests ────────────────▶ Express App (backend/src/app.js / api/index.js)
                                           ├── Helmet, CORS/Origin, compression, cookies
                                           ├── Route rate limiters & auth/campus middleware
                                           ├── Controllers & in-memory TTL cache
                                           └── Mongoose ODM ──▶ MongoDB Atlas / Cloudinary
```

### Project Structure

```
Campuswap/
├── api/
│   └── index.js                # Vercel serverless handler exporting the Express app
├── backend/
│   ├── src/
│   │   ├── config/             # Campus seed configuration
│   │   ├── controllers/        # Auth, OTP, listings, favorites, users, reports, admin
│   │   ├── middleware/         # Auth/role/campus scope, uploads, compression, errors, rate limits
│   │   ├── routes/             # Express API routers mounted under /api/*
│   │   ├── utils/              # Short-lived TTL cache, Cloudinary & mailer helpers
│   │   ├── app.js              # Express application, security headers, CORS, static & API routes
│   │   └── server.js           # Local HTTP server startup, DB init & graceful shutdown
│   ├── tests/                  # Node test runner integration & unit suites
│   └── .env.example            # Template for required environment variables
├── database/
│   ├── models/                 # Mongoose schemas & indexes (User, Listing, Favorite, Report, Campus, etc.)
│   ├── db.js                   # Cached MongoDB connection helper tuned for local & serverless pools
│   └── initCampuses.js         # Initial campus seeding helper
├── frontend/
│   ├── assets/                 # Brand logos and favicon
│   ├── css/                    # Page and shared stylesheets (including global.css loader styles)
│   ├── html/                   # Static HTML pages (index, auth, product, sell, favorites, my-listings, profile, admin, privacy, terms)
│   └── js/
│       ├── admin/              # Modular admin panel scripts
│       ├── api.js              # Request wrapper, stale-while-revalidate cache & favorite cache patching
│       ├── auth.js             # Session hydration & auth helpers
│       ├── cards.js            # Listing card renderer & responsive Cloudinary image URLs
│       ├── loader.js           # GooeyLoader DOM/SVG filter & single-load page overlay helper
│       └── ...                 # Page controllers (home, product, sell, favorites, my-listings, profile, login)
├── .gitignore
├── package.json
├── server.js                   # App entry connecting DB on cold start
└── vercel.json                 # Vercel output directory, redirects, rewrites & security/cache headers
```

## How the Application Works

1. **Onboarding & Verification**: Users sign up using `POST /api/auth/register`, verify email ownership via OTP (`/api/auth/otp/*`), and optionally upload a college ID image converted to private WebP assets (`PUT /api/users/me/verification`).
2. **Session Management**: Authenticated requests receive a signed JWT in an `HttpOnly`, `SameSite=Lax` cookie tied to `user.authVersion`. Logging out, blocking, deleting, or changing security state increments/invalidates the server auth cache (`invalidateAuthUser`) and session.
3. **Browsing & Navigation**: Loading `/` fetches `/api/listings/home` (combining current user metadata, homepage banners/content, saved favorite IDs, recent campus listings, and study materials in one request). `frontend/js/api.js` serves fresh cached reads immediately and runs background revalidation when appropriate without full-page reloads.
4. **Mutations & Moderation**: Listing creation/updates/deletion, favorites, and peer reports trigger targeted cache invalidation or localized `favoriteIds` cache patching so UI state stays synchronized across views.

## Installation & Local Setup

### Prerequisites

- Node.js `>=24`
- MongoDB Atlas (or local MongoDB instance)
- Cloudinary account (for image storage)
- SMTP credentials (for OTP email delivery)

### Setup Steps

1. Clone the repository:
   ```sh
   git clone https://github.com/KrishnaBhadane/Campuswap.git
   cd Campuswap
   ```

2. Install dependencies:
   ```sh
   npm install
   ```

3. Create your local environment file from the example template:
   ```sh
   cp backend/.env.example backend/.env
   ```
   Fill in valid values inside `backend/.env`. Never commit `.env` files or secrets to Git.

## Environment Variables

Refer to `backend/.env.example` for the expected keys:

| Variable | Purpose |
|---|---|
| `NODE_ENV` | Runtime mode (`development` or `production`) |
| `PORT` | Local HTTP port for Express (defaults to `5000` if omitted) |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_SECRET` | Secret key for signing session JWTs (at least 32 characters) |
| `FRONTEND_URL` | Allowed frontend origin URL (e.g. `http://localhost:5000`) |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud identifier |
| `CLOUDINARY_API_KEY` | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret |
| `SMTP_HOST` | Outbound SMTP hostname |
| `SMTP_PORT` | Outbound SMTP port (e.g. `587`) |
| `SMTP_USER` | SMTP authentication username |
| `SMTP_PASS` | SMTP authentication password |
| `MAIL_FROM` | Sender address used on OTP emails |

## Running Locally

Express serves both the `frontend/` static pages/assets and all `/api/*` endpoints from the same server process:

- **Development (watch mode)**:
  ```sh
  npm run dev
  ```
- **Standard server run**:
  ```sh
  npm run server
  ```

Once running, open `http://localhost:<PORT>/api/health` (default port `5000`). Expected response:

```json
{ "success": true, "message": "CampusSwap API running" }
```

### Running Tests & Checks

Run JavaScript syntax checks across backend and frontend modules:

```sh
for f in server.js api/index.js database/*.js database/models/*.js backend/src/*.js backend/src/**/*.js frontend/js/*.js frontend/js/admin/*.js; do node --check "$f" || exit 1; done
```

Run the backend integration/unit test suite (requires `backend/.env` configured with database access):

```sh
RUN_PROFILE_TESTS=1 RUN_REPORT_TESTS=1 RUN_SOLD_SUPPORT_TESTS=1 node --env-file=backend/.env --test backend/tests/*.test.js
```

## Deployment (Vercel)

`vercel.json` is configured for Vercel static + serverless deployment:

- `outputDirectory` is set to `frontend` so HTML pages, stylesheets, ES modules, and brand assets are served directly at the edge without passing through the Express serverless function.
- `rewrites` route clean HTML paths and `/` to `/html/*.html`, and forward `/api/(.*)` to the serverless entry point (`api/index.js`).
- Static `/css/*`, `/js/*`, `/assets/*`, and `/favicon.ico` assets carry immutable/long-lived 1-year `Cache-Control` and CDN cache headers, while HTML documents use `Cache-Control: no-cache` alongside CSP, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy: no-referrer`.

## Security & Performance Highlights

- **Security**:
  - Session JWTs are stored exclusively in `HttpOnly` cookies, validated against server `authVersion` and `Origin` checks on state-changing requests.
  - Private seller fields (`email`, account moderation `status`, internal image `publicId`s) are excluded from public/buyer listing responses.
  - Uploaded images are decoded, re-encoded to WebP via Sharp (stripping EXIF metadata), and validated for size/count before upload.
  - Admin user deletion removes associated listings, favorites referencing the user or deleted listings, user-targeted reports, and verification ID assets.
- **Performance**:
  - Consolidated homepage bootstrap (`/api/listings/home`) reduces initial page-load round trips.
  - `requireAuth` short-term in-memory user cache, admin dashboard/campus caches, and skip-DB fast path for already-cached public metadata cut database latency.
  - `limit + 1` pagination avoids redundant `countDocuments()` queries on paginated listing feeds.
  - Responsive Cloudinary transforms (`srcset`/`sizes`), explicit image dimensions (`width`/`height`), `loading="lazy"` on secondary/below-the-fold images, and client-side `freshMs` response caching minimize payload size and duplicate requests.
  - Exactly one `GooeyLoader` per page keeps initial and section loading feedback lightweight without duplicate SVG filter passes or artificial timers.

## Future Improvements

- Replace per-instance in-memory API caches (`backend/src/utils/cache.js`) with a shared store (such as Redis or Vercel KV) if horizontal serverless scaling requires cross-instance cache consistency.
- Add automated headless browser (Playwright) UI tests covering interactive multi-page flows, loader visibility transitions, and mobile viewport regression checks.
