import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Dersodak — Yapay zekâ destekli kişisel ders çalışma platformu",
    template: "%s | Dersodak",
  },
  description:
    "Not fotoğraflarını, PDF'lerini ve videolarını yapay zekâ destekli ders notlarına, bilgi kartlarına ve quizlere dönüştür. Kaynağına dayanan AI öğretmeninle çalış, gelişimini takip et.",
  applicationName: "Dersodak",
  openGraph: {
    type: "website",
    locale: "tr_TR",
    siteName: "Dersodak",
  },
  alternates: { canonical: "/" },
};

export const viewport: Viewport = {
  themeColor: "#f7f8fa",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" data-scroll-behavior="smooth" className={`${jakarta.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
