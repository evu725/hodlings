"use client";

import { useState } from "react";
import type { MatchedAsset } from "@/lib/types.frontend";

// Leads with what a beginner recognizes (company name, real ticker); the tokenized
// version details (SPOTX, issuer, venue) live under "View details".
export default function AssetCard({ asset }: { asset: MatchedAsset }) {
  const [open, setOpen] = useState(false);

  return (
    <article className="rounded-sm border border-rule bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-serif text-2xl leading-tight">{asset.company}</h3>
          <p className="mt-1 font-mono text-sm text-faded">
            <span className="font-bold tracking-wider text-ink">{asset.ticker}</span>
            {asset.brand && <> · from &ldquo;{asset.brand}&rdquo;</>}
          </p>
        </div>
        {asset.tradeable ? (
          <span className="shrink-0 rounded-full bg-sage px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-sage-ink">
            Tradeable
          </span>
        ) : (
          <span className="shrink-0 rounded-full border border-rule px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-faded">
            Not tradeable yet
          </span>
        )}
      </div>

      <p className="mt-4 text-sm">{asset.why}</p>

      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="mt-4 font-mono text-xs underline underline-offset-4 hover:text-faded"
      >
        {open ? "Hide details" : "View details"}
      </button>

      {open && (
        <div className="mt-3 border-t border-dashed border-rule pt-3">
          <p className="text-sm text-faded">
            You&rsquo;d own a token that tracks {asset.company}&rsquo;s share price, not the share itself.
          </p>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 font-mono text-xs">
            <dt className="text-faded">Stock ticker</dt>
            <dd>{asset.ticker}</dd>
            <dt className="text-faded">Token code</dt>
            <dd>{asset.symbol}</dd>
            <dt className="text-faded">Version</dt>
            <dd>{asset.version}</dd>
            <dt className="text-faded">Issuer</dt>
            <dd>{asset.issuer}</dd>
            <dt className="text-faded">Venue</dt>
            <dd className="uppercase">{asset.venue}</dd>
            <dt className="text-faded">Asset ID</dt>
            <dd className="break-all">{asset.assetId}</dd>
          </dl>
          <button
            type="button"
            disabled
            className="mt-3 w-full cursor-not-allowed rounded-sm border border-ink/30 py-2 font-mono text-xs uppercase tracking-widest text-faded"
          >
            Trade · Demo mode
          </button>
        </div>
      )}
    </article>
  );
}
