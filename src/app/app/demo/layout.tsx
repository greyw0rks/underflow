"use client";
import { AppProvider } from "@/lib/app-context";
import { AppShell } from "@/components/app/AppShell";

export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
    </AppProvider>
  );
}
