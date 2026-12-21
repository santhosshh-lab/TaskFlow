# TaskFlow — Technical Interview Guide

Use this guide to explain architectural decisions, trade-offs, security, and concurrency guarantees clearly in your technical interview.

---

## 1. Why React?
- **Component model**: Reusable enterprise primitives (`StatusBadge`, `PriorityBadge`, `Modal`, `Pagination`, `AppLayout`) keep pages clean and consistent.
- **Ecosystem**: Paired with **TanStack Query** for server-state caching, automatic invalidation after mutations (e.g., approving a stage refreshes dashboard counts, inbox, and task details), and **React Hook Form + Zod** for ergonomic, schema-validated forms.
- **SPA responsiveness**: Switching between Table view, Kanban board, Approval Inbox, and Task Details feels instantaneous.

## 2. Why TypeScript (Frontend & Backend)?
- Eliminates entire classes of runtime bugs (`undefined` property access, mismatched enum values like `TaskStatus` or `Role`, invalid API payloads).
- Explicit interfaces across models, controllers, and React components make refactoring safe.
- Combined with **Zod**, we get *both* compile-time TypeScript types and runtime validation at API boundaries.

## 3. How Express Handles Requests
Every request flows through a deterministic middleware pipeline (`server/src/app.ts`):
1. Security & utility middleware (`helmet`, `cors`, `express.json`, `cookie-parser`).
2. `connectDB()` ensures a cached Mongoose connection is ready before hitting routes.
3. `authenticate` verifies the short-lived Bearer JWT and checks that the user account is still `isActive` in MongoDB.
4. `authorize(...roles)` enforces RBAC before controller execution.
5. `validate({ body, query, params })` parses and sanitizes input via Zod.
6. Controller invokes service functions, wrapped in `asyncHandler` so rejected promises route cleanly to `errorHandler`.
7. Centralized `errorHandler` maps `AppError`, `ZodError`, Mongoose `CastError`, `ValidationError`, and duplicate-key (`11000`) errors to structured JSON envelopes.

## 4. How JWT Authentication Works (Access + Refresh Token Rotation)
- On login, the server verifies the password with `bcrypt.compare` and issues:
  - **Access Token (15m)**: Returned in JSON and kept **only in JavaScript memory** (never `localStorage`, reducing XSS token theft risk).
  - **Refresh Token (7d)**: Stored in an `HttpOnly`, `SameSite=Lax`, `Secure` (production) cookie scoped to `/api/v1/auth`. Its SHA-256 hash is saved in MongoDB's `RefreshToken` collection with a TTL index.
- On page reload, `AuthContext` calls `POST /api/v1/auth/refresh` silently using the cookie to restore the session.
- **Refresh Token Rotation**: Every `/auth/refresh` call revokes the old refresh token record and issues a new one. If a user is deactivated by an admin, all their active refresh tokens are immediately revoked.
- **Single-Flight Axios Interceptor**: If multiple API calls hit `401` simultaneously when an access token expires, the interceptor shares a single in-flight refresh promise and replays all queued requests cleanly.

## 5. How RBAC Works
- Three roles: `ADMIN`, `REVIEWER`, `EMPLOYEE`.
- Frontend navigation hides unauthorized tabs for UX, **never** for security.
- Real authorization lives on the backend:
  - Route-level middleware: `authorize('ADMIN')` protects user creation, role updates, workflow mutations, settings updates, and audit logs.
  - Record-level checks: Employees can only view/edit their own tasks and drafts; reviewers only see assigned tasks/approvals; only the assigned reviewer (or admin) can approve/reject a stage; self-approval is blocked unless explicitly enabled on the workflow.

## 6. How MongoDB Schemas Are Structured
- Nine collections with normalized ObjectId references where data changes frequently (`User`, `Task`, `Approval`, `Comment`, `Notification`, `AuditLog`, `RefreshToken`, `Workflow`, `AppSettings`).
- **Strategic Embedding (Workflow Snapshot)**: When a task is submitted, the workflow's stages are *embedded* into `task.workflowSnapshot`. Why? If an admin later edits Stage 2 or removes Stage 3, active in-flight submissions remain consistent and auditable.
- **Indexes**: Compound indexes match hot queries (`{ reviewerId: 1, status: 1, dueAt: 1 }` for inbox, `{ status: 1, deadline: 1 }` for overdue alerts, TTL index on `RefreshToken.expiresAt`).

## 7. How Approval Transitions Work
1. Employee creates a `DRAFT` task linked to a workflow.
2. Submitting (`POST /tasks/:id/submit`) captures `workflowSnapshot`, increments `submissionRound`, transitions task to `PENDING_APPROVAL`, sets `currentStageOrder = 1`, and creates the Stage 1 `Approval` record with SLA `dueAt`.
3. Assigned reviewer acts:
   - **Approve**: Marks current `Approval` `APPROVED`. If Stage `N + 1` exists in the snapshot, moves task to `IN_REVIEW`, updates `currentStageOrder` & `currentReviewerId`, creates next `Approval`, notifies next reviewer. If it was the final stage, marks task `APPROVED` and sets `completedAt`.
   - **Request Changes**: Sets task to `CHANGES_REQUESTED`, clears `currentReviewerId`, preserves feedback note. Requester edits and resubmits, starting a new `submissionRound`.
   - **Reject**: Requires a reason (min 5 chars), transitions task to `REJECTED`.
4. Every transition creates an append-only `AuditLog` entry and targeted `Notification` documents.

## 8. How Duplicate Approvals & Race Conditions Are Prevented
This is a classic senior-level interview question. TaskFlow uses **three layers of defense**:
1. **Atomic Conditional Update on `Approval`**:
   ```ts
   Approval.findOneAndUpdate(
     { _id: existing._id, status: 'PENDING' },
     { $set: { status: 'APPROVED', decidedAt: now, decidedBy: actor.id } },
     { new: true }
   );
   ```
   If two reviewers or double-clicks hit `/approve` at the exact same millisecond, MongoDB serializes document writes — only the **first** matches `status: 'PENDING'`, while the second gets `null` and returns `409 Conflict`.
2. **Atomic Conditional Update on `Task`**: Checks `status`, `currentStageOrder`, and `submissionRound` atomically before advancing.
3. **Unique Compound Index**: `{ taskId: 1, submissionRound: 1, stageOrder: 1 }` on `Approval` physically prevents duplicate stage records at the database engine level.
4. **MongoDB Transactions**: `withOptionalTransaction()` wraps multi-document writes in an ACID session on MongoDB Atlas replica sets (so an error creating Stage 2 rolls back Stage 1's approval automatically).

## 9. How Frontend and Backend Communicate
- All calls go through `src/services/api.ts` (Axios configured with `baseURL: '/api/v1'` and `withCredentials: true`).
- Locally, Vite proxies `/api` from port `5173` → Express on port `5000` (same-origin cookie behavior).
- In production, both the static SPA and Express serverless API live under the **same Vercel domain**, avoiding cross-site cookie headaches.
- Server state is cached and synchronized via **TanStack Query** (`queryClient.invalidateQueries`).

## 10. How Vercel Deployment Works
- `npm run build` runs:
  1. `vite build` → outputs optimized frontend bundle to `dist/`.
  2. `node scripts/build-api.mjs` → bundles `server/src/app.ts` via `esbuild` into `api/index.js` (zero `app.listen()` call!).
- `vercel.json` defines two rewrites:
  - `/api/(.*)` → `/api/index.js` (Express serverless function)
  - `/((?!api/|assets/|favicon.svg).*)` → `/index.html` (SPA client-side routing fallback)
- Because `api/index.js` uses `globalThis.__taskflowMongooseCache`, warm Lambda/Node invocations reuse MongoDB connections efficiently.
