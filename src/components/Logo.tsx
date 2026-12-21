import { cn } from '@/utils/format';

export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] bg-zinc-900">
        <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none">
          <path
            d="M5 7h14M5 12h8M5 17h5"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
          <path
            d="M14.5 16.5l2 2 4-4.5"
            stroke="#60a5fa"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <span className="text-[14px] font-semibold tracking-tight text-zinc-900">
        TaskFlow
      </span>
    </div>
  );
}
