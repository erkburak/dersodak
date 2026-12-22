"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button, type ButtonVariant } from "./button";
import type { ReactNode } from "react";

/**
 * Form gönderme düğmesi. `confirm` verilirse geri alınamayan işlemlerden önce
 * tarayıcının onay penceresi gösterilir; vazgeçilirse form gönderilmez.
 */
export function SubmitButton({ children, pendingText, variant, size, className, confirm }: { children: ReactNode; pendingText?: string; variant?: ButtonVariant; size?: "sm" | "md" | "lg"; className?: string; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      disabled={pending}
      variant={variant}
      size={size}
      className={className}
      onClick={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}
