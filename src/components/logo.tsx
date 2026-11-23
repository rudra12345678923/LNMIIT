import clsx from "clsx";

/** The orange step mark from the LNMIIT logo: 3 + 2 + 1 squares, right-aligned. */
export function LogoMark({ size = 24, className }: { size?: number; className?: string }) {
  const cells = [
    [0, 0], [1, 0], [2, 0],
    [1, 1], [2, 1],
    [2, 2],
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" className={className} aria-hidden>
      {cells.map(([x, y]) => (
        <rect key={`${x}${y}`} x={x * 10 + 0.6} y={y * 10 + 0.6} width={8.8} height={8.8} rx={0.9} fill="var(--orange)" />
      ))}
    </svg>
  );
}

/** Wordmark in the style of the LNMIIT logo: blue letters with the orange mark at top right. */
export function Logo({ subtitle = false, className }: { subtitle?: boolean; className?: string }) {
  return (
    <span className={clsx("inline-flex flex-col", className)}>
      <span className="inline-flex items-start gap-1">
        <span className="text-[26px] font-semibold leading-none tracking-[0.01em] text-brand">LNMIIT</span>
        <LogoMark size={15} className="-mt-0.5" />
      </span>
      {subtitle && (
        <span className="mt-1.5 text-[11px] leading-snug text-brand-ink/90">
          The LNM Institute of
          <br />
          Information Technology
        </span>
      )}
    </span>
  );
}
