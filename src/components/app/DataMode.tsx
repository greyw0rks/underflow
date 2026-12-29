"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass } from "lucide-react";
import "./data-mode.css";

export function DataMode() {
  const path = usePathname();
  const tour = path.startsWith("/demo");
  const demo = tour || path.startsWith("/app/demo");
  // Never carry record IDs, form parameters or wallet details between modes.
  const section = path.replace(/^\/app(\/demo)?/, "");
  const suffix = /^\/(streams|activity|assets|settings|insights|launch)$/.test(
    section,
  )
    ? section
    : "";
  return (
    <div className="uf-mode">
      <div role="group" aria-label="Data source">
        {["Demo data", "BSC testnet"].map((label, i) => {
          const href = (i ? "/app" : "/app/demo") + suffix;
          return demo === (i === 0) && !(tour && !i) ? (
            <span key={label} aria-current="true">
              {label}
            </span>
          ) : (
            <Link
              key={label}
              prefetch={false}
              aria-current={tour && !i ? "true" : undefined}
              href={href}
            >
              {label}
            </Link>
          );
        })}
      </div>
      <span>
        {demo ? "Simulated · No wallet needed" : "Onchain · Test tokens only"}
      </span>
      <Link prefetch={false} href={tour ? "/app/demo" : "/demo/compact"}>
        <Compass size={16} aria-hidden="true" />
        {tour ? "Demo dashboard" : "Guided tour"}
      </Link>
    </div>
  );
}
