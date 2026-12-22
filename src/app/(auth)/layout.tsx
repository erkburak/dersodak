import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50rem_25rem_at_50%_-10%,#dfe7ff_0%,transparent_60%)]" />
      <div className="relative w-full max-w-[420px]">
        <div className="mb-8 flex justify-center"><Logo className="h-14" /></div>
        {children}
      </div>
    </div>
  );
}
