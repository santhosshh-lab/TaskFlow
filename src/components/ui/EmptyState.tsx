import React from 'react';
import { Loader2 } from 'lucide-react';

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-zinc-300 bg-zinc-50/50 px-6 py-12 text-center">
      <div className="flex h-10 w-10 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-500">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="mt-3 text-[13px] font-semibold text-zinc-900">{title}</h3>
      <p className="mt-1 max-w-sm text-[13px] text-zinc-500">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex min-h-[280px] flex-col items-center justify-center gap-2.5 text-zinc-500">
      <Loader2 className="h-5 w-5 animate-spin text-zinc-400" />
      <span className="text-[13px] font-medium">{label}</span>
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="tf-card p-4 animate-pulse">
      <div className="h-3 w-20 rounded bg-zinc-200" />
      <div className="mt-2.5 h-6 w-12 rounded bg-zinc-200" />
      <div className="mt-1.5 h-2.5 w-28 rounded bg-zinc-100" />
    </div>
  );
}
