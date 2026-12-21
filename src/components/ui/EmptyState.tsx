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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-800 bg-[#111114] px-6 py-12 text-center animate-fade-up">
      <div className="flex h-12 w-12 items-center justify-center rounded-full border border-zinc-800 bg-zinc-900 text-zinc-400">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-zinc-100">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-zinc-400">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageLoader({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-zinc-400 animate-fade-in">
      <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function StatCardSkeleton() {
  return (
    <div className="tf-card p-5 animate-pulse">
      <div className="h-3.5 w-24 rounded bg-zinc-800" />
      <div className="mt-3 h-7 w-16 rounded bg-zinc-800" />
      <div className="mt-2 h-3 w-32 rounded bg-zinc-900" />
    </div>
  );
}
