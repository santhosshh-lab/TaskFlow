import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import {
  AppSettings,
  Approval,
  AuditLog,
  Comment,
  Notification,
  Task,
  User,
  Workflow,
} from './models';
import { connectDB } from './config/db';

dotenv.config();

const DEMO_USERS = [
  {
    name: 'Elena Vance',
    email: 'admin@taskflow.demo',
    role: 'ADMIN' as const,
    department: 'Operations',
    jobTitle: 'VP of Operations',
  },
  {
    name: 'Marcus Chen',
    email: 'reviewer@taskflow.demo',
    role: 'REVIEWER' as const,
    department: 'Engineering',
    jobTitle: 'Engineering Manager',
  },
  {
    name: 'Priya Patel',
    email: 'director@taskflow.demo',
    role: 'REVIEWER' as const,
    department: 'Finance',
    jobTitle: 'Finance Director',
  },
  {
    name: 'Jordan Rivera',
    email: 'employee@taskflow.demo',
    role: 'EMPLOYEE' as const,
    department: 'Product',
    jobTitle: 'Product Specialist',
  },
];

async function upsertDemoUser(
  spec: (typeof DEMO_USERS)[number],
  passwordHash: string
) {
  let user = await User.findOne({ email: spec.email });
  if (!user) {
    user = await User.create({
      ...spec,
      passwordHash,
      isActive: true,
    });
    console.log(`Created user: ${spec.email} (${spec.role})`);
  } else {
    console.log(`Skipped existing user (idempotent): ${spec.email}`);
  }
  return user;
}

async function seed() {
  if (!process.env.MONGODB_URI) {
    console.error('ERROR: MONGODB_URI must be set in .env before running seed.');
    process.exit(1);
  }

  const demoPassword = process.env.SEED_DEMO_PASSWORD || 'TaskFlow@2026!';
  await connectDB();

  const passwordHash = await bcrypt.hash(demoPassword, 10);

  // 1. Settings
  await AppSettings.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        organizationName: 'TaskFlow Enterprise',
        supportEmail: 'ops@taskflow.demo',
        deadlineWarningHours: 48,
        allowPublicRegistration: false,
        defaultSlaHours: 48,
      },
    },
    { upsert: true }
  );

  // 2. Demo Users (never overwrite existing users)
  const [admin, manager, director, employee] = await Promise.all(
    DEMO_USERS.map((u) => upsertDemoUser(u, passwordHash))
  );

  // 3. Workflows
  const workflowSpecs = [
    {
      name: 'Standard Procurement Approval',
      description: 'Three-stage approval flow for software licenses, vendor contracts, and equipment requests.',
      category: 'Procurement',
      allowSelfApproval: false,
      stages: [
        {
          order: 1,
          name: 'Manager Approval',
          description: 'Verify business justification and team scope.',
          approverId: manager._id,
          slaHours: 24,
        },
        {
          order: 2,
          name: 'Department Head Review',
          description: 'Confirm budget alignment and vendor compliance.',
          approverId: director._id,
          slaHours: 48,
        },
        {
          order: 3,
          name: 'Final Executive Sign-off',
          description: 'Final operational approval to execute the order.',
          approverId: admin._id,
          slaHours: 24,
        },
      ],
    },
    {
      name: 'Production Release Sign-off',
      description: 'Two-stage quality and security gate before major customer-facing releases.',
      category: 'Engineering',
      allowSelfApproval: false,
      stages: [
        {
          order: 1,
          name: 'Engineering Manager Review',
          description: 'Validate test coverage, rollback plan, and monitoring alerts.',
          approverId: manager._id,
          slaHours: 12,
        },
        {
          order: 2,
          name: 'Operations Final Approval',
          description: 'Approve deployment window and customer communication.',
          approverId: admin._id,
          slaHours: 12,
        },
      ],
    },
  ];

  const workflows = [];
  for (const spec of workflowSpecs) {
    let wf = await Workflow.findOne({ name: spec.name });
    if (!wf) {
      wf = await Workflow.create({
        ...spec,
        isActive: true,
        createdBy: admin._id,
        updatedBy: admin._id,
        version: 1,
      });
      console.log(`Created workflow: ${spec.name}`);
    } else {
      console.log(`Skipped existing workflow: ${spec.name}`);
    }
    workflows.push(wf);
  }

  const [procWf, releaseWf] = workflows;
  const now = new Date();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 24 * 60 * 60 * 1000);

  const buildSnapshot = (wf: typeof procWf) => ({
    workflowId: wf._id,
    workflowName: wf.name,
    workflowVersion: wf.version,
    allowSelfApproval: wf.allowSelfApproval,
    capturedAt: daysFromNow(-2),
    stages: wf.stages.map((s: { order: number; name: string; description?: string; approverId: mongoose.Types.ObjectId; slaHours: number }) => {
      const userObj = [admin, manager, director, employee].find(
        (u) => String(u._id) === String(s.approverId)
      )!;
      return {
        order: s.order,
        name: s.name,
        description: s.description ?? '',
        approverId: s.approverId,
        approverName: userObj.name,
        approverEmail: userObj.email,
        slaHours: s.slaHours,
      };
    }),
  });

  // 4. Sample Tasks (idempotent by taskCode)
  const taskSpecs = [
    {
      taskCode: 'TF-DEMO-001',
      title: 'Q1 Cloud Infrastructure Renewal',
      description:
        'Annual renewal request for production MongoDB Atlas M30 cluster, monitoring add-ons, and staging VPC capacity. Includes a 12% reserved-capacity discount.',
      status: 'PENDING_APPROVAL' as const,
      priority: 'HIGH' as const,
      deadline: daysFromNow(3),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: procWf._id,
      workflowSnapshot: buildSnapshot(procWf),
      currentStageOrder: 1,
      currentReviewerId: manager._id,
      submissionRound: 1,
      submittedAt: daysFromNow(-1),
      tags: ['cloud', 'budget', 'q1'],
    },
    {
      taskCode: 'TF-DEMO-002',
      title: 'Customer Portal v2.4 Release',
      description:
        'Roll out SSO login support, improved invoice PDF exports, and webhook retry dashboard. All integration tests pass in staging.',
      status: 'IN_REVIEW' as const,
      priority: 'CRITICAL' as const,
      deadline: daysFromNow(1),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: releaseWf._id,
      workflowSnapshot: buildSnapshot(releaseWf),
      currentStageOrder: 2,
      currentReviewerId: admin._id,
      submissionRound: 1,
      submittedAt: daysFromNow(-2),
      tags: ['release', 'sso'],
    },
    {
      taskCode: 'TF-DEMO-003',
      title: 'Design System Figma Seat Upgrade',
      description:
        'Requesting 4 additional Figma Organization seats for incoming product designers joining the workflow platform squad.',
      status: 'CHANGES_REQUESTED' as const,
      priority: 'MEDIUM' as const,
      deadline: daysFromNow(5),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: procWf._id,
      workflowSnapshot: buildSnapshot(procWf),
      currentStageOrder: 1,
      currentReviewerId: null,
      submissionRound: 1,
      submittedAt: daysFromNow(-3),
      changesRequestedNote:
        'Please attach the pro-rated quote from Figma and confirm which cost center will absorb the renewal.',
      tags: ['design', 'software'],
    },
    {
      taskCode: 'TF-DEMO-004',
      title: 'SOC 2 Vendor Security Questionnaire',
      description:
        'Complete annual security review package for our enterprise analytics vendor before contract renewal.',
      status: 'DRAFT' as const,
      priority: 'MEDIUM' as const,
      deadline: daysFromNow(10),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: procWf._id,
      workflowSnapshot: null,
      currentStageOrder: 0,
      currentReviewerId: null,
      submissionRound: 0,
      tags: ['security', 'compliance'],
    },
    {
      taskCode: 'TF-DEMO-005',
      title: 'Automated Billing Audit Hotfix',
      description:
        'Patch timezone edge case in monthly invoice proration calculation. Verified across 1,200 historical billing snapshots.',
      status: 'APPROVED' as const,
      priority: 'HIGH' as const,
      deadline: daysFromNow(-1),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: releaseWf._id,
      workflowSnapshot: buildSnapshot(releaseWf),
      currentStageOrder: 2,
      currentReviewerId: null,
      submissionRound: 1,
      submittedAt: daysFromNow(-5),
      completedAt: daysFromNow(-2),
      tags: ['billing', 'hotfix'],
    },
    {
      taskCode: 'TF-DEMO-006',
      title: 'Legacy On-Premise Server Lease Extension',
      description:
        'Request to extend legacy data-center rack lease by 6 months during migration.',
      status: 'REJECTED' as const,
      priority: 'LOW' as const,
      deadline: daysFromNow(-2),
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: procWf._id,
      workflowSnapshot: buildSnapshot(procWf),
      currentStageOrder: 1,
      currentReviewerId: null,
      submissionRound: 1,
      submittedAt: daysFromNow(-7),
      rejectionReason:
        'Decommissioning schedule is already finalized for next month; extend only cloud staging instead.',
      tags: ['infrastructure'],
    },
    {
      taskCode: 'TF-DEMO-007',
      title: 'Enterprise Onboarding Playbook v3',
      description:
        'Updated customer success runbook covering role provisioning, approval SLAs, and quarterly audit exports.',
      status: 'COMPLETED' as const,
      priority: 'MEDIUM' as const,
      deadline: daysFromNow(-4),
      createdBy: admin._id,
      assignedTo: employee._id,
      workflowId: releaseWf._id,
      workflowSnapshot: buildSnapshot(releaseWf),
      currentStageOrder: 2,
      currentReviewerId: null,
      submissionRound: 1,
      submittedAt: daysFromNow(-10),
      completedAt: daysFromNow(-6),
      tags: ['docs', 'onboarding'],
    },
    {
      taskCode: 'TF-DEMO-008',
      title: 'Quarterly Laptop Refresh Batch',
      description:
        'Replacement hardware approval for 6 aging developer laptops exceeding the 36-month lifecycle policy.',
      status: 'PENDING_APPROVAL' as const,
      priority: 'HIGH' as const,
      deadline: daysFromNow(-1), // Intentionally overdue to demonstrate alert badges & charts
      createdBy: employee._id,
      assignedTo: employee._id,
      workflowId: procWf._id,
      workflowSnapshot: buildSnapshot(procWf),
      currentStageOrder: 1,
      currentReviewerId: manager._id,
      submissionRound: 1,
      submittedAt: daysFromNow(-4),
      tags: ['hardware', 'it'],
    },
  ];

  const createdTasks = new Map<string, { _id: unknown }>();
  for (const spec of taskSpecs) {
    let task = await Task.findOne({ taskCode: spec.taskCode });
    if (!task) {
      task = await Task.create(spec);
      console.log(`Created task: ${spec.taskCode} — ${spec.title}`);
    } else {
      console.log(`Skipped existing task: ${spec.taskCode}`);
    }
    createdTasks.set(spec.taskCode, task);
  }

  // 5. Approvals (idempotent by unique compound index)
  const ensureApproval = async (data: Record<string, unknown>) => {
    const exists = await Approval.findOne({
      taskId: data.taskId,
      submissionRound: data.submissionRound,
      stageOrder: data.stageOrder,
    }).lean();
    if (!exists) {
      await Approval.create(data);
    }
  };

  const t1 = createdTasks.get('TF-DEMO-001')!;
  const t2 = createdTasks.get('TF-DEMO-002')!;
  const t3 = createdTasks.get('TF-DEMO-003')!;
  const t5 = createdTasks.get('TF-DEMO-005')!;
  const t6 = createdTasks.get('TF-DEMO-006')!;
  const t7 = createdTasks.get('TF-DEMO-007')!;
  const t8 = createdTasks.get('TF-DEMO-008')!;

  await ensureApproval({
    taskId: t1._id,
    workflowId: procWf._id,
    stageOrder: 1,
    stageName: 'Manager Approval',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'PENDING',
    dueAt: daysFromNow(1),
  });
  await ensureApproval({
    taskId: t2._id,
    workflowId: releaseWf._id,
    stageOrder: 1,
    stageName: 'Engineering Manager Review',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'APPROVED',
    comment: 'All unit, API, and load tests green. Approved for final ops sign-off.',
    dueAt: daysFromNow(-1),
    decidedAt: daysFromNow(-1),
    decidedBy: manager._id,
  });
  await ensureApproval({
    taskId: t2._id,
    workflowId: releaseWf._id,
    stageOrder: 2,
    stageName: 'Operations Final Approval',
    submissionRound: 1,
    reviewerId: admin._id,
    status: 'PENDING',
    dueAt: daysFromNow(1),
  });
  await ensureApproval({
    taskId: t3._id,
    workflowId: procWf._id,
    stageOrder: 1,
    stageName: 'Manager Approval',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'CHANGES_REQUESTED',
    comment: 'Please attach the pro-rated quote from Figma and confirm cost center.',
    dueAt: daysFromNow(-1),
    decidedAt: daysFromNow(-2),
    decidedBy: manager._id,
  });
  await ensureApproval({
    taskId: t5._id,
    workflowId: releaseWf._id,
    stageOrder: 1,
    stageName: 'Engineering Manager Review',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'APPROVED',
    comment: 'Verified proration edge case tests.',
    dueAt: daysFromNow(-4),
    decidedAt: daysFromNow(-4),
    decidedBy: manager._id,
  });
  await ensureApproval({
    taskId: t5._id,
    workflowId: releaseWf._id,
    stageOrder: 2,
    stageName: 'Operations Final Approval',
    submissionRound: 1,
    reviewerId: admin._id,
    status: 'APPROVED',
    comment: 'Approved for immediate deployment window.',
    dueAt: daysFromNow(-2),
    decidedAt: daysFromNow(-2),
    decidedBy: admin._id,
  });
  await ensureApproval({
    taskId: t6._id,
    workflowId: procWf._id,
    stageOrder: 1,
    stageName: 'Manager Approval',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'REJECTED',
    comment: 'Decommissioning schedule is already finalized for next month.',
    dueAt: daysFromNow(-5),
    decidedAt: daysFromNow(-5),
    decidedBy: manager._id,
  });
  await ensureApproval({
    taskId: t7._id,
    workflowId: releaseWf._id,
    stageOrder: 1,
    stageName: 'Engineering Manager Review',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'APPROVED',
    comment: 'Looks thorough and accurate.',
    dueAt: daysFromNow(-8),
    decidedAt: daysFromNow(-8),
    decidedBy: manager._id,
  });
  await ensureApproval({
    taskId: t7._id,
    workflowId: releaseWf._id,
    stageOrder: 2,
    stageName: 'Operations Final Approval',
    submissionRound: 1,
    reviewerId: admin._id,
    status: 'APPROVED',
    comment: 'Published to knowledge base.',
    dueAt: daysFromNow(-6),
    decidedAt: daysFromNow(-6),
    decidedBy: admin._id,
  });
  await ensureApproval({
    taskId: t8._id,
    workflowId: procWf._id,
    stageOrder: 1,
    stageName: 'Manager Approval',
    submissionRound: 1,
    reviewerId: manager._id,
    status: 'PENDING',
    dueAt: daysFromNow(-1),
  });

  // 6. Seed comments, notifications, and audit logs only if none exist yet
  if ((await Comment.countDocuments()) === 0) {
    await Comment.create([
      {
        taskId: t1._id,
        authorId: employee._id,
        content: 'Attached breakdown covers 12 months with reserved instance pricing.',
      },
      {
        taskId: t1._id,
        authorId: manager._id,
        content: 'Reviewing cluster utilization metrics this afternoon before approving.',
      },
      {
        taskId: t2._id,
        authorId: manager._id,
        content: 'Staging soak test completed cleanly with zero 5xx errors.',
      },
      {
        taskId: t3._id,
        authorId: employee._id,
        content: 'Waiting on the updated vendor quote from account rep — will resubmit today.',
      },
    ]);
    console.log('Seeded initial comments.');
  }

  if ((await Notification.countDocuments()) === 0) {
    await Notification.create([
      {
        userId: manager._id,
        type: 'APPROVAL_PENDING',
        title: 'Approval required: TF-DEMO-001',
        message: 'Jordan Rivera submitted "Q1 Cloud Infrastructure Renewal" for Manager Approval.',
        entityType: 'TASK',
        entityId: t1._id,
        link: `/tasks/${String(t1._id)}`,
        isRead: false,
      },
      {
        userId: manager._id,
        type: 'TASK_OVERDUE',
        title: 'Overdue approval: TF-DEMO-008',
        message: '"Quarterly Laptop Refresh Batch" is past its deadline.',
        entityType: 'TASK',
        entityId: t8._id,
        link: `/tasks/${String(t8._id)}`,
        isRead: false,
      },
      {
        userId: admin._id,
        type: 'APPROVAL_PENDING',
        title: 'Final approval required: TF-DEMO-002',
        message: 'Marcus Chen approved stage 1. "Customer Portal v2.4 Release" awaits your sign-off.',
        entityType: 'TASK',
        entityId: t2._id,
        link: `/tasks/${String(t2._id)}`,
        isRead: false,
      },
      {
        userId: employee._id,
        type: 'CHANGES_REQUESTED',
        title: 'Changes requested: TF-DEMO-003',
        message: 'Marcus Chen requested changes on "Design System Figma Seat Upgrade".',
        entityType: 'TASK',
        entityId: t3._id,
        link: `/tasks/${String(t3._id)}`,
        isRead: false,
      },
      {
        userId: employee._id,
        type: 'APPROVAL_APPROVED',
        title: 'Approved: TF-DEMO-005',
        message: 'All workflow stages for "Automated Billing Audit Hotfix" have been approved.',
        entityType: 'TASK',
        entityId: t5._id,
        link: `/tasks/${String(t5._id)}`,
        isRead: true,
        readAt: daysFromNow(-1),
      },
    ]);
    console.log('Seeded initial notifications.');
  }

  if ((await AuditLog.countDocuments()) === 0) {
    await AuditLog.create([
      {
        actorId: admin._id,
        actorName: admin.name,
        actorEmail: admin.email,
        actorRole: admin.role,
        action: 'WORKFLOW_CREATED',
        entityType: 'WORKFLOW',
        entityId: String(procWf._id),
        summary: 'Elena Vance created workflow "Standard Procurement Approval" with 3 stage(s)',
      },
      {
        actorId: employee._id,
        actorName: employee.name,
        actorEmail: employee.email,
        actorRole: employee.role,
        action: 'TASK_SUBMITTED',
        entityType: 'TASK',
        entityId: String(t1._id),
        summary: 'Jordan Rivera submitted "Q1 Cloud Infrastructure Renewal" (TF-DEMO-001) to stage "Manager Approval"',
      },
      {
        actorId: manager._id,
        actorName: manager.name,
        actorEmail: manager.email,
        actorRole: manager.role,
        action: 'APPROVAL_APPROVED',
        entityType: 'APPROVAL',
        entityId: String(t2._id),
        summary: 'Marcus Chen approved stage "Engineering Manager Review" for "Customer Portal v2.4 Release" (TF-DEMO-002)',
        metadata: { taskId: String(t2._id) },
      },
      {
        actorId: manager._id,
        actorName: manager.name,
        actorEmail: manager.email,
        actorRole: manager.role,
        action: 'CHANGES_REQUESTED',
        entityType: 'APPROVAL',
        entityId: String(t3._id),
        summary: 'Marcus Chen requested changes on "Design System Figma Seat Upgrade" (TF-DEMO-003)',
        metadata: { taskId: String(t3._id) },
      },
      {
        actorId: manager._id,
        actorName: manager.name,
        actorEmail: manager.email,
        actorRole: manager.role,
        action: 'APPROVAL_REJECTED',
        entityType: 'APPROVAL',
        entityId: String(t6._id),
        summary: 'Marcus Chen rejected "Legacy On-Premise Server Lease Extension" (TF-DEMO-006)',
        metadata: { taskId: String(t6._id) },
      },
    ]);
    console.log('Seeded initial audit logs.');
  }

  console.log('\nSeed complete! Demo accounts:');
  console.log('  ADMIN:    admin@taskflow.demo');
  console.log('  REVIEWER: reviewer@taskflow.demo');
  console.log('  REVIEWER: director@taskflow.demo');
  console.log('  EMPLOYEE: employee@taskflow.demo');
  console.log(`  PASSWORD: ${process.env.SEED_DEMO_PASSWORD ? '(from SEED_DEMO_PASSWORD env)' : demoPassword}`);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
