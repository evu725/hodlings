"use client";

import { useRouter } from "next/navigation";
import GmailPersonalization from "./GmailPersonalization";
import { saveReviewedBrands } from "@/lib/discovery-session";
import SiteHeader from "./SiteHeader";

export default function GmailSettings() {
  const router = useRouter();
  return <div className="min-h-screen bg-paper text-ink"><SiteHeader /><main className="px-5 pb-10 pt-[clamp(0.5rem,2vh,1.5rem)]">
    <div className="mx-auto max-w-3xl space-y-6">
      <header className="space-y-3">
        <p className="font-mono text-xs text-faded">Optional personalization</p>
        <h1 className="font-serif text-4xl">Discover brands from your Gmail receipts</h1>
        <p className="text-faded">Review your receipt brands here, then add the ones you choose to your voice or typed discovery.</p>
        <p className="text-sm text-faded">Approved brand names stay in this browser tab for up to 55 minutes. Clear them from the homepage or disconnect here at any time.</p>
      </header>
      <GmailPersonalization returnTo="/personalize" onBrandsChange={brands => {
        try { saveReviewedBrands(sessionStorage, brands); }
        catch { throw new Error("This browser is blocking session storage. Enable it to carry reviewed brands back to discovery."); }
        if (brands.length) router.push("/?gmail=added");
      }} />
    </div>
  </main></div>;
}
