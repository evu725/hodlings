// The True Markets catalog lists one company in several tokenized versions
// (NFLX, NFLXX, NFLXON). These helpers recover the familiar stock-market view.
import type { Asset } from "./types";

type AssetLike = Pick<Asset, "symbol" | "chain"> & { slug?: string };

/** Real exchange ticker: SPOTX -> SPOT, AMZNON -> AMZN, AAPLC -> AAPL, NFLX -> NFLX. */
export function baseTicker(asset: AssetLike): string {
  const symbol = asset.symbol.toUpperCase();
  const slug = asset.slug ?? "";
  if (slug.endsWith("-xstock")) return symbol.replace(/X$/, "");
  if (slug.includes("ondo-tokenized")) return symbol.replace(/ON$/, "");
  if (slug.includes("coinbase-tokenized") || (!slug && asset.chain === "base")) return symbol.replace(/C$/, "");
  return symbol;
}

/** Lower = more familiar; used to pick one version when a company has several. */
export function versionRank(asset: AssetLike): number {
  const slug = asset.slug ?? "";
  if (asset.chain === "robinhood") return 0;
  if (slug.includes("coinbase-tokenized") || asset.chain === "base") return 1;
  if (slug.endsWith("-xstock")) return 2;
  return 3;
}

/** Plain-English name for the tokenized version, e.g. "xStock on Solana". */
export function versionLabel(asset: AssetLike & { issuer?: string }): string {
  const slug = asset.slug ?? "";
  if (asset.chain === "robinhood") return "Robinhood Chain token";
  if (slug.includes("coinbase-tokenized") || asset.chain === "base") return "Coinbase token on Base";
  if (slug.endsWith("-xstock")) return "xStock on Solana";
  if (slug.includes("ondo-tokenized")) return "Ondo token on Solana";
  return asset.issuer || "Tokenized stock";
}

/** "Alphabet Class A" -> "Alphabet", "AbbVie xStock" -> "AbbVie". */
export function friendlyCompany(name: string): string {
  return name.replace(/,?\s+(xStock|Class [A-C]|Inc\.?|Corp\.?|Corporation|plc)$/i, "").trim() || name;
}
