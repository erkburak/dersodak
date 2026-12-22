import type { MetadataRoute } from "next";
import { EXAMS, FEATURES } from "@/lib/content/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const now = new Date();
  return [
    { url: `${base}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/ozellikler`, lastModified: now, priority: 0.8 },
    ...FEATURES.map((f) => ({ url: `${base}/ozellikler/${f.slug}`, lastModified: now, priority: f.status === "hazir" ? 0.8 : 0.5 })),
    { url: `${base}/sinavlar`, lastModified: now, priority: 0.8 },
    ...EXAMS.map((e) => ({ url: `${base}/sinavlar/${e.slug}`, lastModified: now, priority: 0.8 })),
    { url: `${base}/universite/vize-final`, lastModified: now, priority: 0.7 },
    { url: `${base}/gizlilik`, lastModified: now, priority: 0.2 },
    { url: `${base}/kvkk`, lastModified: now, priority: 0.2 },
    { url: `${base}/kullanim-kosullari`, lastModified: now, priority: 0.2 },
  ];
}
