"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/format";

type SculptedPanelProps = {
  children: ReactNode;
  tabs?: ReactNode;
  notchWidth?: number;
  notchStart?: number;
  notchDepth?: number;
  className?: string;
  contentClassName?: string;
  tabsClassName?: string;
  cutoutColor?: string;
};

export function SculptedPanel({
  children,
  tabs,
  notchWidth = 520,
  notchStart = 44,
  notchDepth = 56,
  className,
  contentClassName,
  tabsClassName,
  cutoutColor = "var(--bg)",
}: SculptedPanelProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const element = panelRef.current;
    if (!element) return;
    const update = () => setWidth(element.getBoundingClientRect().width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hasTabs = Boolean(tabs);
  const resolvedNotchWidth = Math.max(
    120,
    Math.min(notchWidth, Math.max(120, width - notchStart - 32)),
  );
  const x0 = notchStart;
  const x1 = notchStart + resolvedNotchWidth;
  const fillet = 24;
  const bottomRadius = 24;

  const notchPath = [
    `M ${x0 - fillet} 0`,
    `C ${x0} 0 ${x0} 0 ${x0} ${fillet}`,
    `L ${x0} ${notchDepth - bottomRadius}`,
    `Q ${x0} ${notchDepth} ${x0 + bottomRadius} ${notchDepth}`,
    `L ${x1 - bottomRadius} ${notchDepth}`,
    `Q ${x1} ${notchDepth} ${x1} ${notchDepth - bottomRadius}`,
    `L ${x1} ${fillet}`,
    `C ${x1} 0 ${x1} 0 ${x1 + fillet} 0`,
    "Z",
  ].join(" ");

  return (
    <div
      ref={panelRef}
      className={cn("sculpted-panel", hasTabs && "has-notch", className)}
      style={
        {
          "--notch-depth": `${notchDepth}px`,
          "--notch-cutout": cutoutColor,
        } as React.CSSProperties
      }
    >
      {hasTabs && width > 0 && (
        <>
          <svg
            className="sculpted-notch-shape"
            width={width}
            height={notchDepth}
            viewBox={`0 0 ${width} ${notchDepth}`}
            aria-hidden="true"
          >
            <path d={notchPath} fill={cutoutColor} />
          </svg>
          <div
            className={cn("sculpted-notch-tabs", tabsClassName)}
            style={{ left: x0, width: resolvedNotchWidth, height: notchDepth }}
          >
            {tabs}
          </div>
        </>
      )}
      <div className={cn("sculpted-content", contentClassName)}>{children}</div>
    </div>
  );
}
