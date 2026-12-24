"use client";

import { CheckCircle2, Info, TriangleAlert, X } from "lucide-react";
import { useApp } from "@/lib/app-context";

export function ToastRegion() {
  const { toasts, dismissToast } = useApp();

  return (
    <div className="toast-region" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast-${toast.tone ?? "default"}`}>
          <span className="toast-icon">
            {toast.tone === "success" ? (
              <CheckCircle2 size={18} />
            ) : toast.tone === "warning" || toast.tone === "danger" ? (
              <TriangleAlert size={18} />
            ) : (
              <Info size={18} />
            )}
          </span>
          <div className="toast-body">
            <strong>{toast.title}</strong>
            {toast.body && <p>{toast.body}</p>}
          </div>
          <button type="button" aria-label="Dismiss notification" onClick={() => dismissToast(toast.id)}>
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
}
