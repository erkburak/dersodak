"use client";
import { useRef } from "react";

export function ModeSelect({ action, conversationId, mode, options }: { action: (fd: FormData) => Promise<void>; conversationId: string; mode: string; options: { value: string; label: string }[] }) {
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} action={action}>
      <input type="hidden" name="conversationId" value={conversationId} />
      <select
        name="mode"
        defaultValue={mode}
        onChange={() => ref.current?.requestSubmit()}
        aria-label="Çalışma modu"
        className="h-9 rounded-xl border border-line bg-brand-50 px-3 pr-8 text-sm font-semibold text-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-200"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </form>
  );
}
