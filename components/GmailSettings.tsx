"use client";

import { useRouter } from "next/navigation";
import GmailPersonalization from "./GmailPersonalization";
import { saveReviewedBrands } from "@/lib/discovery-session";
import SiteHeader from "./SiteHeader";

export default function GmailSettings() {
  const router = useRouter();
  return <div className="min-h-screen bg-paper text-ink"><SiteHeader narrow /><main className="px-5 pb-16 pt-[clamp(1rem,4vh,2.5rem)]">
    <div className="mx-auto max-w-3xl space-y-8">
      <header className="space-y-4">
        <p className="font-mono text-xs text-faded">Optional personalization</p>
        <h1 className="font-serif text-4xl leading-tight sm:text-5xl">Discover brands from your Gmail receipts</h1>
        <p className="text-lg leading-relaxed text-faded">Find brands in your receipt emails, then pick the ones to add to your search.</p>
      </header>
      <GmailPersonalization returnTo="/personalize" onBrandsChange={brands => {
        try { saveReviewedBrands(sessionStorage, brands); }
        catch { throw new Error("This browser is blocking session storage. Enable it to carry reviewed brands back to discovery."); }
        if (brands.length) router.push("/?gmail=added");
      }} />
    </div>
  </main></div>;
}
