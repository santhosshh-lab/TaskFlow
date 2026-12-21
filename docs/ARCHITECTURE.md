# TaskFlow Architecture

## High-Level Overview

TaskFlow is deployed as a **single Vercel project** combining a static React/Vite SPA with an Express.js TypeScript REST API running as a Vercel Node.js Function, backed by MongoDB Atlas.

```text
Browser (React + TypeScript + Vite SPA)
        │
        ├── Static Routes (/dashboard, /tasks, /approvals, ...)
        │       └── Vercel CDN → dist/index.html (SPA fallback)
        │
        └── API Requests (/api/v1/*)
                └── Vercel Rewrite → api/index.js (Express Serverless Function)
                                          │
                                          ├── Auth / RBAC Middleware (JWT + HttpOnly Cookie)
                                          ├── Zod Request Validation
                                          ├── Approval Engine (Atomic Conditional Updates)
                                          ├── Mongoose ODM (Global Connection Cache)
                                          └── MongoDB Atlas
```

## Key Architectural Decisions

1. **Single Vercel Project (Monorepo-Lite)**:
   - Frontend source lives in `src/`, backend source lives in `server/src/`, and the serverless handler lives in `api/`.
   - `npm run build` builds the Vite frontend into `dist/` and bundles the Express app via `esbuild` into `api/index.js` (ESM, npm packages external) and `dist-server/dev.js`.
   - `vercel.json` routes `/api/(.*)` strictly to `/api/index.js` so API requests **never** accidentally return `index.html`. All non-API paths fall back to `/index.html` so deep-linked React Router routes survive browser refresh.

2. **Serverless-Safe MongoDB Connection Caching (`server/src/config/db.ts`)**:
   - Stores `{ conn, promise }` on `globalThis.__taskflowMongooseCache`.
   - Warm serverless invocations reuse the existing pooled connection instead of opening a new socket per request.
   - `bufferCommands: false` ensures fast failures if credentials are misconfigured.

3. **Zero Persistent Daemon Dependencies**:
   - No Redis, BullMQ, Kafka, or persistent WebSockets (which are poorly suited to serverless Vercel functions).
   - Notifications use periodic polling (30s interval in `AppLayout.tsx`) plus explicit manual refresh.
   - Deadline-approaching and overdue alerts are evaluated lazily on notification fetch with a daily `dedupeKey` unique partial index to prevent duplicate alerts.

4. **Layered Backend Pattern**:
   - `routes/` → HTTP verb mapping, rate limits, auth/RBAC, Zod validation
   - `controllers/` → Request/response orchestration, HTTP status codes
   - `services/` → Core business logic (`approval.service.ts`, `audit.service.ts`, `notification.service.ts`)
   - `models/` → Mongoose schemas, validation, compound/unique indexes
   - `middleware/` → `authenticate`, `authorize`, `validate`, `errorHandler`

5. **Security & Session Model**:
   - Passwords hashed with `bcrypt` (10 rounds); `passwordHash` excluded by default (`select: false`).
   - Short-lived JWT Access Token (`15m`) kept **only in React memory** (never `localStorage`), attached via `Authorization: Bearer <token>`.
   - Long-lived Refresh Token (`7d`) stored in an `HttpOnly`, `SameSite=Lax`, `Secure` (prod) cookie scoped to `/api/v1/auth`, hashed with SHA-256 in the `RefreshToken` collection, and rotated on every refresh.
   - Single-flight Axios response interceptor retries failed `401` calls after silently refreshing the access token.
   - RBAC (`ADMIN`, `REVIEWER`, `EMPLOYEE`) is enforced strictly on the Express backend.
   - Public registration is disabled by default and hardcoded to `EMPLOYEE` when enabled — anonymous visitors can never register as `ADMIN`.

6. **Snapshot-Protected Approval Engine (`server/src/services/approval.service.ts`)**:
   - When a task is submitted, the active workflow's stages and resolved approver metadata are copied into `task.workflowSnapshot`.
   - Subsequent edits to the workflow definition increment `workflow.version` without silently corrupting in-flight submissions.
   - Stage transitions execute inside `withOptionalTransaction()` (uses full MongoDB ACID transactions on Atlas replica sets, with graceful fallback on standalone local MongoDB) and always enforce atomic conditional `findOneAndUpdate` filters on both `Approval` and `Task`.
