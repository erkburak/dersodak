// Tarayıcıda çalışır: fotoğrafları düzgün yönde, okunaklı boyutta JPEG'e çevirir ve tek dosyada toplar.
export type Photo = { id: string; url: string; blob: Blob; width: number; height: number };

/** A4 bir sayfada küçük yazıların okunabilmesi için yeterli; telefon fotoğraflarını ~1 MB'a indirir. */
const MAX_SIDE = 2600;
/** Kısa kenarı bundan küçük fotoğraflarda yazı çoğunlukla okunmaz. */
export const LOW_RES_SIDE = 700;

export async function preparePhoto(file: File): Promise<Photo> {
  // createImageBitmap, telefonun kaydettiği yön bilgisini (EXIF) uygular.
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  const size = { width: canvas.width, height: canvas.height };
  bmp.close();
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("jpeg"))), "image/jpeg", 0.88));
  canvas.width = canvas.height = 0; // iOS'ta tuval belleğini hemen bırakır
  return { id: crypto.randomUUID(), url: URL.createObjectURL(blob), blob, ...size };
}

/** Her fotoğraf bir sayfa olacak şekilde PDF oluşturur; kaynak sayfa numarası fotoğrafın sırasıdır. */
export async function photosToPdf(photos: Photo[]): Promise<Blob> {
  const { PDFDocument } = await import("@cantoo/pdf-lib");
  const pdf = await PDFDocument.create();
  for (const p of photos) {
    const img = await pdf.embedJpg(await p.blob.arrayBuffer());
    const width = 595;
    const height = (width * p.height) / p.width;
    pdf.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
  }
  return new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}
