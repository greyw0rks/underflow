import { cn } from "@/lib/format";

type FlowLinesSvgProps = {
  className?: string;
  animated?: boolean;
  lines?: number;
  viewBox?: string;
};

const PATHS = [
  "M-20 92 C82 92 112 12 216 12 S344 86 460 54",
  "M-20 101 C94 101 124 25 222 25 S350 94 460 64",
  "M-20 110 C102 110 136 38 228 38 S356 102 460 74",
  "M-20 119 C112 119 148 51 234 51 S362 110 460 84",
  "M-20 128 C122 128 160 64 240 64 S368 118 460 94",
  "M-20 137 C132 137 172 77 246 77 S374 126 460 104",
];

export function FlowLinesSvg({
  className,
  animated = true,
  lines = 6,
  viewBox = "0 0 440 150",
}: FlowLinesSvgProps) {
  return (
    <svg
      className={cn("flow-lines-svg", className)}
      viewBox={viewBox}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {PATHS.slice(0, lines).map((path, index) => (
        <g key={path}>
          <path
            className="flow-lines-base"
            d={path}
            fill="none"
            stroke="currentColor"
            strokeWidth={index === 2 ? 1.15 : 0.8}
            opacity={index === 2 ? 0.58 : 0.28}
          />
          {animated && (
            <path
              className="flow-lines-runner"
              d={path}
              fill="none"
              stroke="currentColor"
              strokeWidth={index === 2 ? 1.8 : 1.2}
              strokeLinecap="round"
              pathLength="100"
              style={{ animationDelay: `${index * -1.2}s` }}
            />
          )}
        </g>
      ))}
    </svg>
  );
}
