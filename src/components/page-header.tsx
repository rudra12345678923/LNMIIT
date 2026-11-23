export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 animate-rise">
      <div>
        <h1 className="font-display text-[32px] font-semibold leading-tight tracking-[-0.03em] text-ink sm:text-[40px]">{title}</h1>
        {subtitle && <p className="mt-2 max-w-[60ch] text-[15px] leading-relaxed text-ink-2">{subtitle}</p>}
      </div>
      {action}
    </header>
  );
}
