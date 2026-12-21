# TaskFlow Database Design (MongoDB / Mongoose)

TaskFlow uses 9 Mongoose collections with ObjectId references, schema validation, timestamps, and compound/unique indexes tailored to query patterns and concurrency safety.

## Entity Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ REFRESH_TOKEN : "has sessions"
    USER ||--o{ TASK : "creates / assigned"
    USER ||--o{ APPROVAL : "reviews / decides"
    USER ||--o{ COMMENT : "authors"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ AUDIT_LOG : "acts"
    WORKFLOW ||--o{ TASK : "governs"
    TASK ||--o{ APPROVAL : "tracks stages"
    TASK ||--o{ COMMENT : "contains discussion"
    WORKFLOW ||--o{ APPROVAL : "referenced by"
```

## Collections & Indexes

### 1. `users` (`User`)
- **Fields**: `name`, `email` (unique, lowercase), `passwordHash` (`select: false`), `role` (`ADMIN | REVIEWER | EMPLOYEE`), `department`, `jobTitle`, `isActive`, `lastLoginAt`, timestamps.
- **Indexes**:
  - `{ email: 1 }` unique
  - `{ role: 1, isActive: 1 }`
  - Text index on `{ name, email, department }`

### 2. `refreshtokens` (`RefreshToken`)
- **Fields**: `userId` (ref `User`), `tokenHash` (SHA-256, unique), `jti`, `expiresAt`, `revokedAt`, `replacedByTokenHash`, `userAgent`, `ipAddress`.
- **Indexes**:
  - `{ tokenHash: 1 }` unique
  - `{ expiresAt: 1 }` TTL index (`expireAfterSeconds: 0`) — MongoDB automatically purges expired sessions.

### 3. `workflows` (`Workflow`)
- **Fields**: `name`, `description`, `category`, `isActive`, `allowSelfApproval`, `version`, `createdBy`, `updatedBy`, `stages[]` (`order`, `name`, `description`, `approverId`, `slaHours`).
- **Validation**: Custom schema validator enforces at least 1 stage with sequential `order` values starting at `1`.
- **Indexes**: `{ isActive: 1, name: 1 }`

### 4. `tasks` (`Task`)
- **Fields**: `title`, `description`, `taskCode` (unique, e.g. `TF-101-A9F2`), `status` (`DRAFT | PENDING_APPROVAL | IN_REVIEW | CHANGES_REQUESTED | APPROVED | REJECTED | COMPLETED`), `priority` (`LOW | MEDIUM | HIGH | CRITICAL`), `deadline`, `createdBy`, `assignedTo`, `workflowId`, `workflowSnapshot` (embedded snapshot of stages at submission), `currentStageOrder`, `currentReviewerId`, `submissionRound`, `submittedAt`, `completedAt`, `rejectionReason`, `changesRequestedNote`, `tags[]`, `version`.
- **Indexes**:
  - `{ taskCode: 1 }` unique
  - `{ status: 1, deadline: 1 }` (overdue queries & dashboards)
  - `{ assignedTo: 1, status: 1 }` (employee views)
  - `{ currentReviewerId: 1, status: 1 }` (reviewer views)
  - `{ createdBy: 1, createdAt: -1 }`
  - `{ priority: 1, createdAt: -1 }`

### 5. `approvals` (`Approval`)
- **Fields**: `taskId`, `workflowId`, `stageOrder`, `stageName`, `submissionRound`, `reviewerId`, `status` (`PENDING | APPROVED | REJECTED | CHANGES_REQUESTED | CANCELLED`), `comment`, `dueAt`, `decidedAt`, `decidedBy`.
- **Indexes**:
  - `{ taskId: 1, submissionRound: 1, stageOrder: 1 }` **unique** — physically guarantees no duplicate approval records for a task/round/stage.
  - `{ reviewerId: 1, status: 1, dueAt: 1 }` (reviewer inbox SLA sorting)

### 6. `comments` (`Comment`)
- **Fields**: `taskId`, `authorId`, `content`, `editedAt`, timestamps.
- **Indexes**: `{ taskId: 1, createdAt: 1 }`

### 7. `notifications` (`Notification`)
- **Fields**: `userId`, `type`, `title`, `message`, `entityType`, `entityId`, `link`, `isRead`, `readAt`, `dedupeKey`.
- **Indexes**:
  - `{ userId: 1, isRead: 1, createdAt: -1 }`
  - `{ userId: 1, dedupeKey: 1 }` unique **partial filter** (`dedupeKey` is string) — prevents duplicate daily deadline alerts.

### 8. `auditlogs` (`AuditLog`)
- **Fields**: `actorId`, `actorName`, `actorEmail`, `actorRole`, `action`, `entityType`, `entityId`, `summary`, `metadata`, `createdAt`.
- **Note**: Append-only by design (no update/delete API routes exposed). Actor snapshots remain intact even if a user changes role/name later.
- **Indexes**: `{ createdAt: -1 }`, `{ entityType: 1, entityId: 1, createdAt: -1 }`

### 9. `appsettings` (`AppSettings`)
- **Fields**: `key` (`"global"`, unique), `organizationName`, `supportEmail`, `deadlineWarningHours`, `allowPublicRegistration`, `defaultSlaHours`.
