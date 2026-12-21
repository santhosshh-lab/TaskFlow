import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Search } from 'lucide-react';
import { api } from '@/services/api';
import { EmptyState, PageLoader } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { RoleBadge } from '@/components/ui/Badge';
import { formatDateTime } from '@/utils/format';
import type { AuditLogItem, PaginationMeta, Role } from '@/types';

export function AuditLogsPage() {
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ['audit-logs', search, entityType, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, limit: 25 };
      if (search.trim()) params.search = search.trim();
      if (entityType) params.entityType = entityType;
      const res = await api.get('/audit-logs', { params });
      return {
        logs: res.data.data as AuditLogItem[],
        meta: res.data.meta as PaginationMeta,
      };
    },
  });

  const logs = data?.logs ?? [];
  const meta = data?.meta;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold text-navy-900">Audit Logs</h2>
        <p className="text-sm text-slate-500">
          Immutable organization record of user, workflow, task, and approval transitions.
        </p>
      </div>

      <div className="tf-card p-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search actor, action, or event summary..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="tf-input pl-9"
          />
        </div>
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="tf-input sm:w-48"
        >
          <option value="">All Entities</option>
          <option value="TASK">Task</option>
          <option value="APPROVAL">Approval</option>
          <option value="WORKFLOW">Workflow</option>
          <option value="USER">User</option>
          <option value="SETTINGS">Settings</option>
        </select>
      </div>

      {isLoading ? (
        <PageLoader label="Loading audit trail..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events found"
          description="Try broadening your search criteria."
        />
      ) : (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Actor</th>
                  <th className="px-4 py-3">Action</th>
                  <th className="px-4 py-3">Entity</th>
                  <th className="px-4 py-3">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-navy-900">{log.actorName}</p>
                      <div className="mt-0.5 flex items-center gap-1.5">
                        <RoleBadge role={log.actorRole as Role} className="text-[10px] py-0" />
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600">
                      {log.entityType}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700 max-w-md">{log.summary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta && (
            <Pagination
              page={meta.page}
              totalPages={meta.totalPages}
              total={meta.total}
              limit={meta.limit}
              onPageChange={setPage}
            />
          )}
        </div>
      )}
    </div>
  );
}
