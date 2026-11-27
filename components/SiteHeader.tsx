"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/practice", label: "Practice" },
  { href: "/saved", label: "Saved" },
];

// App-style top bar: logo on the left (home), main pages on the right.
// On the homepage, `onHome` lets the logo start over instead of navigating.
// `narrow` lines the bar up with the 3xl-wide content on inner pages.
export default function SiteHeader({ onHome, disabled = false, narrow = false }: { onHome?: () => void; disabled?: boolean; narrow?: boolean }) {
  const pathname = usePathname();
  const logo = "font-serif text-[2rem] leading-none hover:text-faded disabled:opacity-60";
  return (
    <header className={narrow ? "px-5 pt-5 pb-2" : "pt-[clamp(0.75rem,2.5vh,1.5rem)] pb-2"}>
      <div className={`mx-auto flex w-full items-center justify-between gap-4 ${narrow ? "max-w-3xl" : "max-w-7xl px-[clamp(1rem,4vw,3rem)]"}`}>
        {onHome
          ? <button type="button" onClick={onHome} disabled={disabled} aria-label="hodlings, start over" className={logo}>hodlings</button>
          : <Link href="/" aria-label="hodlings home" className={logo}>hodlings</Link>}
        <nav aria-label="Main" className="flex items-center gap-1 rounded-full border border-rule bg-card/70 p-1 shadow-[0_2px_12px_rgb(63_46_39/0.06)]">
          {NAV.map(({ href, label }) => {
            const current = pathname === href;
            return <Link key={href} href={href} aria-current={current ? "page" : undefined}
              className={`rounded-full px-4 py-1.5 text-base transition-colors sm:px-5 ${current ? "bg-ink font-semibold text-paper" : "text-ink hover:bg-paper"}`}>
              {label}
            </Link>;
          })}
        </nav>
      </div>
    </header>
  );
}
