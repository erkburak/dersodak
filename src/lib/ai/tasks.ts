export const TASKS = {
  belge_analizi: "PDF özetleme ve analiz",
  ders_notu: "Detaylı ders notu",
  quiz: "Quiz oluşturma",
  quiz_dogrulama: "Quiz doğrulama",
  flashcard: "Bilgi kartı",
  ogretmen: "AI öğretmen",
  pdf_soru_cevap: "PDF soru-cevap",
  ocr: "Görsel / taranmış belge okuma",
  embedding: "Embedding (anlamsal arama)",
  podcast_metni: "Podcast metni",
  podcast_ses: "Podcast seslendirme",
  youtube_analizi: "YouTube video dökümü",
  kitapcik: "Çalışma kitapçığı",
} as const;

export type TaskKey = keyof typeof TASKS;
export const TASK_KEYS = Object.keys(TASKS) as TaskKey[];
