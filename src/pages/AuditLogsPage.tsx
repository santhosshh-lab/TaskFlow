import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History, Search } from 'lucide-react';
import { api } from '@/services/api';
import { PageHeader } from '@/components/ui/PageHeader';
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
    <div className="space-y-4">
      <PageHeader
        title="Audit logs"
        description="Append-only record of user, workflow, task, and approval events."
        meta={
          meta ? (
            <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[11px] font-medium text-zinc-600 tabular-nums">
              {meta.total}
            </span>
          ) : null
        }
      />

      <div className="flex flex-col gap-2 rounded-lg border border-zinc-200 bg-zinc-50/60 p-2.5 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="text"
            placeholder="Search actor, action, or event summary..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="tf-input pl-8"
          />
        </div>
        <select
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
          className="tf-select sm:w-44"
        >
          <option value="">All entities</option>
          <option value="TASK">Task</option>
          <option value="APPROVAL">Approval</option>
          <option value="WORKFLOW">Workflow</option>
          <option value="USER">User</option>
          <option value="SETTINGS">Settings</option>
        </select>
      </div>

      {isLoading ? (
        <PageLoader label="Loading audit log..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events found"
          description="Try broadening your search or clearing the entity filter."
        />
      ) : (
        <div className="tf-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse">
              <thead>
                <tr>
                  <th className="tf-table-th w-[180px]">Timestamp</th>
                  <th className="tf-table-th w-[170px]">Actor</th>
                  <th className="tf-table-th w-[190px]">Action</th>
                  <th className="tf-table-th w-[100px]">Entity</th>
                  <th className="tf-table-th">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-zinc-50/70">
                    <td className="tf-table-td font-mono text-[11px] text-zinc-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="tf-table-td">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-zinc-900">
                          {log.actorName}
                        </span>
                        <RoleBadge role={log.actorRole as Role} className="text-[9px]" />
                      </div>
                    </td>
                    <td className="tf-table-td">
                      <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="tf-table-td text-[12px] font-medium text-zinc-600">
                      {log.entityType}
                    </td>
                    <td className="tf-table-td max-w-md text-[12px] text-zinc-700">
                      {log.summary}
                    </td>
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
