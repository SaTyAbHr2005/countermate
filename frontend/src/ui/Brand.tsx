/** The CounterMate mark: a sale handbill with its price stamped in red. */
export function BrandMark({ className = 'brand-mark' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#1C2B66" />
      <g transform="rotate(-6 16 16)">
        <rect x="8" y="6" width="16" height="21" rx="1" fill="#F6D44B" />
        <rect x="11" y="10" width="10" height="2.4" fill="#16203A" />
        <rect x="10.5" y="15" width="11" height="6" fill="#C8321E" />
        <rect x="11" y="23" width="7" height="1.6" fill="#16203A" />
      </g>
    </svg>
  );
}
