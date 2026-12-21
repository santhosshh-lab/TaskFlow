export type Role = 'ADMIN' | 'REVIEWER' | 'EMPLOYEE';

export type TaskStatus =
  | 'DRAFT'
  | 'PENDING_APPROVAL'
  | 'IN_REVIEW'
  | 'CHANGES_REQUESTED'
  | 'APPROVED'
  | 'REJECTED'
  | 'COMPLETED';

export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ApprovalStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'CHANGES_REQUESTED'
  | 'CANCELLED';

export interface UserSummary {
  id: string;
  name: string;
  email?: string;
  role?: Role;
  department?: string;
  jobTitle?: string;
}

export interface User extends UserSummary {
  email: string;
  role: Role;
  department: string;
  jobTitle: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt?: string;
  stats?: {
    assignedCount: number;
    createdCount: number;
    pendingReviewCount: number;
  };
}

export interface WorkflowStage {
  order: number;
  name: string;
  description?: string;
  approverId: string;
  approver?: UserSummary | null;
  slaHours: number;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  category: string;
  isActive: boolean;
  allowSelfApproval: boolean;
  version: number;
  stages: WorkflowStage[];
  createdBy?: UserSummary | null;
  taskCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WorkflowSnapshotStage {
  order: number;
  name: string;
  description: string;
  approverId: string;
  approverName: string;
  approverEmail: string;
  slaHours: number;
}

export interface TaskWorkflowSnapshot {
  workflowId: string;
  workflowName: string;
  workflowVersion: number;
  allowSelfApproval: boolean;
  capturedAt: string;
  stages: WorkflowSnapshotStage[];
}

export interface Task {
  id: string;
  taskCode: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  deadline: string;
  createdBy: UserSummary | string;
  assignedTo: UserSummary | string;
  workflowId?: { id: string; name: string; category?: string; isActive?: boolean } | string | null;
  workflowSnapshot?: TaskWorkflowSnapshot | null;
  currentStageOrder: number;
  currentReviewerId?: UserSummary | string | null;
  submissionRound: number;
  submittedAt?: string | null;
  completedAt?: string | null;
  rejectionReason?: string | null;
  changesRequestedNote?: string | null;
  tags: string[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalRecord {
  id: string;
  taskId?: string;
  stageOrder: number;
  stageName: string;
  submissionRound: number;
  reviewerId?: string;
  reviewer?: UserSummary | null;
  decidedByUser?: UserSummary | null;
  status: ApprovalStatus;
  comment: string;
  dueAt: string;
  decidedAt?: string | null;
  createdAt: string;
  task?: {
    id: string;
    title: string;
    taskCode: string;
    status: TaskStatus;
    priority: TaskPriority;
    deadline: string;
    description?: string;
    currentStageOrder: number;
    totalStages: number;
    workflowName: string;
    createdBy?: UserSummary | null;
    assignedTo?: UserSummary | null;
  };
}

export interface CommentItem {
  id: string;
  taskId: string;
  content: string;
  editedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  author: UserSummary | null;
}

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  entityType?: string;
  entityId?: string | null;
  link?: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  actorId: string;
  actorName: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

export interface AppSettings {
  id?: string;
  organizationName: string;
  supportEmail: string;
  deadlineWarningHours: number;
  allowPublicRegistration: boolean;
  defaultSlaHours: number;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta & Record<string, unknown>;
  error?: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
}
