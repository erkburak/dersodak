"use client";
import { Download } from "lucide-react";
import { Button, type ButtonVariant } from "@/components/ui/button";

/** Tarayıcının yazdırma penceresini açar; kullanıcı "PDF olarak kaydet" seçerek indirir. */
export function PrintButton({ label = "PDF olarak indir", variant = "secondary" }: { label?: string; variant?: ButtonVariant }) {
  return (
    <Button type="button" variant={variant} size="sm" onClick={() => window.print()} title="Yazdırma penceresinde hedef olarak “PDF olarak kaydet”i seç">
      <Download className="size-4" /> {label}
    </Button>
  );
}
