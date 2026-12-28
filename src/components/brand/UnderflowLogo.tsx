import { cn } from "@/lib/format";

type LogoProps = {
  variant?: "light" | "dark" | "lime";
  compact?: boolean;
  markOnly?: boolean;
  className?: string;
  markClassName?: string;
  size?: "sm" | "md" | "lg";
};

export function UnderflowLogo({
  variant = "light",
  compact = false,
  markOnly = false,
  className,
  markClassName,
  size = "md",
}: LogoProps) {
  return (
    <span
      className={cn(
        "underflow-logo",
        `underflow-logo--${variant}`,
        `underflow-logo--${size}`,
        compact && "underflow-logo--compact",
        className,
      )}
      role="img"
      aria-label="UNDERFLOW"
    >
      <svg
        className={cn("underflow-mark", markClassName)}
        viewBox="0 0 52 34"
        role="img"
        aria-hidden="true"
      >
        <path
          d="M2.5 7.5H13.2C16.7 7.5 18.5 9.8 18.5 13V20.2C18.5 24.1 21 26.5 25 26.5C29 26.5 31.5 24.1 31.5 20.2V13C31.5 9.8 33.3 7.5 36.8 7.5H49.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!markOnly && (
        <span className="underflow-wordmark" aria-hidden="true">
          UNDERFLOW
        </span>
      )}
    </span>
  );
}
