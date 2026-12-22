// Pazarlama ve SEO içerikleri. Durum alanı dürüst olmalı: henüz çalışmayan özellik "yakinda".
export type FeatureStatus = "hazir" | "yakinda";

export type Feature = {
  slug: string;
  icon: "camera" | "file" | "teacher" | "cards" | "quiz" | "video" | "audio" | "trophy" | "chart";
  title: string;
  short: string;
  status: FeatureStatus;
  seoTitle: string;
  seoDescription: string;
  intro: string;
  steps: string[];
  benefits: { title: string; text: string }[];
  example?: { input: string; output: string[] };
};

export const FEATURES: Feature[] = [
  {
    slug: "fotograftan-soru-olusturma",
    icon: "camera",
    title: "Fotoğrafını çek, soruya dönüştür.",
    short: "Defter, kitap, tahta ya da test fotoğrafındaki yazıyı okur; quiz, bilgi kartı ve ders notu hazırlar.",
    status: "hazir",
    seoTitle: "Fotoğraftan soru oluşturma — Not fotoğrafından test ve özet çıkar",
    seoDescription: "Defterinin veya kitabının fotoğrafını çek; yapay zekâ yazıyı okusun, quiz, bilgi kartı, ders notu ve özet hazırlasın. El yazısı, tablo ve formüller de okunur. PDF gerekmez.",
    intro:
      "Notların defterde, hocanın anlattıkları tahtada, sorular fotokopide mi? PDF'e çevirmene gerek yok. Telefonunla fotoğrafını çek; Dersodak yazıları, tabloları, formülleri ve şekillerdeki etiketleri okuyup düz metne çevirir. Sonra aynı fotoğraflardan quiz, bilgi kartı, ders notu, çalışma kitapçığı ve podcast oluşturabilir, AI öğretmenine soru sorabilirsin.",
    steps: ["Fotoğraf çek ya da galerinden seç; 20 fotoğrafa kadar birlikte ekleyip sıraya diz.", "Her fotoğraf ayrı ayrı okunur, konular çıkarılır.", "Quiz, bilgi kartı, ders notu ya da istediğin başka bir materyali oluştur."],
    benefits: [
      { title: "El yazısı da olur", text: "Okunaklı el yazısını, basılı sayfaları, tabloları ve formülleri okur. Yan çekilmiş fotoğrafları da anlar." },
      { title: "Tahmin etmez, söyler", text: "Okunamayan kelimeyi uydurmaz. Bir fotoğraf tam okunamadıysa hangisi olduğunu gösterir." },
      { title: "Ne okuduğunu gör", text: "Fotoğraftan okunan metni açıp kontrol edebilirsin; her bilginin yanında kaçıncı fotoğraftan geldiği yazar." },
      { title: "Hepsi tek kaynakta", text: "Bir konunun bütün sayfalarını birlikte ekle, sorular hepsinden gelsin." },
    ],
    example: {
      input: "Hücre bölünmesi: 2 sayfa defter notu ve 1 kitap sayfası fotoğrafı",
      output: ["Mitoz ve mayoz karşılaştırmasından çoktan seçmeli sorular", "\"Krossing-over nedir?\" gibi bilgi kartları", "Hangi bilginin kaçıncı fotoğraftan geldiği yazan ders notu [s. 2]"],
    },
  },
  {
    slug: "pdf-ozetleme",
    icon: "file",
    title: "PDF'ini akıllı çalışma materyaline dönüştür.",
    short: "PDF, slayt veya Word dosyanı yükle; özet, konu başlıkları ve ders notu hazır olsun.",
    status: "hazir",
    seoTitle: "PDF özetleme — Yapay zekâ ile ders notu çıkar",
    seoDescription: "PDF, PowerPoint ve Word dosyalarını yapay zekâ ile özetle. Taranmış PDF'ler de okunur. Konu başlıkları, sayfa referanslı ders notu ve sınav odaklı özet tek tıkla hazır.",
    intro:
      "Uzun bir PDF'i baştan sona okumadan neyin önemli olduğunu görmek ister misin? Dersodak belgeni sayfa sayfa okur, konu başlıklarını çıkarır ve seçtiğin seviyede ders notu hazırlar. Her bilginin yanında kaynak sayfası yazar; böylece emin olmak istediğin noktada doğrudan PDF'ine dönebilirsin.",
    steps: ["PDF, PowerPoint, Word, metin dosyası veya görsel yükle.", "Belgen sayfa yapısı korunarak analiz edilir, konular çıkarılır.", "Hızlı özet, standart not veya detaylı konu anlatımını seç."],
    benefits: [
      { title: "Kaynağa sadık", text: "Notlar yalnızca belgendeki bilgiye dayanır. Kaynak dışı ek bilgi verilirse ayrı bir kutuda açıkça etiketlenir." },
      { title: "Sayfa referansı", text: "Her önemli bilginin yanında [s. 4] gibi kaynak sayfası bulunur." },
      { title: "Uzun belgeler", text: "Yüzlerce sayfalık belgeler bölümlere ayrılarak işlenir; hiçbir kısım sessizce kesilmez." },
    ],
    example: {
      input: "Hücre bölünmesi — 18 sayfalık biyoloji notu",
      output: ["Mitoz ve mayozun evreleri karşılaştırmalı tablo", "Sık karıştırılan noktalar: kromozom ve kromatit sayısı", "Sınavda dikkat: krossing-over hangi evrede? [s. 9]"],
    },
  },
  {
    slug: "yapay-zeka-ogretmen",
    icon: "teacher",
    title: "Yapay zekâ öğretmeninle konuları öğren.",
    short: "Fotoğrafını, dosyanı ya da videonu bilen bir öğretmen: anlatır, soru sorar, eksiklerini bulur.",
    status: "hazir",
    seoTitle: "AI öğretmen — Kendi notlarınla çalışan yapay zekâ öğretmeni",
    seoDescription: "Yüklediğin fotoğraf, PDF ve videolar üzerinden ders anlatan, soru sorarak öğreten ve eksiklerini bulan yapay zekâ öğretmeni. Cevaplarda kaynak sayfası gösterilir.",
    intro:
      "Genel amaçlı bir sohbet botu değil: AI öğretmenin, senin yüklediğin belgeyi okuyarak ders anlatır. Anlamadığın yeri sorduğunda cevabını kaynağındaki ilgili sayfalara dayandırır ve sayfa numarasını gösterir. Kaynakta olmayan bir bilgi verdiğinde bunu açıkça belirtir.",
    steps: ["Bir belge seç ya da serbest sohbet başlat.", "Çalışma modunu seç: Bana anlat, Soru sorarak öğret, Sınava hazırla...", "Sorularını sor; cevaplardaki sayfa etiketleriyle kaynağa dön."],
    benefits: [
      { title: "Altı çalışma modu", text: "Bana anlat, soru sorarak öğret, sınava hazırla, eksiklerimi bul, örneklerle açıkla ve hızlı tekrar." },
      { title: "Kaynak gösterir", text: "Cevaplar yüklediğin belgedeki ilgili bölümlere dayanır ve sayfa numarası içerir." },
      { title: "Seni tanır", text: "Sana adınla hitap eder, hazırlandığın sınava göre anlatır." },
    ],
  },
  {
    slug: "flashcard-olusturma",
    icon: "cards",
    title: "Bilgi kartlarıyla bilgilerini kalıcı hâle getir.",
    short: "Fotoğrafından, dosyandan ya da videondan otomatik kartlar; aralıklı tekrarla doğru zamanda karşına çıkar.",
    status: "hazir",
    seoTitle: "PDF'den flashcard oluşturma — Aralıklı tekrarlı bilgi kartları",
    seoDescription: "Ders notlarından otomatik flashcard oluştur. Öğrenmedim, zorlandım, öğrendim butonlarıyla aralıklı tekrar algoritması kartları doğru zamanda gösterir.",
    intro:
      "Ezberlemen gereken tanımları, formülleri ve tarihleri kartlara dökmek saatler sürer. Dersodak bunu belgenden senin için yapar. Kartları çalışırken verdiğin cevaplara göre aralıklı tekrar algoritması zorlandığın kartları daha sık, öğrendiklerini daha seyrek gösterir.",
    steps: ["Belgenden kaç kart istediğini seç.", "Kartları incele, düzenle, favorilere ekle.", "Her gün sana ayrılan tekrar kartlarını çalış."],
    benefits: [
      { title: "Aralıklı tekrar", text: "SM-2 tabanlı algoritma her kartın bir sonraki tekrar zamanını hesaplar." },
      { title: "Kaynak sayfası", text: "Her kartın hangi sayfadan geldiği bellidir." },
      { title: "Yazdır / PDF", text: "Kart setini yazdırılabilir PDF olarak dışa aktar." },
    ],
  },
  {
    slug: "pdf-den-quiz-olusturma",
    icon: "quiz",
    title: "Fotoğraflarından ve PDF'lerinden quiz, deneme sınavı oluştur.",
    short: "Çoktan seçmeli, doğru/yanlış, boşluk doldurma ve açık uçlu sorular; açıklamalı sonuçlar.",
    status: "hazir",
    seoTitle: "PDF'den test oluşturma — Ders notlarından quiz ve deneme sınavı",
    seoDescription: "PDF, ders notu ve fotoğraflardan çoktan seçmeli, doğru/yanlış, boşluk doldurma ve açık uçlu sorular üret. Süreli deneme sınavı, konu bazlı sonuç ve açıklamalı çözümler.",
    intro:
      "Okuduğunu gerçekten anladın mı? Belgenden üretilen sorularla test et. Her soru tek doğru cevaplı olacak şekilde kontrol edilir, açıklaması ve kaynak sayfası vardır. Sınav sonunda konu bazında nerede güçlü, nerede eksik olduğunu görürsün.",
    steps: ["Soru sayısını, zorluğu, soru tiplerini ve süreyi seç.", "Quizi çöz; soruları işaretle, ileri geri git.", "Sonuç ekranında yanlışlarının açıklamalarını ve tekrar önerilerini gör."],
    benefits: [
      { title: "Doğrulanmış sorular", text: "Her soru biçim, tek doğru cevap ve kaynak tutarlılığı kontrolünden geçer." },
      { title: "Deneme modu", text: "Süreli, gerçek sınav hissi veren deneme sınavları." },
      { title: "Konu bazlı analiz", text: "Hangi konuda kaç doğru yaptığını ve neyi tekrar etmen gerektiğini gösterir." },
    ],
  },
  {
    slug: "youtube-video-ozetleme",
    icon: "video",
    title: "YouTube videolarından konu özeti çıkar.",
    short: "Herkese açık ders videolarını özet, not, kart, quiz ve podcaste dönüştür.",
    status: "hazir",
    seoTitle: "YouTube video özetleme — Ders videolarından not çıkar",
    seoDescription: "Herkese açık ders videolarından zaman damgalı döküm, konu özeti, ders notu, bilgi kartı, quiz ve podcast oluştur.",
    intro:
      "Herkese açık bir YouTube ders videosunun bağlantısını ekle. Video indirilmeden yapay zekâyla yazıya dökülür ve zaman damgalı bölümlere ayrılır; ardından özet, ders notu, bilgi kartı, quiz, çalışma kitapçığı ve podcast oluşturabilirsin. Özel, yaş kısıtlamalı veya erişilemeyen videolarda nedenini açıkça gösteririz.",
    steps: ["Video bağlantısını ekle.", "Video yazıya dökülür ve bölümlere ayrılır.", "Zaman damgalı özetten istediğin çalışma materyalini oluştur."],
    benefits: [
      { title: "Zaman damgaları", text: "Her bölüm videodaki ilgili ana bağlantı verir." },
      { title: "Şeffaflık", text: "Altyazısı olmayan veya erişimi kısıtlı videolarda nedenini açıkça gösterir." },
    ],
  },
  {
    slug: "podcast-sesli-ders",
    icon: "audio",
    title: "Podcast ve sesli derslerle dinleyerek çalış.",
    short: "Notlarını yolda, sporda dinleyebileceğin sesli derslere dönüştür.",
    status: "hazir",
    seoTitle: "Sesli ders ve podcast — Notlarını dinleyerek çalış",
    seoDescription: "Fotoğraf, PDF, ders notu ve videolarından kısa sesli özet, detaylı ders, öğretmen-öğrenci sohbeti, soru-cevap ve hızlı tekrar formatında podcast oluştur.",
    intro:
      "Belgenden ya da videondan beş formatta sesli ders oluştur: kısa sesli özet, detaylı ders anlatımı, öğretmen-öğrenci sohbeti, soru-cevap ve hızlı tekrar. Yapay zekâ önce kaynağına dayanan bir senaryo yazar, sonra yapay zekâ sesleriyle seslendirir. Oynatıcıda hız ayarı, 10 saniye ileri/geri, bölümler ve kaldığın yerden devam var; dinlediğin süre çalışma süreni ekler.",
    steps: ["Belgeni ve formatı seç.", "Sesli ders metni hazırlanır ve seslendirilir.", "Dilediğin yerde dinle, kaldığın yerden devam et."],
    benefits: [
      { title: "Beş format", text: "Kısa özet, detaylı ders, sohbet, soru-cevap, hızlı tekrar." },
      { title: "Akıllı oynatıcı", text: "10 saniye ileri/geri, hız ayarı ve bölümler." },
    ],
  },
  {
    slug: "arkadaslarla-yarisma",
    icon: "trophy",
    title: "Arkadaşlarınla yarış ve birlikte öğren.",
    short: "Bire bir meydan okumalar, haftalık ligler ve rozetler.",
    status: "hazir",
    seoTitle: "Arkadaşlarla yarışma — Birlikte çalış, ligde yüksel",
    seoDescription: "Arkadaşlarına aynı sorularla meydan oku, haftalık liglerde Bronzdan Elmasa yüksel, rozet topla.",
    intro:
      "Arkadaşını kullanıcı koduyla ekle ve aynı soru havuzundan adil bire bir yarışlar gönder. Quiz, kart tekrarı ve günlük hedeflerden kazandığın puanlarla haftalık ligde Bronzdan Elmasa yüksel, rozet topla. Puanlar yalnızca gerçek öğrenme aktivitelerinden gelir; ödeme yapmak puan kazandırmaz ve sonuçlar sunucuda doğrulanır. Çalışma grupları yakında.",
    steps: ["Arkadaşını kullanıcı koduyla ekle.", "Konu, soru sayısı ve süre seçip meydan oku.", "Haftalık ligde Bronzdan Elmasa yüksel."],
    benefits: [
      { title: "Adil yarış", text: "İki taraf aynı soruları çözer; sonuçlar sunucuda hesaplanır." },
      { title: "Gizlilik", text: "Profilini kimlerin göreceğini sen seçersin." },
    ],
  },
  {
    slug: "ilerleme-takibi",
    icon: "chart",
    title: "Gelişimini grafiklerle takip et.",
    short: "Çalışma süresi, seri, çözülen soru, öğrenilen kart ve konu bazlı başarı.",
    status: "hazir",
    seoTitle: "Ders çalışma takibi — Gelişimini grafiklerle izle",
    seoDescription: "Günlük çalışma süresi, çalışma serisi, quiz başarı oranı ve konu bazlı güçlü/zayıf alanlar. Yapay zekâ destekli ders çalışma uygulaması Dersodak.",
    intro:
      "Ne kadar çalıştığını değil, ne kadar öğrendiğini gör. Dersodak çalışma süreni, serini, çözdüğün soruları ve kart tekrarlarını kaydeder; quiz sonuçlarından konu bazında güçlü ve geliştirmen gereken alanları çıkarır.",
    steps: ["Çalıştıkça veriler otomatik kaydedilir.", "Panelde günlük hedef ve haftalık grafiğini gör.", "Geliştirmen gereken konular için önerileri takip et."],
    benefits: [
      { title: "Gerçek veri", text: "Tüm göstergeler senin çalışma kayıtlarından hesaplanır; tahmini sayı yoktur." },
      { title: "Günlük hedef", text: "Onboarding'de belirlediğin hedefe ne kadar yaklaştığını gösterir." },
    ],
  },
];

export type ExamPage = {
  slug: string;
  name: string;
  fullName: string;
  seoTitle: string;
  seoDescription: string;
  intro: string;
  subjects: string[];
  tips: string[];
};

export const EXAMS: ExamPage[] = [
  {
    slug: "tyt",
    name: "TYT",
    fullName: "Temel Yeterlilik Testi",
    seoTitle: "TYT çalışma uygulaması — Notlarından TYT soruları üret",
    seoDescription: "TYT Türkçe, Matematik, Fen ve Sosyal notlarından yapay zekâ ile soru, bilgi kartı ve ders notu oluştur. Kaynağına dayanan AI öğretmenle TYT'ye hazırlan.",
    intro: "TYT'de başarı, geniş bir müfredatı düzenli tekrar etmekten geçer. Kendi ders notlarını ve konu anlatımlarını yükle; her konudan TYT tarzı sorular, kısa tekrar notları ve bilgi kartları oluştur.",
    subjects: ["Türkçe", "Matematik", "Tarih", "Coğrafya", "Felsefe", "Din Kültürü", "Fizik", "Kimya", "Biyoloji"],
    tips: ["Paragraf ve problem konularında quiz moduyla süre tutarak çalış.", "Formül ve kavramları bilgi kartlarına dök, her gün tekrar et.", "Yanlış yaptığın konuları AI öğretmene 'Eksiklerimi bul' moduyla sor."],
  },
  {
    slug: "ayt",
    name: "AYT",
    fullName: "Alan Yeterlilik Testleri",
    seoTitle: "AYT çalışma uygulaması — Alan derslerinden quiz ve not",
    seoDescription: "AYT Matematik, Fizik, Kimya, Biyoloji, Edebiyat, Tarih ve Coğrafya notlarından yapay zekâ ile detaylı ders notu, soru ve bilgi kartı oluştur.",
    intro: "AYT, konu derinliği ister. Detaylı konu anlatımı seviyesinde ders notları ve zorluk seçebildiğin quizlerle alan derslerini derinlemesine çalış.",
    subjects: ["Matematik", "Fizik", "Kimya", "Biyoloji", "Türk Dili ve Edebiyatı", "Tarih", "Coğrafya", "Felsefe Grubu"],
    tips: ["Zor seviyede quizlerle konuyu sına.", "Detaylı konu anlatımı notlarını sınav öncesi hızlı özete çevir.", "Edebiyat dönemleri ve eserleri bilgi kartlarıyla kalıcı olur."],
  },
  {
    slug: "yds",
    name: "YDS",
    fullName: "Yabancı Dil Bilgisi Seviye Tespit Sınavı",
    seoTitle: "YDS çalışma uygulaması — Kelime kartları ve okuma soruları",
    seoDescription: "YDS için kelime bilgi kartları, gramer quizleri ve okuma parçası soruları oluştur. Kendi kaynaklarınla aralıklı tekrar yap.",
    intro: "YDS'de kelime bilgisi ve okuma hızı belirleyicidir. Kelime listelerini bilgi kartlarına dönüştür, okuma parçalarından soru üret ve gramer konularını AI öğretmenle Türkçe açıklamalarla çalış.",
    subjects: ["Grammar", "Vocabulary", "Reading", "Cloze Test", "Sentence Completion"],
    tips: ["Kelime listelerini her gün aralıklı tekrarla çalış.", "Okuma parçalarından çoktan seçmeli soru üret.", "Gramer konularını 'Örneklerle açıkla' moduyla çalış."],
  },
  {
    slug: "yokdil",
    name: "YÖKDİL",
    fullName: "Yükseköğretim Kurumları Yabancı Dil Sınavı",
    seoTitle: "YÖKDİL çalışma uygulaması — Alanına göre kelime ve okuma",
    seoDescription: "YÖKDİL Sosyal, Fen ve Sağlık alanları için akademik metinlerden kelime kartları ve okuma soruları oluştur.",
    intro: "YÖKDİL'de alanına özgü akademik metinlerle çalışmak fark yaratır. Kendi alanındaki makaleleri yükle, akademik kelimeleri kartlara dök ve okuma soruları üret.",
    subjects: ["Grammar", "Vocabulary", "Reading"],
    tips: ["Alanına ait makalelerden kelime kartı üret.", "Çeviri ve paragraf sorularını quiz moduyla çöz."],
  },
  {
    slug: "kpss",
    name: "KPSS",
    fullName: "Kamu Personel Seçme Sınavı",
    seoTitle: "KPSS çalışma uygulaması — Genel Kültür ve Genel Yetenek",
    seoDescription: "KPSS Tarih, Coğrafya, Vatandaşlık ve Genel Yetenek notlarından yapay zekâ ile soru, bilgi kartı ve tekrar notu oluştur.",
    intro: "KPSS'de bilgi yoğunluğu yüksektir: tarihler, maddeler, coğrafi bilgiler. Notlarını yükle; tarih ve kavramları bilgi kartlarına, konuları KPSS tarzı sorulara dönüştür.",
    subjects: ["Genel Yetenek", "Genel Kültür", "Tarih", "Coğrafya", "Vatandaşlık"],
    tips: ["Tarih ve vatandaşlık bilgilerini kart setleriyle çalış.", "Her konu sonrası 20 soruluk quiz çöz.", "Haftalık deneme modunu süreli kullan."],
  },
  {
    slug: "ales",
    name: "ALES",
    fullName: "Akademik Personel ve Lisansüstü Eğitimi Giriş Sınavı",
    seoTitle: "ALES çalışma uygulaması — Sayısal ve sözel hazırlık",
    seoDescription: "ALES sayısal ve sözel konu notlarından yapay zekâ destekli soru ve çalışma materyali oluştur.",
    intro: "ALES, mantık ve muhakeme ağırlıklıdır. Konu anlatımlarından soru üret, AI öğretmenle çözüm yollarını adım adım çalış.",
    subjects: ["Sayısal", "Sözel"],
    tips: ["'Soru sorarak öğret' moduyla çözüm stratejini geliştir.", "Süreli quizlerle hız kazan."],
  },
  {
    slug: "dgs",
    name: "DGS",
    fullName: "Dikey Geçiş Sınavı",
    seoTitle: "DGS çalışma uygulaması — Notlarından soru üret",
    seoDescription: "DGS sayısal ve sözel konu anlatımlarından yapay zekâ ile quiz, bilgi kartı ve ders notu oluştur.",
    intro: "DGS'ye hazırlanırken önlisans dersleri ile sınav hazırlığını dengelemek gerekir. Kısa sürede etkili tekrar için hızlı özet notları ve quizler kullan.",
    subjects: ["Sayısal", "Sözel"],
    tips: ["Hızlı özet seviyesinde notlarla tekrar yap.", "Zayıf konular için günlük kısa quizler çöz."],
  },
  {
    slug: "lgs",
    name: "LGS",
    fullName: "Liselere Geçiş Sistemi",
    seoTitle: "LGS çalışma uygulaması — Ortaokul notlarından soru",
    seoDescription: "LGS Matematik, Türkçe, Fen Bilimleri ve İnkılap Tarihi notlarından yapay zekâ ile soru ve bilgi kartı oluştur.",
    intro: "LGS'ye hazırlanan öğrenciler için konu notlarından yeni nesil soru tarzına yakın sorular ve anlaşılır ders notları oluştur.",
    subjects: ["Matematik", "Türkçe", "Fen Bilimleri", "T.C. İnkılap Tarihi", "İngilizce", "Din Kültürü"],
    tips: ["'Örneklerle açıkla' moduyla konuları günlük hayattan örneklerle öğren.", "Her gün kısa bir bilgi kartı tekrarı yap."],
  },
];

export const FAQ: { q: string; a: string }[] = [
  { q: "Dersodak ücretsiz mi?", a: "Evet. Kayıt olduğunda hoş geldin kredisi tanımlanır ve bu krediyle belge analizi, ders notu, bilgi kartı, quiz ve AI öğretmen özelliklerini kullanabilirsin. Premium plan ve kredi paketleri hazırlık aşamasında." },
  { q: "PDF'im yok, defterimin fotoğrafı yeter mi?", a: "Evet. Telefonunla defterinin, kitabının, tahtanın ya da testin fotoğrafını çekip yükleyebilirsin; 20 fotoğrafa kadar birlikte eklenir. Yazılar, okunaklı el yazısı dahil, yapay zekâyla okunur ve soruya, bilgi kartına, ders notuna dönüşür. Okunamayan bir yer kalırsa hangi fotoğrafta olduğunu söyleriz." },
  { q: "Hangi dosyaları yükleyebilirim?", a: "Fotoğraf (JPG, PNG, WEBP), PDF, PowerPoint (PPTX), Word (DOCX), TXT ve Markdown dosyaları; ayrıca herkese açık YouTube videoları. Taranmış PDF'lerdeki metin de yapay zekâyla okunur." },
  { q: "Yapay zekâ yanlış bilgi verebilir mi?", a: "Her yapay zekâ hata yapabilir. Bu yüzden Dersodak içerikleri yalnızca yüklediğin kaynağa dayandırır, her bilginin yanında sayfa numarası gösterir ve kaynak dışı bilgileri açıkça etiketler. Sorular ayrıca tek doğru cevap ve tutarlılık kontrolünden geçer." },
  { q: "Yüklediğim dosyaları başkaları görebilir mi?", a: "Hayır. Dosyaların varsayılan olarak yalnızca sana özeldir; satır düzeyinde güvenlik kurallarıyla başka kullanıcıların erişimi engellenir. Dilediğin zaman dosyalarını veya hesabını tamamen silebilirsin." },
  { q: "Krediler nasıl harcanır?", a: "Her işlemin kredi maliyeti işlemi başlatmadan önce gösterilir. İşlem başarısız olursa kredin otomatik olarak iade edilir." },
  { q: "Hangi sınavlar destekleniyor?", a: "TYT, AYT, YDS, YÖKDİL, KPSS, ALES, DGS, LGS, üniversite vize ve finalleri ile genel öğrenme. Kendi materyalini yüklediğin sürece her derse uygundur." },
];
