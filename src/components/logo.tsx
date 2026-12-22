import Image from "next/image";
import Link from "next/link";
import logo from "@/assets/dersodak-logo.png";

/** Dersodak logosu. Boyutu yükseklik sınıfıyla belirlenir (ör. h-10); `white` koyu zeminler içindir. */
export function LogoImage({ className = "h-10", white = false }: { className?: string; white?: boolean }) {
  return <Image src={logo} alt="Dersodak" width={210} height={58} loading="eager" className={`w-auto max-w-none ${white ? "brightness-0 invert" : ""} ${className}`} />;
}

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link href={href} className="inline-flex shrink-0 items-center" aria-label="Dersodak ana sayfa">
      <LogoImage className={className} />
    </Link>
  );
}
