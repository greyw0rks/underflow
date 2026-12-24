"use client";

import { useEffect, useState } from "react";
import { DEMO_NOW } from "./data";

export function useNow(active = true, intervalMs = 1000) {
  const [now, setNow] = useState(() => DEMO_NOW.getTime());

  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    let timer = 0;
    const tick = () => {
      if (!document.hidden) setNow(Date.now());
      timer = window.setTimeout(tick, intervalMs);
    };
    timer = window.setTimeout(tick, intervalMs);
    const onVisibility = () => {
      if (!document.hidden) setNow(Date.now());
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, intervalMs]);

  return now;
}
