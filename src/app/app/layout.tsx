"use client";
import {usePathname} from "next/navigation";
import { AppProvider } from "@/lib/app-context";
import { AppShell } from "@/components/app/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  if (!usePathname().startsWith("/app/demo")) return children;
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
