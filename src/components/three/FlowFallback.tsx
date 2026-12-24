import { cn } from "@/lib/format";

export function FlowFallback({ className }: { className?: string }) {
  const lines = Array.from({ length: 24 }, (_, index) => {
    const spread = index - 12;
    const topY = 205 + spread * 5.6;
    const legLeft = 270 + spread * 3.1;
    const legRight = 650 - spread * 3.1;
    const bottomY = 505 + spread * 4.4;
    return `M 8 ${topY} H ${legLeft - 80} C ${legLeft} ${topY}, ${legLeft} ${topY + 72}, ${legLeft} ${topY + 142} V ${bottomY - 88} C ${legLeft} ${bottomY}, ${legLeft + 80} ${bottomY}, ${legLeft + 142} ${bottomY} H ${legRight - 142} C ${legRight - 80} ${bottomY}, ${legRight} ${bottomY}, ${legRight} ${bottomY - 88} V ${topY + 142} C ${legRight} ${topY + 72}, ${legRight} ${topY}, ${legRight + 80} ${topY} H 912`;
  });

  return (
    <svg
      className={cn("flow-fallback", className)}
      viewBox="0 0 920 620"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <defs>
        <filter id="flow-soft-glow" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g fill="none" filter="url(#flow-soft-glow)">
        {lines.map((path, index) => {
          const distance = Math.abs(index - 12) / 12;
          return (
            <path
              key={path}
              d={path}
              stroke="#c1ff00"
              strokeWidth={index === 12 ? 1.25 : 0.85}
              strokeLinecap="round"
              opacity={0.16 + (1 - distance) * 0.42}
            />
          );
        })}
      </g>
    </svg>
  );
}
