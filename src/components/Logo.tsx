import { cn } from '@/utils/format';

export function Logo({
  variant = 'light',
  className,
}: {
  variant?: 'light' | 'dark';
  className?: string;
}) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg shadow-sm',
          variant === 'light' ? 'bg-brand-600' : 'bg-navy-900'
        )}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none">
          <path
            d="M5 7h14M5 12h8M5 17h5"
            stroke="#ffffff"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M14 16.5l2 2 4-4.5"
            stroke="#93c5fd"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      <div className="leading-none">
        <span
          className={cn(
            'text-[15px] font-semibold tracking-tight',
            variant === 'light' ? 'text-white' : 'text-navy-900'
          )}
        >
          TaskFlow
        </span>
        <span
          className={cn(
            'block text-[10px] font-medium uppercase tracking-wider mt-0.5',
            variant === 'light' ? 'text-navy-300' : 'text-slate-500'
          )}
        >
          Approvals
        </span>
      </div>
    </div>
  );
}
