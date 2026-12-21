# TaskFlow — Enterprise Workflow & Approval Management Platform

TaskFlow is a full-stack workflow and approval management SaaS application built with React, TypeScript, Vite, Tailwind CSS, Express.js, Mongoose, and MongoDB Atlas. It supports configurable multi-stage sequential approvals, role-based access control, atomic concurrency protection, notifications, audit trails, and single-project Vercel deployment.

## Features

### P0 Core (Complete)
- **Authentication & Sessions**: JWT short-lived access tokens (in-memory) + rotating `HttpOnly` refresh token cookies stored hashed in MongoDB + `bcrypt` password hashing.
- **Role-Based Access Control (RBAC)**: Backend-enforced `ADMIN`, `REVIEWER`, and `EMPLOYEE` permissions.
- **User Management (Admin)**: Create, edit, search, filter by role, assign roles, activate/deactivate accounts (auto-revoking sessions).
- **Dynamic Workflow Builder**: Create/edit/deactivate workflows with any number of sequential stages, assigned approvers, per-stage SLA hours, and self-approval policy.
- **Workflow Snapshots**: Captures a snapshot of stages at submission time so editing a workflow never silently breaks active submissions.
- **Task Management**: Full CRUD, Table & Kanban board views, priorities (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`), statuses (`DRAFT`, `PENDING_APPROVAL`, `IN_REVIEW`, `CHANGES_REQUESTED`, `APPROVED`, `REJECTED`, `COMPLETED`), tags, deadlines.
- **Atomic Approval Engine**: Submit, approve, reject (reason required), request changes, resubmit, sequential stage progression, concurrent double-approval prevention via conditional `findOneAndUpdate` + unique compound index + optional MongoDB transactions.
- **Comments & Discussion**: Task-level discussion with create, edit own, and delete own comment permissions.
- **In-App Notifications**: Bell popover + full notification center with 30s polling, manual refresh, mark read/all read, and deduped deadline-approaching/overdue alerts.
- **Immutable Audit Logs**: Admin-only searchable audit trail of user, workflow, task, approval, and settings events.
- **Role-Specific Dashboards**: MongoDB-aggregated KPIs and Recharts visualizations for Admin, Reviewer, and Employee.

### P1 Implemented
- Server-side search, multi-facet filtering (status, priority, workflow, overdue), semantic priority sorting, and pagination.
- Fully responsive layout with collapsible mobile navigation drawer.
- Comprehensive technical & interview documentation (`docs/`).
- Automated API smoke test suite (`npm run test:api`).

### P2 / Optional Integrations (Not Enabled)
- **Cloudinary File Attachments**: Intentionally omitted until credentials are configured (no fake upload UI). Add `CLOUDINARY_*` env vars and a multipart upload route if needed.

## Tech Stack
- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS 3, React Router 7, Axios, TanStack Query 5, React Hook Form, Zod, Recharts, Lucide React, date-fns, Sonner
- **Backend**: Node.js 22, Express 4, TypeScript, Mongoose 8, MongoDB Atlas, JSON Web Tokens, bcrypt, Zod, Helmet, CORS, express-rate-limit
- **Deployment**: Single Vercel project (static Vite frontend + Express Node.js Function)

## Project Structure

```text
TaskFlow/
├── api/
│   └── index.js                 # Built by scripts/build-api.mjs during build (gitignored)
├── docs/
│   ├── ARCHITECTURE.md
│   ├── DATABASE_DESIGN.md
│   ├── API_GUIDE.md
│   └── INTERVIEW_GUIDE.md
├── public/
│   └── favicon.svg
├── scripts/
│   └── build-api.mjs            # esbuild bundler for serverless API & local start
├── server/src/
│   ├── config/                  # env validation & cached MongoDB connection
│   ├── controllers/             # Express route handlers
│   ├── middleware/              # auth, RBAC, Zod validate, errorHandler
│   ├── models/                  # 9 Mongoose models
│   ├── routes/                  # /api/v1 router
│   ├── services/                # approval engine, audit, notifications
│   ├── tests/smoke.ts           # Automated API verification script
│   ├── types/
│   ├── utils/                   # errors, jwt, optional transaction helper
│   ├── app.ts                   # Exported Express app (no app.listen)
│   ├── dev.ts                   # Local server entry point
│   └── seed.ts                  # Idempotent demo data seed script
├── src/
│   ├── components/              # Logo, Badge, Modal, EmptyState, Pagination
│   ├── context/AuthContext.tsx
│   ├── layouts/AppLayout.tsx
│   ├── pages/                   # All application pages
│   ├── services/api.ts          # Axios instance + single-flight token refresh
│   ├── types/
│   ├── utils/format.ts
│   ├── App.tsx
│   └── main.tsx
├── vercel.json
├── vite.config.ts
└── package.json
```

## Quick Start (Local Development)

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy `.env.example` to `.env` and fill in your values:
```bash
cp .env.example .env
```
Generate strong JWT secrets:
```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Required variables:
- `MONGODB_URI` — MongoDB Atlas connection string
- `JWT_ACCESS_SECRET` — random string (32+ chars)
- `JWT_REFRESH_SECRET` — distinct random string (32+ chars)
- `ACCESS_TOKEN_EXPIRES_IN=15m`
- `REFRESH_TOKEN_EXPIRES_IN=7d`
- `CLIENT_URL=http://localhost:5173`
- `NODE_ENV=development`

### 3. Seed demo data (idempotent)
```bash
npm run seed
```
This safely creates demo accounts, 2 workflows, 8 realistic tasks, approval records, comments, notifications, and audit logs without overwriting existing users.

### 4. Run frontend & backend together
```bash
npm run dev
```
- Frontend: http://localhost:5173
- Backend API: http://localhost:5000/api/v1/health

### 5. Run checks & automated smoke tests
```bash
npm run typecheck
npm run build
npm run test:api   # Requires running server + seeded database
```

## Demo Credentials (Disposable Interview Accounts)

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@taskflow.demo` | `TaskFlow@2026!` (or `SEED_DEMO_PASSWORD`) |
| Reviewer (Manager) | `reviewer@taskflow.demo` | `TaskFlow@2026!` (or `SEED_DEMO_PASSWORD`) |
| Reviewer (Director) | `director@taskflow.demo` | `TaskFlow@2026!` (or `SEED_DEMO_PASSWORD`) |
| Employee | `employee@taskflow.demo` | `TaskFlow@2026!` (or `SEED_DEMO_PASSWORD`) |

> Passwords are never hardcoded in frontend source code and are stored hashed with `bcrypt` in MongoDB.

## Vercel Deployment

1. Push this repository to GitHub (confirm `.env` is ignored).
2. Import the repository into **Vercel** (single project — leave root directory as `./`).
3. Build settings (pre-configured in `vercel.json`):
   - **Build Command**: `npm run build:client && npm run build:api`
   - **Output Directory**: `dist`
4. Add **Environment Variables** in Vercel Project Settings → Environment Variables:
   - `MONGODB_URI`
   - `JWT_ACCESS_SECRET`
   - `JWT_REFRESH_SECRET`
   - `ACCESS_TOKEN_EXPIRES_IN` = `15m`
   - `REFRESH_TOKEN_EXPIRES_IN` = `7d`
   - `CLIENT_URL` = your Vercel URL (e.g., `https://taskflow-demo.vercel.app`)
   - `NODE_ENV` = `production`
5. In **MongoDB Atlas → Network Access**, allow Vercel serverless egress (`0.0.0.0/0` for demo clusters).
6. Deploy and verify:
   - `GET https://<your-url>/api/v1/health` returns `"database": "connected"`
   - Login works for Admin, Reviewer, and Employee
   - Refreshing nested routes (`/tasks`, `/workflows`, `/approvals`) returns the React app cleanly

## Live Demo URL
- _Pending deployment — update after pushing to GitHub & importing to Vercel._

## Documentation
- [Architecture](docs/ARCHITECTURE.md)
- [Database Design](docs/DATABASE_DESIGN.md)
- [API Guide](docs/API_GUIDE.md)
- [Interview Guide](docs/INTERVIEW_GUIDE.md)

## Known Limitations
- Notifications use 30s polling rather than WebSockets (intentional for Vercel serverless compatibility).
- Deadline alerts are generated lazily on notification checks (deduped daily) rather than via background cron workers.
- File attachments (Cloudinary) are documented as optional P2 and not wired up without credentials.
