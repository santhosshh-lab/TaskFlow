import { cn, getInitials } from '@/utils/format';

const PALETTES = [
  'bg-zinc-100 text-zinc-700 border-zinc-200',
  'bg-blue-50 text-blue-700 border-blue-200/80',
  'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  'bg-amber-50 text-amber-800 border-amber-200/80',
  'bg-indigo-50 text-indigo-700 border-indigo-200/80',
  'bg-stone-100 text-stone-700 border-stone-200',
];

function pickPalette(name?: string) {
  if (!name) return PALETTES[0];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash + name.charCodeAt(i)) % PALETTES.length;
  }
  return PALETTES[hash];
}

export function Avatar({
  name,
  size = 'sm',
  className,
}: {
  name?: string;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}) {
  const sizes = {
    xs: 'h-5 w-5 text-[10px]',
    sm: 'h-6 w-6 text-[10px]',
    md: 'h-8 w-8 text-[11px]',
  };
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border font-semibold select-none',
        sizes[size],
        pickPalette(name),
        className
      )}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
