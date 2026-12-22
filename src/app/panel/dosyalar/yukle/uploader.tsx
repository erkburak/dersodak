"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Camera, FileUp, Images, Loader2, Plus, UploadCloud, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { ACCEPT_ATTR, ACCEPTED_TYPES, isImage, MAX_PHOTOS, PHOTO_ACCEPT, resolveMime, unsupportedMessage } from "@/lib/documents/formats";
import { LOW_RES_SIDE, photosToPdf, preparePhoto, type Photo } from "@/lib/documents/photos";
import { formatBytes } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { FormError, Input, Label } from "@/components/ui/form";
import { registerDocument } from "../actions";

type Busy = null | "hazirlaniyor" | "yukleniyor" | "kaydediliyor";
const BUSY_LABEL = { hazirlaniyor: "Fotoğraflar hazırlanıyor...", yukleniyor: "Yükleniyor...", kaydediliyor: "Analiz başlatılıyor..." };

export function Uploader({ userId, maxMb, cost, photoUnitCost, photosPerUnit }: { userId: string; maxMb: number; cost: number; photoUnitCost: number; photosPerUnit: number }) {
  const router = useRouter();
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [drag, setDrag] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState<string | null>(null);

  // Sayfadan çıkınca önizleme adresleri bellekte kalmasın.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  async function addPhotos(files: File[]) {
    if (!files.length) return;
    setError(null);
    setFile(null);
    setAdding(true);
    const room = MAX_PHOTOS - photos.length;
    const problems: string[] = [];
    if (files.length > room) problems.push(`Tek seferde en fazla ${MAX_PHOTOS} fotoğraf ekleyebilirsin; fazlası alınmadı.`);
    // Telefonda belleği zorlamamak için fotoğraflar sırayla işlenir.
    for (const f of files.slice(0, room)) {
      try {
        const photo = await preparePhoto(f);
        urls.current.push(photo.url);
        setPhotos((list) => [...list, photo]);
      } catch {
        problems.push(/\.hei[cf]$/i.test(f.name) ? unsupportedMessage(f.name) : `"${f.name}" açılamadı. Başka bir fotoğraf dene.`);
      }
    }
    setAdding(false);
    if (problems.length) setError(problems.join(" "));
  }

  function pickFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    const mime = resolveMime(f.name, f.type);
    if (!mime) return setError(unsupportedMessage(f.name));
    if (isImage(mime)) return void addPhotos([f]);
    if (f.size > maxMb * 1024 * 1024) return setError(`Dosya en fazla ${maxMb} MB olabilir.`);
    setPhotos([]);
    setFile(f);
  }

  function drop(list: File[]) {
    if (busy || adding || !list.length) return;
    const images = list.filter((f) => /^image\//.test(f.type) || /\.hei[cf]$/i.test(f.name));
    if (images.length === list.length) return void addPhotos(images);
    if (list.length > 1) return setError("Fotoğrafları birlikte, belgeleri ise tek tek ekleyebilirsin.");
    pickFile(list[0]);
  }

  function move(i: number, by: number) {
    setPhotos((list) => {
      const next = [...list];
      [next[i], next[i + by]] = [next[i + by], next[i]];
      return next;
    });
  }

  async function upload() {
    setError(null);
    let body: Blob;
    let mime: string;
    let fileName: string;
    if (photos.length) {
      setBusy("hazirlaniyor");
      try {
        body = await photosToPdf(photos);
      } catch {
        setBusy(null);
        return setError("Fotoğraflar hazırlanamadı. Daha az fotoğrafla tekrar dene.");
      }
      if (body.size > maxMb * 1024 * 1024) {
        setBusy(null);
        return setError(`Fotoğrafların toplamı ${maxMb} MB sınırını aşıyor. Birkaçını çıkarıp ayrı yükle.`);
      }
      mime = "application/pdf";
      fileName = `${photos.length} fotoğraf.pdf`;
    } else if (file) {
      body = file;
      mime = resolveMime(file.name, file.type)!;
      fileName = file.name;
    } else return;

    setBusy("yukleniyor");
    const path = `${userId}/${crypto.randomUUID()}${ACCEPTED_TYPES[mime].ext[0]}`;
    const { error: upErr } = await createClient().storage.from("belgeler").upload(path, body, { contentType: mime, upsert: false });
    if (upErr) {
      setBusy(null);
      return setError("Yüklenemedi. Bağlantını kontrol edip tekrar dene.");
    }
    setBusy("kaydediliyor");
    const today = new Date().toLocaleDateString("tr-TR", { day: "numeric", month: "long" });
    const res = await registerDocument({ path, fileName, mime, size: body.size, ...(photos.length ? { photoTitle: title.trim() || `${today} notlarım` } : {}) });
    if (res.ok || res.id) {
      // Analiz başlatılamasa bile kaynak kaydedildi; hata kaynak sayfasında gösterilir ve oradan tekrar denenir.
      router.push(`/panel/dosyalar/${res.id}`);
    } else {
      setBusy(null);
      setError(res.error);
    }
  }

  const readCost = Math.ceil(photos.length / photosPerUnit) * photoUnitCost;
  const lowRes = photos.flatMap((p, i) => (Math.min(p.width, p.height) < LOW_RES_SIDE ? [i + 1] : []));
  const locked = !!busy || adding;
  // Birden çok fotoğraf sırayla işlenirken öneri bir anlığına görünüp kaybolmasın.
  const single = photos.length === 1 && !locked;

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); drop([...e.dataTransfer.files]); }}
    >
      <input ref={camera} type="file" accept={PHOTO_ACCEPT} capture="environment" className="hidden" onChange={(e) => { void addPhotos([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={gallery} type="file" accept={PHOTO_ACCEPT} multiple className="hidden" onChange={(e) => { void addPhotos([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={fileInput} type="file" accept={ACCEPT_ATTR} className="hidden" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />

      {photos.length === 0 && !file && (
        <div className={`grid gap-4 rounded-3xl transition md:grid-cols-[1.25fr_1fr] ${drag ? "ring-4 ring-brand-300" : ""}`}>
          <section className="flex flex-col rounded-3xl bg-[#fff3b0] p-6">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-white text-amber-700"><Camera className="size-7" /></span>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight">Fotoğraf çek veya seç</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-ink/75">Defter, kitap sayfası, tahta, test, fotokopi. Yazıyı okur, sorulara ve nota dönüştürürüz. {MAX_PHOTOS} fotoğrafa kadar birlikte ekleyebilirsin.</p>
            <div className="mt-auto flex flex-wrap gap-2 pt-5">
              <Button type="button" size="lg" className="hidden flex-1 whitespace-nowrap pointer-coarse:inline-flex" disabled={adding} onClick={() => camera.current?.click()}><Camera className="size-4" /> Fotoğraf çek</Button>
              <Button type="button" size="lg" variant="secondary" className="flex-1 whitespace-nowrap" disabled={adding} onClick={() => gallery.current?.click()}>{adding ? <Loader2 className="size-4 animate-spin" /> : <Images className="size-4" />} Fotoğraf seç</Button>
            </div>
          </section>
          <section className="flex flex-col rounded-3xl border border-line bg-white p-6">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600"><UploadCloud className="size-7" /></span>
            <h2 className="mt-4 text-xl font-extrabold tracking-tight">Dosya yükle</h2>
            <p className="mt-1.5 text-[15px] leading-relaxed text-slate-600">PDF, PowerPoint, Word ya da metin dosyası. En fazla {maxMb} MB.</p>
            <div className="mt-auto pt-5"><Button type="button" size="lg" variant="secondary" className="w-full" disabled={adding} onClick={() => fileInput.current?.click()}><FileUp className="size-4" /> Dosya seç</Button></div>
          </section>
        </div>
      )}

      {photos.length > 0 && (
        <section className={`rounded-3xl border border-line bg-white p-4 sm:p-6 ${drag ? "ring-4 ring-brand-300" : ""}`}>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-lg font-extrabold tracking-tight">{photos.length} fotoğraf</h2>
            <p className="text-sm text-slate-500">Sayfa sırasına göre diz</p>
          </div>
          <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {photos.map((p, i) => (
              <li key={p.id} className="overflow-hidden rounded-2xl border border-line bg-surface">
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element -- yerel önizleme */}
                  <img src={p.url} alt={`${i + 1}. fotoğraf`} className="aspect-[3/4] w-full object-cover" />
                  <span className="absolute left-2 top-2 flex size-7 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">{i + 1}</span>
                  <button type="button" disabled={locked} onClick={() => setPhotos((l) => l.filter((x) => x.id !== p.id))} className="absolute right-1 top-1 flex size-10 items-center justify-center" aria-label={`${i + 1}. fotoğrafı kaldır`}><span className="flex size-7 items-center justify-center rounded-full bg-white/95 text-slate-700 shadow"><X className="size-4" /></span></button>
                </div>
                {photos.length > 1 && (
                  <div className="flex justify-between">
                    <button type="button" disabled={locked || i === 0} onClick={() => move(i, -1)} className="flex size-10 items-center justify-center text-slate-600 disabled:opacity-25" aria-label={`${i + 1}. fotoğrafı öne al`}><ArrowLeft className="size-4" /></button>
                    <button type="button" disabled={locked || i === photos.length - 1} onClick={() => move(i, 1)} className="flex size-10 items-center justify-center text-slate-600 disabled:opacity-25" aria-label={`${i + 1}. fotoğrafı sona al`}><ArrowRight className="size-4" /></button>
                  </div>
                )}
              </li>
            ))}
          </ol>
          {photos.length < MAX_PHOTOS && (
            <div className={single ? "mt-4 rounded-2xl bg-[#fff3b0] p-4 sm:p-5" : "mt-4"}>
              {single && (
                <div role="status" className="mb-4">
                  <p className="font-extrabold tracking-tight">Tek fotoğrafla da olur, daha fazlasıyla daha iyi çalışır</p>
                  <p className="mt-1 text-sm leading-relaxed text-ink/75">
                    Konunun diğer sayfalarını da ekle: sorular daha çeşitli, notların daha eksiksiz olur. {MAX_PHOTOS} fotoğrafa kadar ekleyebilirsin
                    {photosPerUnit > 1 ? `; ilk ${photosPerUnit} fotoğrafta kredi değişmez.` : "."}
                  </p>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="secondary" className="hidden pointer-coarse:inline-flex" disabled={locked} onClick={() => camera.current?.click()}><Camera className="size-4" /> Bir tane daha çek</Button>
                <Button type="button" variant="secondary" disabled={locked} onClick={() => gallery.current?.click()}>{adding ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />} Fotoğraf ekle</Button>
              </div>
            </div>
          )}
          {lowRes.length > 0 && <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">{lowRes.join(", ")}. fotoğraf düşük çözünürlüklü; yazılar tam okunmayabilir. Mümkünse daha yakından çek.</p>}
          <div className="mt-5">
            <Label htmlFor="konu">Konu adı <span className="font-normal text-slate-500">(isteğe bağlı)</span></Label>
            <Input id="konu" value={title} maxLength={120} disabled={!!busy} onChange={(e) => setTitle(e.target.value)} placeholder="Örneğin: Hücre bölünmesi" className="!text-base sm:!text-sm" />
          </div>
        </section>
      )}

      {file && (
        <div className="flex items-center gap-3 rounded-2xl border border-line bg-white p-4">
          <span className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600"><FileUp className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{file.name}</p>
            <p className="text-xs text-slate-500">{formatBytes(file.size)}</p>
          </div>
          {!busy && <button type="button" onClick={() => setFile(null)} className="flex size-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100" aria-label="Dosyayı kaldır"><X className="size-4" /></button>}
        </div>
      )}

      {error && <div className="mt-4"><FormError message={error} /></div>}

      {(photos.length > 0 || file) && (
        <>
          <Button type="button" size="lg" className="mt-4 w-full" disabled={locked} onClick={upload}>
            {busy ? <><Loader2 className="size-4 animate-spin" /> {BUSY_LABEL[busy]}</> : photos.length ? `Oku ve analiz et · ${cost + readCost} kredi` : `Yükle ve analiz et · ${cost} kredi`}
          </Button>
          {file && <p className="mt-3 text-center text-sm text-slate-500">Taranmış sayfalar varsa ek maliyeti başlamadan önce sana sorarız.</p>}
        </>
      )}
      <p className="mt-4 text-center text-sm text-slate-500">Yüklediklerin yalnızca sana özeldir. Analiz başarısız olursa kredin iade edilir.</p>
    </div>
  );
}
