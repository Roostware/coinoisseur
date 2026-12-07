import { Google_Sans } from "next/font/google";
import Image from "next/image";

// Downloaded at build time and served from our own origin, so the CSP needs no change.
const googleSans = Google_Sans({ weight: "500", subsets: ["latin"], adjustFontFallback: false, fallback: ["Roboto", "Arial", "sans-serif"] });

/**
 * "Continue with Google", following Google's branding rules (dark theme):
 * https://developers.google.com/identity/branding-guidelines
 * Colours, Google Sans Medium 14/20, 12px / 10px / 12px padding and the unaltered colour "G"
 * (public/google-g.png, Google's own file) are required; don't restyle them to match the app.
 */
export function GoogleButton({ href }: { href: string }) {
  return (
    <a
      href={href}
      className={`${googleSans.className} mg-focus flex min-h-11 w-full items-center justify-center gap-[10px] rounded-mg-sm border border-[#8E918F] bg-[#131314] px-3 text-[14px] font-medium leading-5 text-[#E3E3E3] transition-colors hover:bg-[#232324]`}
    >
      <Image src="/google-g.png" alt="" width={20} height={20} className="size-5 object-contain" unoptimized />
      Continue with Google
    </a>
  );
}
