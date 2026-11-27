"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const NAV = [
  { href: "/practice", label: "Practice" },
  { href: "/saved", label: "Saved" },
];

// App-style top bar: logo on the left (home), main pages on the right.
// On the homepage, `onHome` lets the logo start over instead of navigating.
export default function SiteHeader({ onHome, disabled = false }: { onHome?: () => void; disabled?: boolean }) {
  const pathname = usePathname();
  const logo = "font-serif text-[1.75rem] leading-none hover:text-faded disabled:opacity-60";
  return (
    <header className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-[clamp(1rem,4vw,3rem)] py-[clamp(0.625rem,2vh,1.25rem)]">
      {onHome
        ? <button type="button" onClick={onHome} disabled={disabled} aria-label="hodlings, start over" className={logo}>hodlings</button>
        : <Link href="/" aria-label="hodlings home" className={logo}>hodlings</Link>}
      <nav aria-label="Main" className="flex items-center gap-1">
        {NAV.map(({ href, label }) => {
          const current = pathname === href;
          return <Link key={href} href={href} aria-current={current ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm hover:bg-card ${current ? "bg-card font-semibold" : "text-faded hover:text-ink"}`}>
            {label}
          </Link>;
        })}
      </nav>
    </header>
  );
}
