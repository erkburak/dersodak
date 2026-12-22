import "server-only";
import { unzipSync, strFromU8 } from "fflate";
import { DOMParser, type Element as XElement, type Document as XDocument, type Node as XNode } from "@xmldom/xmldom";
import { AppError } from "../errors";

export type SlideImage = { mime: string; data: Buffer };
export type Slide = { page: number; text: string; images: SlideImage[] };

const MAX_UNPACKED = 300 * 1024 * 1024;
const IMAGE_MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };
const BAD_FILE = "Bu PowerPoint dosyası açılamadı. Dosya bozuk veya şifreli olabilir; PowerPoint'te .pptx olarak yeniden kaydedip tekrar dene.";

/** Yalnızca gereken parçaları açar; açılmış boyut sınırı zip bombalarına karşı korur. */
function unpack(buffer: Buffer): Record<string, Uint8Array> {
  let total = 0;
  try {
    return unzipSync(new Uint8Array(buffer), {
      filter: (f) => {
        if (!/^ppt\/(presentation\.xml|_rels\/|slides\/|notesSlides\/|diagrams\/data|charts\/chart|media\/.+\.(png|jpe?g|webp)$)/i.test(f.name)) return false;
        total += f.originalSize;
        if (total > MAX_UNPACKED) throw new AppError("Bu sunumun içeriği işlenemeyecek kadar büyük. Bölerek yüklemeyi dene.");
        return true;
      },
    });
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(BAD_FILE);
  }
}

const kids = (n: XNode): XElement[] => Array.from(n.childNodes).filter((c) => c.nodeType === 1) as XElement[];
const child = (n: XNode, name: string) => kids(n).find((c) => c.localName === name);
const all = (n: XDocument | XElement, name: string) => Array.from(n.getElementsByTagNameNS("*", name)) as XElement[];
const relId = (e: XElement, attr = "id") =>
  e.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", attr)
  || e.getAttributeNS("http://purl.oclc.org/ooxml/officeDocument/relationships", attr);

/** Bir paragrafın metni: çalıştırmalar, satır sonları, alanlar ve Office formülleri (m:t). */
function inline(n: XNode): string {
  let out = "";
  for (const c of kids(n)) {
    if (c.localName === "t") out += c.textContent ?? "";
    else if (c.localName === "br") out += "\n";
    else if (c.localName === "AlternateContent") out += inline(child(c, "Choice") ?? c);
    else if (c.localName === "f" && child(c, "num")) out += `(${inline(child(c, "num")!)})/(${inline(child(c, "den") ?? c)})`;
    else if (c.localName === "sSup") out += `${inline(child(c, "e") ?? c)}^${inline(child(c, "sup") ?? c)}`;
    else if (c.localName === "sSub") out += `${inline(child(c, "e") ?? c)}_${inline(child(c, "sub") ?? c)}`;
    else if (c.localName === "rad") out += `√(${inline(child(c, "e") ?? c)})`;
    else if (!/Pr$/.test(c.localName ?? "")) out += inline(c);
  }
  return out;
}

function paragraphs(body: XElement): string {
  return kids(body)
    .filter((p) => p.localName === "p")
    .map((p) => {
      const text = inline(p).trim();
      const level = Number(child(p, "pPr")?.getAttribute("lvl") ?? 0);
      return text && level > 0 ? `${"  ".repeat(level)}- ${text}` : text;
    })
    .filter(Boolean)
    .join("\n");
}

function table(tbl: XElement): string {
  const rows = kids(tbl)
    .filter((r) => r.localName === "tr")
    .map((r) => kids(r).filter((c) => c.localName === "tc").map((c) => (child(c, "txBody") ? paragraphs(child(c, "txBody")!) : "").replace(/\n/g, " ").replace(/\|/g, "\\|")));
  if (!rows.length) return "";
  const line = (r: string[]) => `| ${r.join(" | ")} |`;
  return [line(rows[0]), line(rows[0].map(() => "---")), ...rows.slice(1).map(line)].join("\n");
}

/** ParsePptx: slaytları sunumdaki sırasıyla metne çevirir; konuşmacı notlarını ayrı etiketler. */
export function parsePptx(buffer: Buffer): Slide[] {
  const files = unpack(buffer);
  const parser = new DOMParser({ onError: (level, msg) => { if (level === "fatalError") throw new Error(msg); } });
  const xml = (path: string): XDocument | null => {
    const f = files[path];
    if (!f) return null;
    try {
      return parser.parseFromString(strFromU8(f), "application/xml");
    } catch {
      throw new AppError(BAD_FILE);
    }
  };
  const rels = (path: string) => {
    const dir = path.slice(0, path.lastIndexOf("/"));
    const doc = xml(`${dir}/_rels/${path.slice(dir.length + 1)}.rels`);
    const map = new Map<string, { type: string; target: string }>();
    for (const r of doc ? all(doc, "Relationship") : []) {
      if (r.getAttribute("TargetMode") === "External") continue;
      const raw = r.getAttribute("Target") ?? "";
      const parts = raw.startsWith("/") ? [] : dir.split("/");
      for (const s of raw.split("/")) {
        if (s === "..") parts.pop();
        else if (s && s !== ".") parts.push(s);
      }
      map.set(r.getAttribute("Id") ?? "", { type: (r.getAttribute("Type") ?? "").split("/").pop() ?? "", target: parts.join("/") });
    }
    return map;
  };

  const pres = xml("ppt/presentation.xml");
  if (!pres) throw new AppError(BAD_FILE);
  const presRels = rels("ppt/presentation.xml");
  const order = all(pres, "sldId").map((s) => presRels.get(relId(s) ?? "")?.target).filter((t): t is string => !!t);

  return order.map((path, i) => {
    const doc = xml(path);
    const slideRels = rels(path);
    const images: SlideImage[] = [];
    let title = "";
    const blocks: string[] = [];

    const walk = (n: XNode) => {
      for (const c of kids(n)) {
        if (c.localName === "AlternateContent") {
          walk(child(c, "Choice") ?? child(c, "Fallback") ?? c);
        } else if (c.localName === "grpSp") {
          walk(c);
        } else if (c.localName === "sp") {
          const ph = all(c, "ph")[0]?.getAttribute("type") ?? "";
          if (["sldNum", "dt", "ftr"].includes(ph)) continue;
          const body = child(c, "txBody");
          const text = body ? paragraphs(body) : "";
          if (!text) continue;
          if (!title && (ph === "title" || ph === "ctrTitle")) title = text.replace(/\n/g, " ");
          else blocks.push(text);
        } else if (c.localName === "pic") {
          const blip = all(c, "blip")[0];
          const target = blip ? slideRels.get(relId(blip, "embed") ?? "")?.target : undefined;
          const mime = target ? IMAGE_MIME[target.split(".").pop()!.toLowerCase()] : undefined;
          if (target && mime && files[target]) images.push({ mime, data: Buffer.from(files[target]) });
        } else if (c.localName === "graphicFrame") {
          const tbl = all(c, "tbl")[0];
          if (tbl) {
            blocks.push(table(tbl));
            continue;
          }
          const dgm = all(c, "relIds")[0];
          const dgmDoc = dgm ? xml(slideRels.get(relId(dgm, "dm") ?? "")?.target ?? "") : null;
          if (dgmDoc) {
            const items = all(dgmDoc, "pt").map((p) => (child(p, "t") ? paragraphs(child(p, "t")!) : "")).filter(Boolean);
            if (items.length) blocks.push(items.map((t) => `- ${t.replace(/\n/g, " ")}`).join("\n"));
            continue;
          }
          const chart = all(c, "chart")[0];
          const chartDoc = chart ? xml(slideRels.get(relId(chart) ?? "")?.target ?? "") : null;
          if (chartDoc) {
            const values = (e: XElement | undefined) => (e ? all(e, "v").map((v) => v.textContent ?? "") : []);
            const lines = all(chartDoc, "ser").slice(0, 12).map((s) => {
              const cats = values(child(s, "cat") ?? child(s, "xVal"));
              const vals = values(child(s, "val") ?? child(s, "yVal"));
              return `${values(child(s, "tx"))[0] ?? "Seri"}: ${vals.slice(0, 40).map((v, k) => (cats[k] ? `${cats[k]} = ${v}` : v)).join(", ")}`;
            });
            if (lines.length) blocks.push(`Grafik verisi:\n${lines.join("\n")}`);
          }
        }
      }
    };
    const tree = doc ? all(doc, "spTree")[0] : undefined;
    if (tree) walk(tree);

    const notesPath = [...slideRels.values()].find((r) => r.type === "notesSlide")?.target;
    const notesDoc = notesPath ? xml(notesPath) : null;
    const notes = notesDoc
      ? all(notesDoc, "sp")
          .filter((s) => all(s, "ph")[0]?.getAttribute("type") === "body")
          .map((s) => (child(s, "txBody") ? paragraphs(child(s, "txBody")!) : ""))
          .filter(Boolean)
          .join("\n")
      : "";
    const text = [title, ...blocks, notes && `Konuşmacı notu: ${notes}`].filter(Boolean).join("\n\n");
    return { page: i + 1, text, images };
  });
}
