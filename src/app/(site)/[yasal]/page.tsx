import type { Metadata } from "next";
import { notFound } from "next/navigation";

const PAGES: Record<string, { title: string; sections: { h: string; p: string }[] }> = {
  gizlilik: {
    title: "Gizlilik politikası",
    sections: [
      { h: "Topladığımız veriler", p: "Hesap bilgilerin (e-posta, hitap adın), onboarding sırasında verdiğin eğitim bilgileri, yüklediğin dosyalar ve bunlardan üretilen çalışma materyalleri, çalışma kayıtların (süre, quiz sonuçları, kart tekrarları) ve yapay zekâ kullanım kayıtların." },
      { h: "Verilerin nasıl kullanılır?", p: "Verilerin yalnızca hizmeti sunmak, sana kişiselleştirilmiş öneriler üretmek ve güvenliği sağlamak için kullanılır. Yüklediğin içerikler, materyal üretmek amacıyla seçtiğimiz yapay zekâ sağlayıcılarına (Google, OpenAI, Anthropic) işlenmek üzere gönderilir. Verilerin reklam amacıyla satılmaz." },
      { h: "Erişim ve güvenlik", p: "Dosyaların varsayılan olarak özeldir ve satır düzeyinde güvenlik kurallarıyla yalnızca senin erişimine açıktır. Yapay zekâ sağlayıcı anahtarları şifrelenmiş olarak saklanır." },
      { h: "Haklarınız", p: "Profil sayfandan tüm verilerini dışa aktarabilir, dosyalarını tek tek silebilir veya hesabını tüm verileriyle birlikte kalıcı olarak silebilirsin." },
    ],
  },
  kvkk: {
    title: "KVKK aydınlatma metni",
    sections: [
      { h: "Veri sorumlusu", p: "6698 sayılı Kişisel Verilerin Korunması Kanunu kapsamında kişisel verileriniz, veri sorumlusu sıfatıyla Dersodak tarafından aşağıda açıklanan amaçlarla işlenmektedir." },
      { h: "İşleme amaçları", p: "Üyelik işlemlerinin yürütülmesi, eğitim hizmetinin sunulması ve kişiselleştirilmesi, bilgi güvenliğinin sağlanması ve yasal yükümlülüklerin yerine getirilmesi." },
      { h: "Aktarım", p: "Kişisel verileriniz, hizmetin sunulması için gerekli olduğu ölçüde barındırma ve yapay zekâ hizmeti sağlayıcılarına (yurt dışında bulunan sunucular dahil) aktarılabilir." },
      { h: "Haklarınız", p: "KVKK'nın 11. maddesi kapsamında verilerinize erişme, düzeltilmesini, silinmesini isteme ve işlemeye itiraz etme haklarına sahipsiniz. Profil sayfanızdan verilerinizi dışa aktarabilir ve hesabınızı silebilirsiniz." },
    ],
  },
  "kullanim-kosullari": {
    title: "Kullanım koşulları",
    sections: [
      { h: "Hizmet", p: "Dersodak, yüklediğin materyallerden yapay zekâ ile çalışma içerikleri üreten bir eğitim platformudur. Üretilen içerikler hata içerebilir; önemli bilgileri kaynağından doğrulaman önerilir." },
      { h: "Yüklediğin içerikler", p: "Yalnızca kullanma hakkına sahip olduğun içerikleri yüklemelisin. Telif hakkıyla korunan içerikleri izinsiz olarak paylaşamazsın; yüklediğin dosyalar varsayılan olarak yalnızca sana özeldir." },
      { h: "Krediler", p: "Yapay zekâ işlemleri kredi harcar. Kredi maliyeti işlem öncesinde gösterilir ve başarısız işlemlerde iade edilir." },
      { h: "Kötüye kullanım", p: "Sistemi aşırı yüklemeye, diğer kullanıcıların verilerine erişmeye veya hizmeti kötüye kullanmaya yönelik girişimler hesabın askıya alınmasına neden olur." },
    ],
  },
};

export function generateStaticParams() {
  return Object.keys(PAGES).map((yasal) => ({ yasal }));
}
export const dynamicParams = false;

export async function generateMetadata({ params }: PageProps<"/[yasal]">): Promise<Metadata> {
  const { yasal } = await params;
  const page = PAGES[yasal];
  return page ? { title: page.title, alternates: { canonical: `/${yasal}` } } : {};
}

export default async function LegalPage({ params }: PageProps<"/[yasal]">) {
  const { yasal } = await params;
  const page = PAGES[yasal];
  if (!page) notFound();
  return (
    <article className="mx-auto max-w-3xl px-4 py-16">
      <h1 className="text-4xl font-extrabold tracking-tight">{page.title}</h1>
      <p className="mt-2 text-sm text-slate-500">Bu metin bir taslaktır; yayına almadan önce hukuki danışmanınla gözden geçirmelisin.</p>
      <div className="mt-10 space-y-8">
        {page.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-xl font-bold">{s.h}</h2>
            <p className="mt-2 leading-relaxed text-slate-700">{s.p}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
