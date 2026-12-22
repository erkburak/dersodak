import "server-only";
import { sql } from "../db";
import type { TaskKey } from "./tasks";

export async function getSystemPrompt(task: TaskKey): Promise<string | undefined> {
  const [row] = await sql<{ system_prompt: string }[]>`
    select v.system_prompt from ai_prompt_templates t
    join ai_prompt_versions v on v.id = t.active_version_id
    where t.task = ${task}`;
  return row?.system_prompt;
}
