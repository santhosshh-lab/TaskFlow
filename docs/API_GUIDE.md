# TaskFlow REST API Guide (`/api/v1`)

All responses follow a consistent JSON envelope:

```json
// Success
{ "success": true, "data": { ... }, "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 } }

// Error
{ "success": false, "error": { "code": "ERROR_CODE", "message": "Human readable message", "details": { ... } } }
```

Protected endpoints require `Authorization: Bearer <accessToken>`.

## Health
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| GET | `/health` | Public | API status, runtime environment, and MongoDB state |

## Authentication
| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| POST | `/auth/login` | Public | Authenticate user, return access token + set HttpOnly refresh cookie |
| POST | `/auth/register` | Public (if enabled) | Register `EMPLOYEE` account only |
| POST | `/auth/refresh` | Refresh cookie | Rotate refresh token and issue new access token |
| POST | `/auth/logout` | Cookie | Revoke refresh token and clear cookie |
| GET | `/auth/me` | Bearer | Get current user profile |

## Users
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/users` | Any (scoped) | List users (full list for Admin; active picker summary for others) |
| POST | `/users` | `ADMIN` | Create user account with assigned role |
| GET | `/users/:id` | `ADMIN` | User details + task/review stats |
| PATCH | `/users/:id` | `ADMIN` | Update profile, role, or reset password |
| PATCH | `/users/:id/status` | `ADMIN` | Activate or deactivate user (revokes active sessions on deactivate) |

## Workflows
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/workflows` | Any | List workflows (active only for non-admins) |
| POST | `/workflows` | `ADMIN` | Create multi-stage workflow with sequential order validation |
| GET | `/workflows/:id` | Any | Get workflow details with populated stage approvers |
| PATCH | `/workflows/:id` | `ADMIN` | Edit workflow (increments `version` when stages change) |
| DELETE | `/workflows/:id` | `ADMIN` | Delete workflow (blocked with `409` if referenced by tasks) |

## Tasks
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/tasks` | Scoped | Paginated, searchable, filterable, sortable tasks |
| POST | `/tasks` | Any | Create task (optionally submit immediately) |
| GET | `/tasks/:id` | Authorized | Task details, approval history, comments, audit timeline |
| PATCH | `/tasks/:id` | Owner / `ADMIN` | Update task fields or mark `APPROVED` task as `COMPLETED` |
| POST | `/tasks/:id/submit` | Owner / `ADMIN` | Capture workflow snapshot and submit to Stage 1 |
| DELETE | `/tasks/:id` | Owner (Draft) / `ADMIN` | Delete task and associated approvals/comments |

## Approvals
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/approvals/inbox` | Any (`scope=all` Admin) | Filterable approval queue (`PENDING`, `APPROVED`, `CHANGES_REQUESTED`, `REJECTED`, `ALL`) |
| POST | `/approvals/:id/approve` | Assigned Reviewer / `ADMIN` | Atomically approve stage; advance to next stage or mark `APPROVED` |
| POST | `/approvals/:id/reject` | Assigned Reviewer / `ADMIN` | Reject request (requires `reason` min 5 chars) |
| POST | `/approvals/:id/request-changes` | Assigned Reviewer / `ADMIN` | Return task to requester (`CHANGES_REQUESTED`) |
| POST | `/approvals/:id/resubmit` | Owner / `ADMIN` | Start new `submissionRound` on Stage 1 |

## Comments
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/tasks/:id/comments` | Authorized | List task discussion comments |
| POST | `/tasks/:id/comments` | Authorized | Post comment and notify task stakeholders |
| PATCH | `/tasks/:id/comments/:commentId` | Author / `ADMIN` | Edit own comment |
| DELETE | `/tasks/:id/comments/:commentId` | Author / `ADMIN` | Delete own comment |

## Notifications, Dashboard, Audit Logs & Settings
| Method | Endpoint | Role | Description |
| --- | --- | --- | --- |
| GET | `/notifications` | Authenticated | Own notifications + unread count (lazily syncs deadline alerts) |
| PATCH | `/notifications/:id/read` | Owner | Mark notification read |
| PATCH | `/notifications/read-all` | Owner | Mark all own notifications read |
| GET | `/dashboard/stats` | Authenticated | Role-specific MongoDB-aggregated metrics & chart series |
| GET | `/audit-logs` | `ADMIN` | Paginated, searchable immutable audit log |
| GET | `/settings` | Authenticated | Read organization policy |
| PATCH | `/settings` | `ADMIN` | Update organization policy |
