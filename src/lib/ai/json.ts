import { z } from "zod";

/** Model çıktısındaki ilk JSON nesnesini bulur (kod bloğu veya ön metin olsa bile). */
export function extractJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("Yanıtta JSON bulunamadı.");
  return JSON.parse(candidate.slice(start, end + 1));
}

export function parseWith<T extends z.ZodType>(schema: T, text: string): z.infer<T> {
  return schema.parse(extractJson(text));
}
