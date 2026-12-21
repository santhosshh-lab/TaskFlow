import { cn } from '@/utils/format';

export function Logo({ className }: { variant?: 'light' | 'dark'; className?: string }) {
  return (
    <div className={cn('group flex items-center gap-2.5', className)}>
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700/80 bg-zinc-900 shadow-sm transition-all duration-200 group-hover:border-emerald-500/50 group-hover:shadow-glow">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M5 7h14M5 12h8M5 17h5"
            stroke="#f4f4f5"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <path
            d="M14 16.5l2 2 4-4.5"
            stroke="#10b981"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="leading-none">
        <span className="text-[15px] font-semibold tracking-tight text-zinc-100">
          TaskFlow
        </span>
        <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-widest text-zinc-500">
          Workflows
        </span>
      </div>
    </div>
  );
}
