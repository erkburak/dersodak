/** İstemci ve sunucuda kullanılabilen YouTube yardımcıları. */

const ID = /^[A-Za-z0-9_-]{11}$/;

/** youtube.com/watch?v=, youtu.be/, /shorts/, /live/, /embed/ biçimlerinden video kimliğini çıkarır. */
export function parseYouTubeId(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim().startsWith("http") ? input.trim() : `https://${input.trim()}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = url.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(shorts|live|embed|v)\/([^/?#]+)/);
      if (m) id = m[2];
    }
  }
  return id && ID.test(id) ? id : null;
}

export const watchUrl = (id: string, t?: number | null) => `https://www.youtube.com/watch?v=${id}${t ? `&t=${Math.max(0, Math.floor(t))}s` : ""}`;

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** Gizlilik dostu gömme adresi (çerez bırakmaz). */
export const embedUrl = (id: string, t?: number | null) => `https://www.youtube-nocookie.com/embed/${id}${t ? `?start=${Math.max(0, Math.floor(t))}` : ""}`;
