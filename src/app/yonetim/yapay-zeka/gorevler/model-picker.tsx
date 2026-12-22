"use client";
import { useState } from "react";
import { Input, Label, Select } from "@/components/ui/form";

type Option = { id: string; label: string };

export function ModelPicker({
  prefix,
  label,
  providers,
  models,
  defaultProvider,
  defaultModel,
  allowEmpty,
  idBase,
}: {
  prefix: "" | "fallback";
  label: string;
  providers: Option[];
  models: Record<string, Option[]>;
  defaultProvider: string | null;
  defaultModel: string | null;
  allowEmpty?: boolean;
  idBase: string;
}) {
  const [provider, setProvider] = useState(defaultProvider ?? "");
  const pName = prefix ? "fallbackProvider" : "provider";
  const mName = prefix ? "fallbackModel" : "model";
  const listId = `${idBase}-${prefix || "main"}-${provider}`;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor={`${idBase}-${pName}`}>{label} sağlayıcı</Label>
        <Select id={`${idBase}-${pName}`} name={pName} value={provider} onChange={(e) => setProvider(e.target.value)}>
          {allowEmpty && <option value="">— Yok —</option>}
          {!allowEmpty && !provider && <option value="">Seç</option>}
          {providers.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={`${idBase}-${mName}`}>{label} model</Label>
        <Input
          id={`${idBase}-${mName}`}
          name={mName}
          list={listId}
          defaultValue={defaultModel ?? ""}
          placeholder={provider ? "Model seç veya ID yaz" : "Önce sağlayıcı seç"}
          disabled={!provider}
          autoComplete="off"
        />
        <datalist id={listId}>
          {(models[provider] ?? []).map((m) => (
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </datalist>
      </div>
    </div>
  );
}
