import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate, authorize } from '../middleware/auth';
import { validate } from '../middleware/validate';
import * as authCtrl from '../controllers/auth.controller';
import * as usersCtrl from '../controllers/users.controller';
import * as workflowsCtrl from '../controllers/workflows.controller';
import * as tasksCtrl from '../controllers/tasks.controller';
import * as approvalsCtrl from '../controllers/approvals.controller';
import * as commentsCtrl from '../controllers/comments.controller';
import * as notificationsCtrl from '../controllers/notifications.controller';
import * as dashboardCtrl from '../controllers/dashboard.controller';
import * as auditCtrl from '../controllers/audit.controller';
import * as settingsCtrl from '../controllers/settings.controller';
import {
  approveActionSchema,
  commentSchema,
  createTaskSchema,
  createUserSchema,
  createWorkflowSchema,
  loginSchema,
  registerSchema,
  rejectActionSchema,
  requestChangesSchema,
  resubmitSchema,
  taskQuerySchema,
  updateSettingsSchema,
  updateTaskSchema,
  updateUserSchema,
  updateUserStatusSchema,
  updateWorkflowSchema,
} from '../validators';
import { getDbStateLabel } from '../config/db';
import { env } from '../config/env';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'production' ? 40 : 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many auth attempts. Please wait a moment.' },
  },
});

// Health
router.get('/health', (_req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      service: 'taskflow-api',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
      database: getDbStateLabel(),
    },
  });
});

// Auth
router.post('/auth/login', authLimiter, validate({ body: loginSchema }), authCtrl.login);
router.post('/auth/register', authLimiter, validate({ body: registerSchema }), authCtrl.register);
router.post('/auth/refresh', authCtrl.refresh);
router.post('/auth/logout', authCtrl.logout);
router.get('/auth/me', authenticate, authCtrl.me);

// All routes below require valid JWT access token
router.use(authenticate);

// Dashboard
router.get('/dashboard/stats', dashboardCtrl.getDashboardStats);

// Users
router.get('/users', usersCtrl.listUsers);
router.post('/users', authorize('ADMIN'), validate({ body: createUserSchema }), usersCtrl.createUser);
router.get('/users/:id', authorize('ADMIN'), usersCtrl.getUserById);
router.patch('/users/:id', authorize('ADMIN'), validate({ body: updateUserSchema }), usersCtrl.updateUser);
router.patch(
  '/users/:id/status',
  authorize('ADMIN'),
  validate({ body: updateUserStatusSchema }),
  usersCtrl.updateUserStatus
);

// Workflows
router.get('/workflows', workflowsCtrl.listWorkflows);
router.post(
  '/workflows',
  authorize('ADMIN'),
  validate({ body: createWorkflowSchema }),
  workflowsCtrl.createWorkflow
);
router.get('/workflows/:id', workflowsCtrl.getWorkflowById);
router.patch(
  '/workflows/:id',
  authorize('ADMIN'),
  validate({ body: updateWorkflowSchema }),
  workflowsCtrl.updateWorkflow
);
router.delete('/workflows/:id', authorize('ADMIN'), workflowsCtrl.deleteWorkflow);

// Tasks
router.get('/tasks', validate({ query: taskQuerySchema }), tasksCtrl.listTasks);
router.post('/tasks', validate({ body: createTaskSchema }), tasksCtrl.createTask);
router.get('/tasks/:id', tasksCtrl.getTaskById);
router.patch('/tasks/:id', validate({ body: updateTaskSchema }), tasksCtrl.updateTask);
router.post('/tasks/:id/submit', tasksCtrl.submitTask);
router.delete('/tasks/:id', tasksCtrl.deleteTask);

// Comments
router.get('/tasks/:id/comments', commentsCtrl.listComments);
router.post('/tasks/:id/comments', validate({ body: commentSchema }), commentsCtrl.addComment);
router.patch(
  '/tasks/:id/comments/:commentId',
  validate({ body: commentSchema }),
  commentsCtrl.updateComment
);
router.delete('/tasks/:id/comments/:commentId', commentsCtrl.deleteComment);

// Approvals
router.get('/approvals/inbox', approvalsCtrl.getApprovalInbox);
router.post(
  '/approvals/:id/approve',
  validate({ body: approveActionSchema }),
  approvalsCtrl.approve
);
router.post(
  '/approvals/:id/reject',
  validate({ body: rejectActionSchema }),
  approvalsCtrl.reject
);
router.post(
  '/approvals/:id/request-changes',
  validate({ body: requestChangesSchema }),
  approvalsCtrl.requestChanges
);
router.post(
  '/approvals/:id/resubmit',
  validate({ body: resubmitSchema }),
  approvalsCtrl.resubmit
);

// Notifications
router.get('/notifications', notificationsCtrl.listNotifications);
router.patch('/notifications/read-all', notificationsCtrl.markAllAsRead);
router.patch('/notifications/:id/read', notificationsCtrl.markAsRead);

// Audit logs (Admin only)
router.get('/audit-logs', authorize('ADMIN'), auditCtrl.listAuditLogs);

// Settings
router.get('/settings', settingsCtrl.getSettings);
router.patch(
  '/settings',
  authorize('ADMIN'),
  validate({ body: updateSettingsSchema }),
  settingsCtrl.updateSettings
);

export default router;
