# Educomm Server

REST API for **Educomm**, a course and tuition enrollment platform with `student`, `instructor`, and `admin` roles. Built with Express 5, the raw MongoDB Node.js driver, and Zod, and structured for deployment on Vercel.

## Features

- **Cookie-based authentication** — register, login, refresh-token rotation, logout, and Google login bridge via Firebase. Tokens are issued only as `HttpOnly` cookies, never in JSON bodies.
- **Course catalog** — search, filters, sorting, pagination, public detail by slug or id, and instructor CRUD with slug generation.
- **Enrollments** — atomic seat reservation (`findOneAndUpdate` with `availableSeats > 0`) and a compound unique index on `(courseId, studentId)` to prevent duplicates and overselling.
- **Payments** — Stripe PaymentIntents when `STRIPE_SECRET_KEY` is set, otherwise a clearly labelled mock mode; payment history and instructor revenue summaries.
- **Admin module** — user role/status moderation, course approval/rejection, and platform reports (users, courses, enrollments, revenue by month).
- **Validation and errors** — Zod schemas for every body, param, and query; consistent `400 / 401 / 403 / 404 / 409 / 500` responses.
- **Security chain** on private routes — `verifyJWT` -> `isBlocked` check -> `verifyRole` -> ownership check, plus `Cache-Control: no-store` on all private routers.

## Tech Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 24.x, ES modules (`"type": "module"`) |
| Framework | Express 5 |
| Database | MongoDB Node.js driver (raw driver, no Mongoose) |
| Validation | Zod 4 |
| Auth | `jsonwebtoken` in `HttpOnly` cookies, `bcryptjs`, `firebase-admin` |
| Payments | Stripe SDK (optional, mock fallback) |
| Middleware | `cors`, `cookie-parser`, `dotenv` |

## Project Structure

```text
src/
  app.js                      # Express app: middlewares, static files, routes
  index.js                    # Entry point (local listener; default export for Vercel)
  config/
    db.js                     # MongoDB connection, indexes
    firebase.js               # Firebase Admin lazy initialization
    stripe.js                 # Stripe client (mock mode when unset)
  middlewares/
    auth.middleware.js        # verifyJWT, isBlocked, verifyRole
    db.middleware.js          # ensureDB (lazy connect for serverless)
    error.middleware.js       # AppError, 404, error handler, no-store
    validate.middleware.js    # Zod request validation -> req.validated
  modules/
    auth/                     # register, login, firebase-google, refresh, logout, me
    users/                    # profile, stats, public instructors
    courses/                  # catalog + instructor CRUD
    enrollments/              # enroll, my-courses, progress
    payments/                 # intent, confirm, history, revenue
    admin/                    # user/course moderation, reports
  schemas/                    # Zod schemas per module
  utils/                      # jwt/cookies, slug, asyncHandler, user helpers
public/
  favicon.ico
```

## Getting Started

**Prerequisites:** Node.js 24.x, npm, and a MongoDB database (MongoDB Atlas or local).

```bash
git clone https://github.com/Ahmad-Hisham007/educomm-server.git
cd educomm-server
npm install
cp .env.example .env
# fill in .env (see the table below)
npm run dev
```

The API runs at `http://localhost:5000` by default. Check it with:

```bash
curl http://localhost:5000/api/health
```

### Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PORT` | No | Local port (default `5000`) |
| `NODE_ENV` | No | `production` enables `Secure` cookies and hides internal error details |
| `CLIENT_URL` | Yes | Exact frontend origin allowed by CORS (no trailing slash) |
| `DEMO_LOGIN_ENABLED` | No | `true` enables `POST /api/auth/demo-login` in production (defaults on outside production) |
| `MONGODB_URI` | Yes | MongoDB connection string |
| `DB_NAME` | No | Database name (default `educomm`) |
| `JWT_ACCESS_SECRET` | Yes | Signing secret for access tokens |
| `JWT_REFRESH_SECRET` | Yes | Signing secret for refresh tokens |
| `JWT_ACCESS_EXPIRES` | No | Access token lifetime (default `15m`) |
| `JWT_REFRESH_EXPIRES` | No | Refresh token lifetime (default `7d`) |
| `FIREBASE_PROJECT_ID` | For Google login | Firebase service account project id |
| `FIREBASE_CLIENT_EMAIL` | For Google login | Firebase service account client email |
| `FIREBASE_PRIVATE_KEY` | For Google login | Firebase private key; literal `\n` escapes are handled |
| `STRIPE_SECRET_KEY` | No | Enables real Stripe; empty = labelled mock mode |

## API Overview

All routes are prefixed with `/api`. Responses are JSON. Auth uses cookies — use `credentials: "include"` from the browser.

### Auth

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/auth/register` | Public | Create an account and set auth cookies |
| `POST` | `/api/auth/login` | Public | Email/password login |
| `POST` | `/api/auth/demo-login` | Public | One-click demo login: body `{ role: "admin" \| "instructor" }` |
| `POST` | `/api/auth/firebase-google` | Public | Verify Firebase `idToken` and bridge to cookie session |
| `POST` | `/api/auth/refresh` | Refresh cookie | Rotate refresh token and issue new cookies |
| `POST` | `/api/auth/logout` | Public | Revoke refresh token and clear cookies |
| `GET` | `/api/auth/me` | Authenticated | Current user |

### Users & Instructors

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/users/profile` | Authenticated | Get own profile |
| `PUT` | `/api/users/profile` | Authenticated | Update own profile |
| `GET` | `/api/users/stats` | Authenticated | Role-specific stats |
| `GET` | `/api/instructors` | Public | List instructors |
| `GET` | `/api/instructors/:username` | Public | Instructor profile with published courses |

### Courses

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/courses` | Public | Published courses with search, filter, sort, pagination |
| `GET` | `/api/courses/instructor/my-courses` | Instructor | Own courses in every status |
| `GET` | `/api/courses/:slugOrId` | Public | Course detail |
| `POST` | `/api/courses` | Instructor | Create a course (starts as `pending`) |
| `PUT` | `/api/courses/:id` | Instructor (owner) / Admin | Update a course |
| `DELETE` | `/api/courses/:id` | Instructor (owner) / Admin | Hard delete if no enrollments, otherwise soft delete |

### Enrollments

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/enrollments` | Student | Enroll in a course (atomic seat decrement) |
| `GET` | `/api/enrollments/my-courses` | Student | Enrolled courses with progress |
| `PATCH` | `/api/enrollments/:id/progress` | Student | Update progress |

### Payments

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/payments/create-intent` | Student | Create Stripe PaymentIntent or mock intent |
| `POST` | `/api/payments/confirm` | Student | Confirm payment and mark enrollment paid |
| `GET` | `/api/payments/history` | Student | Own payment history |
| `GET` | `/api/payments/revenue` | Instructor | Revenue summary and recent transactions |

### Admin

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `GET` | `/api/admin/users` | Admin | List users with filters |
| `PATCH` | `/api/admin/users/:id/role` | Admin | Change a user's role |
| `PATCH` | `/api/admin/users/:id/status` | Admin | Block or unblock a user |
| `GET` | `/api/admin/courses` | Admin | List courses in every status |
| `PATCH` | `/api/admin/courses/:id/status` | Admin | Publish or reject a course |
| `GET` | `/api/admin/payments` | Admin | Paginated payments with course/student/instructor info, optional status filter |
| `GET` | `/api/admin/reports` | Admin | Platform totals, group counts, 6-month revenue |

## Auth & Security Notes

- `access_token` (short-lived) and `refresh_token` (long-lived) are set as `HttpOnly`, `Secure` (in production), `SameSite=Lax` cookies with `path=/`.
- Refresh tokens are stored as SHA-256 hashes in `refreshTokens`; rotation revokes the previous token.
- CORS is restricted to the exact `CLIENT_URL` origin with `credentials: true`.
- `app.set("trust proxy", 1)` is enabled for Vercel's HTTPS proxy.
- Blocked users are rejected with `403` on every authenticated request.
- All auth, user, course, enrollment, payment, and admin routes return `Cache-Control: no-store`.

## Deployment (Vercel)

The repository is set up for Vercel's zero-config Express runtime:

- `src/app.js` and `src/index.js` export the Express app as `default`.
- `src/index.js` only starts `app.listen()` when `process.env.VERCEL` is unset.
- `ensureDB` connects to MongoDB lazily on the first request of a cold instance; warm requests reuse the cached connection.
- `public/favicon.ico` is served statically (locally via Express, on Vercel via the CDN).

Steps:

1. Import this repository in Vercel (framework **Express** is auto-detected; no build command needed).
2. Add the environment variables from `.env.example` in **Project Settings -> Environment Variables** (`NODE_ENV` is set to `production` automatically).
3. In MongoDB Atlas -> **Network Access**, allow Vercel's serverless IPs (`0.0.0.0/0`) so the functions can connect.
4. Deploy and verify `GET /api/health`.

**Frontend integration:** point the frontend's same-origin rewrite (e.g. `/api/backend/:path*`) at the deployed API and set `CLIENT_URL` to the deployed frontend origin so cookies stay first-party and CORS passes.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the server with `node --watch` |
| `npm start` | Start the server with plain `node` |
