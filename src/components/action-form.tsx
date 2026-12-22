"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { CheckCircle2, AlertCircle } from "lucide-react";
import type { ActionState } from "@/lib/action-state";

export function ActionForm({
  action,
  children,
  className = "",
  resetOnSuccess = false,
  inlineMessage = false,
}: {
  action: (prev: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  inlineMessage?: boolean;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state?.message && (
        <p
          role="status"
          className={`${inlineMessage ? "" : "mt-3"} flex items-start gap-1.5 text-sm ${state.ok ? "text-emerald-700" : "text-red-600"}`}
        >
          {state.ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <AlertCircle className="mt-0.5 size-4 shrink-0" />}
          {state.message}
        </p>
      )}
    </form>
  );
}
