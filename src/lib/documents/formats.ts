// İstemci ve sunucu tarafından paylaşılan desteklenen biçimler
export const ACCEPTED_TYPES: Record<string, { label: string; ext: string[] }> = {
  "application/pdf": { label: "PDF", ext: [".pdf"] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { label: "DOCX", ext: [".docx"] },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": { label: "PPTX", ext: [".pptx"] },
  "text/plain": { label: "TXT", ext: [".txt"] },
  "text/markdown": { label: "Markdown", ext: [".md"] },
  "image/png": { label: "PNG", ext: [".png"] },
  "image/jpeg": { label: "JPG", ext: [".jpg", ".jpeg"] },
  "image/webp": { label: "WEBP", ext: [".webp"] },
};

export const ACCEPT_ATTR = Object.entries(ACCEPTED_TYPES)
  .flatMap(([mime, v]) => [mime, ...v.ext])
  .join(",");

export function resolveMime(fileName: string, mime: string): string | null {
  if (ACCEPTED_TYPES[mime]) return mime;
  const lower = fileName.toLowerCase();
  for (const [m, v] of Object.entries(ACCEPTED_TYPES)) if (v.ext.some((e) => lower.endsWith(e))) return m;
  return null;
}

export const FORMAT_LIST = Object.values(ACCEPTED_TYPES).map((t) => t.label).join(", ");

/** Eski ikili Office biçimleri okunamaz; kullanıcıya nasıl dönüştüreceğini söyleriz. */
export function unsupportedMessage(fileName: string): string {
  if (/\.ppt$/i.test(fileName)) return "Eski .ppt biçimi desteklenmiyor. PowerPoint'te Farklı Kaydet ile .pptx yapıp tekrar yükle.";
  if (/\.doc$/i.test(fileName)) return "Eski .doc biçimi desteklenmiyor. Word'de Farklı Kaydet ile .docx yapıp tekrar yükle.";
  if (/\.hei[cf]$/i.test(fileName)) return "Bu fotoğraf HEIC biçiminde ve bu tarayıcıda açılamıyor. JPG olarak kaydedip tekrar ekle ya da telefonundan yükle.";
  return `Bu dosya biçimi desteklenmiyor. ${FORMAT_LIST} yükleyebilirsin.`;
}

export const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** Tek seferde eklenebilecek fotoğraf sayısı. */
export const MAX_PHOTOS = 20;

/** Fotoğraf seçicinin kabul ettiği biçimler (iPhone, HEIC fotoğrafları bu listeyle JPG olarak verir). */
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp";

export const isImage = (mime: string) => mime.startsWith("image/");
