/**
 * Automated end-to-end API smoke test against a running TaskFlow API server.
 * Usage:
 *   Start server (npm run dev:server) with MONGODB_URI & seeded demo users, then run:
 *   npm run test:api
 */
import assert from 'node:assert/strict';

const BASE = process.env.API_BASE_URL || 'http://localhost:5000/api/v1';
const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD || 'TaskFlow@2026!';

async function apiReq(
  path: string,
  options: { method?: string; token?: string; body?: unknown; cookie?: string } = {}
) {
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (${res.status}) from ${path}: ${text.slice(0, 200)}`);
  }
  return { status: res.status, json, setCookie: res.headers.get('set-cookie') ?? '' };
}

async function login(email: string, password = DEMO_PASSWORD) {
  const r = await apiReq('/auth/login', { method: 'POST', body: { email, password } });
  assert.equal(r.status, 200, `Login failed for ${email}: ${JSON.stringify(r.json)}`);
  const data = r.json.data as { accessToken: string; user: { id: string; role: string } };
  return { token: data.accessToken, user: data.user, cookie: r.setCookie.split(';')[0] };
}

async function main() {
  console.log(`Testing TaskFlow API at ${BASE}...`);

  // 1. Health
  const health = await apiReq('/health');
  assert.equal(health.status, 200);
  console.log('✓ Health endpoint OK:', (health.json.data as { database: string }).database);

  // 2. Invalid login
  const badLogin = await apiReq('/auth/login', {
    method: 'POST',
    body: { email: 'admin@taskflow.demo', password: 'WrongPassword123!' },
  });
  assert.equal(badLogin.status, 401);
  console.log('✓ Invalid login rejected with 401');

  // 3. Protected endpoint without token
  const unauth = await apiReq('/tasks');
  assert.equal(unauth.status, 401);
  console.log('✓ Unauthenticated access rejected with 401');

  // 4. Login as all 3 roles
  const admin = await login('admin@taskflow.demo');
  const reviewer = await login('reviewer@taskflow.demo');
  const director = await login('director@taskflow.demo');
  const employee = await login('employee@taskflow.demo');
  console.log('✓ All demo roles authenticated');

  // 5. RBAC checks
  const empAudit = await apiReq('/audit-logs', { token: employee.token });
  assert.equal(empAudit.status, 403);
  const empCreateUser = await apiReq('/users', {
    method: 'POST',
    token: employee.token,
    body: {
      name: 'Hacker',
      email: 'hacker@taskflow.demo',
      password: 'Password123!',
      role: 'ADMIN',
    },
  });
  assert.equal(empCreateUser.status, 403);
  console.log('✓ RBAC blocks employee from admin endpoints (403)');

  // 6. Workflow retrieval
  const wfRes = await apiReq('/workflows', { token: admin.token });
  assert.equal(wfRes.status, 200);
  const workflows = wfRes.json.data as Array<{ id: string; name: string; stages: unknown[] }>;
  assert.ok(workflows.length >= 1, 'Expected at least 1 seeded workflow');
  const wf = workflows.find((w) => w.stages.length >= 2) ?? workflows[0];
  console.log(`✓ Loaded workflow "${wf.name}" (${wf.stages.length} stages)`);

  // 7. Create task as employee
  const taskRes = await apiReq('/tasks', {
    method: 'POST',
    token: employee.token,
    body: {
      title: 'Smoke Test Approval Request',
      description: 'Automated test validating sequential approvals and concurrency guards.',
      priority: 'HIGH',
      deadline: new Date(Date.now() + 5 * 86400000).toISOString(),
      workflowId: wf.id,
      tags: ['smoke-test'],
    },
  });
  assert.equal(taskRes.status, 201, JSON.stringify(taskRes.json));
  const taskId = (taskRes.json.data as { id: string }).id;
  console.log('✓ Task created:', taskId);

  // 8. Submit task for approval
  const subRes = await apiReq(`/tasks/${taskId}/submit`, {
    method: 'POST',
    token: employee.token,
  });
  assert.equal(subRes.status, 200, JSON.stringify(subRes.json));
  const approval1Id = (subRes.json.data as { approval: { id: string } }).approval.id;
  console.log('✓ Task submitted to stage 1 approval:', approval1Id);

  // 9. Unauthorized approval attempt (employee tries to approve own request)
  const selfApprove = await apiReq(`/approvals/${approval1Id}/approve`, {
    method: 'POST',
    token: employee.token,
    body: { comment: 'Trying to self-approve' },
  });
  assert.equal(selfApprove.status, 403);
  console.log('✓ Self-approval / unauthorized reviewer blocked (403)');

  // 10. Request changes -> Resubmit flow
  const changesRes = await apiReq(`/approvals/${approval1Id}/request-changes`, {
    method: 'POST',
    token: reviewer.token,
    body: { comment: 'Please add cost center code before final sign-off.' },
  });
  assert.equal(changesRes.status, 200, JSON.stringify(changesRes.json));
  console.log('✓ Reviewer requested changes');

  const resubRes = await apiReq(`/approvals/${approval1Id}/resubmit`, {
    method: 'POST',
    token: employee.token,
    body: { note: 'Added cost center CC-402.' },
  });
  assert.equal(resubRes.status, 200, JSON.stringify(resubRes.json));
  const approvalR2Id = (resubRes.json.data as { approval: { id: string } }).approval.id;
  console.log('✓ Employee resubmitted (round 2 approval:', approvalR2Id, ')');

  // 11. Concurrent duplicate approval test (atomic guard!)
  const [a1, a2] = await Promise.all([
    apiReq(`/approvals/${approvalR2Id}/approve`, {
      method: 'POST',
      token: reviewer.token,
      body: { comment: 'Concurrent call 1' },
    }),
    apiReq(`/approvals/${approvalR2Id}/approve`, {
      method: 'POST',
      token: reviewer.token,
      body: { comment: 'Concurrent call 2' },
    }),
  ]);
  const statuses = [a1.status, a2.status].sort();
  assert.deepEqual(
    statuses,
    [200, 409],
    `Expected [200, 409] for concurrent approvals, got ${JSON.stringify(statuses)}`
  );
  console.log('✓ Concurrent duplicate approval prevented atomically (200 + 409)');

  // 12. Comments, Notifications, Dashboard, Audit logs
  const cmtRes = await apiReq(`/tasks/${taskId}/comments`, {
    method: 'POST',
    token: employee.token,
    body: { content: 'Smoke test comment' },
  });
  assert.equal(cmtRes.status, 201);

  const notifRes = await apiReq('/notifications', { token: employee.token });
  assert.equal(notifRes.status, 200);

  const dashAdmin = await apiReq('/dashboard/stats', { token: admin.token });
  assert.equal(dashAdmin.status, 200);

  const auditRes = await apiReq('/audit-logs', { token: admin.token });
  assert.equal(auditRes.status, 200);

  // Clean up test task (including director check if needed)
  void director;
  const delRes = await apiReq(`/tasks/${taskId}`, { method: 'DELETE', token: admin.token });
  assert.equal(delRes.status, 200);
  console.log('✓ Cleanup complete');

  console.log('\nALL SMOKE TESTS PASSED!');
}

main().catch((err) => {
  console.error('SMOKE TEST FAILED:', err);
  process.exit(1);
});
