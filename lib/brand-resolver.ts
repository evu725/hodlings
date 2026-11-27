// Turns brand names ("Instagram", "Whole Foods") into stocks in the live catalog,
// without a hand-written brand list:
//   1. The True Markets catalog itself: "Spotify" -> "Spotify Technology" (SPOTX).
//   2. Wikidata (free, no key) for who owns a brand: Instagram -> Meta Platforms -> META.
import { baseTicker, versionRank } from "./tickers";
import type { Asset } from "./types";

export { baseTicker } from "./tickers";

export type ResolvedBrand = { brand: string; parent: string; symbol: string | null };
type CatalogAsset = Asset & { slug?: string };

// ---------- Catalog index ----------

export function normalizeName(value: string): string {
  // NFKD + dropping marks makes "Moët" match "Moet" and "Nestlé" match "Nestle".
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/[.'’]/g, "")
    .replace(/[^\p{L}\p{N}&]+/gu, " ")
    .trim();
}
const SUFFIXES = new Set(["the", "inc", "incorporated", "corp", "corporation", "company", "co", "plc", "ltd", "limited",
  "sa", "nv", "ag", "se", "holding", "holdings", "group", "class", "a", "b", "c", "xstock", "companies"]);
// "Roblox Corp" -> "Roblox", keeping the catalog's capitalization.
function coreTitle(name: string): string {
  const words = name.replace(/[.,]/g, "").split(/\s+/);
  while (words.length > 1 && SUFFIXES.has(normalizeName(words.at(-1)!))) words.pop();
  while (words.length > 1 && SUFFIXES.has(normalizeName(words[0]))) words.shift();
  return words.join(" ");
}
function coreName(name: string): string {
  const words = normalizeName(name).split(" ");
  while (words.length > 1 && SUFFIXES.has(words.at(-1)!)) words.pop();
  while (words.length > 1 && SUFFIXES.has(words[0])) words.shift();
  return words.join(" ");
}

type Company = { core: string; full: string; asset: CatalogAsset };
export type CatalogIndex = { byTicker: Map<string, CatalogAsset>; companies: Company[] };

export function buildCatalogIndex(assets: CatalogAsset[]): CatalogIndex {
  const byTicker = new Map<string, CatalogAsset>();
  for (const asset of assets) {
    const ticker = baseTicker(asset);
    const current = byTicker.get(ticker);
    if (!current || versionRank(asset) < versionRank(current)) byTicker.set(ticker, asset);
  }
  const companies = [...byTicker.values()].map(asset => ({ core: coreName(asset.name), full: normalizeName(asset.name), asset }));
  return { byTicker, companies };
}
const indexCache = new WeakMap<object, CatalogIndex>();
async function catalogIndex(): Promise<CatalogIndex> {
  // Loaded lazily so the pure helpers above can be unit-tested without the app's catalog.
  const { getCatalog } = await import("./catalog");
  const assets = await getCatalog();
  let index = indexCache.get(assets);
  if (!index) { index = buildCatalogIndex(assets); indexCache.set(assets, index); }
  return index;
}

// "Spotify" -> Spotify Technology. A prefix only counts when it points to exactly one company,
// so "american" (American Airlines, American Express, ...) matches nothing.
// `loose` skips the half-the-name rule; only for names Wikidata already knows are listed companies.
export function matchCatalogName(index: CatalogIndex, name: string, loose = false): CatalogAsset | null {
  const wanted = normalizeName(name);
  if (wanted.length < 2) return null;
  const exact = index.companies.find(company => company.core === wanted || company.full === wanted);
  if (exact) return exact.asset;
  // The typed words must also be at least half the name: "Spotify" -> "Spotify Technology",
  // but "Science" must not become "Science Applications International".
  const words = wanted.split(" ").length;
  const prefixed = index.companies.filter(company => company.core.startsWith(wanted + " ") && (loose || words * 2 >= company.core.split(" ").length));
  return prefixed.length === 1 ? prefixed[0].asset : null;
}
// Guards against ticker collisions across exchanges: the Wikidata company name and the
// catalog name must share their first meaningful word.
function sameCompany(a: string, b: string): boolean {
  const first = (value: string) => coreName(value).split(" ")[0];
  return first(a) === first(b);
}

function sameName(typed: string, label: string): boolean {
  const a = normalizeName(typed), b = normalizeName(label);
  return Boolean(b) && (a === b || b.startsWith(a + " ") || a.startsWith(b + " "));
}

// ---------- Brand candidates from free text ----------

const STOPWORDS = new Set(`a about after again all also always am an and any are around as at be because been before being
both but buy buying by can could daily day did do does doing done drink drinking eat eating every everyday for from get gets
getting go goes going got had has have having he her here him his how i i'm im in into is it its just like likes liking
listen listening love loves me mine more most mostly my need new no not now of off often on once one only or order ordering
other our out over own play playing plays really same see shop shopping shops should so some sometimes still stream streaming
such than that the their them then there these they thing things this those through to too try up us use used uses using
very want was watch watching watches we wear wearing week weekend were what when where which while who why will with would
year yes you your additional brands brand selected app apps store stores games game music videos video shows show
take takes took ride rides riding pay pays paid paying send sending book booking fly flying drive driving read reading
work home school phone laptop computer tv shoes shoe clothes coffee food groceries grocery lunch dinner breakfast snacks
subscription account card online stuff lot lots favorite favourite usually mainly sometimes recently last first next`.split(/\s+/));

const SELECTED = /additional brands i selected:\s*([^\n]+)/i;

export type Candidate = { text: string; start: number; end: number };
// "I watch Netflix and shop at Whole Foods" -> Netflix, Whole Foods, Whole, Foods ...
// Longer phrases come first; overlapping shorter ones are dropped after resolving.
export function brandCandidates(text: string, limit = 24): Candidate[] {
  const out: Candidate[] = [];
  const selected = text.match(SELECTED);
  let offset = 0;
  if (selected) {
    for (const name of selected[1].replace(/\.\s*$/, "").split(",")) {
      const value = name.trim();
      if (value) out.push({ text: value, start: 100_000 + offset, end: 100_000 + offset++ });
    }
    text = text.replace(SELECTED, " ");
  }
  // Punctuation ends a phrase: "Uber, pay" must not become one brand.
  const tokens = text.split(/\s+|(?=[,;:!?()"“”/])|(?<=[,;:!?()"“”/])/)
    .map(token => /^[,;:!?()"“”/]$/.test(token) ? "" : token.replace(/^[.'’-]+|[.'’-]+$/g, ""));
  const runs: { word: string; index: number }[][] = [[]];
  tokens.forEach((word, index) => {
    if (!word || STOPWORDS.has(normalizeName(word)) || /^\d+$/.test(word)) { if (runs.at(-1)!.length) runs.push([]); }
    else runs.at(-1)!.push({ word, index });
  });
  const grams: Candidate[] = [];
  for (const run of runs) for (let size = Math.min(3, run.length); size >= 1; size--)
    for (let i = 0; i + size <= run.length; i++)
      grams.push({ text: run.slice(i, i + size).map(item => item.word).join(" "), start: run[i].index, end: run[i + size - 1].index });
  grams.sort((a, b) => (b.end - b.start) - (a.end - a.start) || a.start - b.start);
  return [...out, ...grams].slice(0, limit);
}

// ---------- Wikidata ----------

const WIKIDATA = "https://query.wikidata.org/sparql";
// Wikimedia asks API clients to identify themselves; add a contact URL here if you deploy.
const USER_AGENT = "hodlings/0.1 (brand-to-company lookup)";
// owned by, parent organization, developer, publisher, manufacturer (in priority order)
const OWNER_PROPS = ["P127", "P749", "P178", "P123", "P176"];
type Facts = { label: string; owners: { id: string; prop: number }[]; tickers: string[] };

// Wikidata is free but its query service is sometimes slow, so each lookup gets a time budget.
const BUDGET_MS = 8000;
// Slow responses are random (usually ~0.5s, sometimes 10s+), so if a request hasn't answered
// after HEDGE_MS, send the same request again and use whichever finishes first.
const HEDGE_MS = 2000;
type Bindings = Record<string, { value: string }>[];

async function sparqlOnce(query: string, signal: AbortSignal): Promise<Bindings> {
  const response = await fetch(WIKIDATA, {
    method: "POST", cache: "no-store", signal,
    headers: { "User-Agent": USER_AGENT, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ query }),
  });
  if (!response.ok) throw new Error(`Wikidata HTTP ${response.status}`);
  return ((await response.json()) as { results: { bindings: Bindings } }).results.bindings;
}
async function sparql(query: string, deadline: number): Promise<Bindings> {
  if (deadline - Date.now() < 300) throw new Error("Wikidata time budget used up");
  const controllers: AbortController[] = [];
  const attempt = () => {
    const controller = new AbortController();
    controllers.push(controller);
    return sparqlOnce(query, AbortSignal.any([controller.signal, AbortSignal.timeout(Math.max(1, deadline - Date.now()))]));
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const first = attempt();
    // A second try: after HEDGE_MS if the first is slow, or right away if it fails fast (e.g. a 429).
    const second = new Promise<Bindings>((resolve, reject) => {
      let started = false;
      const retry = () => {
        if (started) return;
        started = true;
        clearTimeout(timer);
        if (deadline - Date.now() < 500) return reject(new Error("Wikidata time budget used up"));
        attempt().then(resolve, reject);
      };
      timer = setTimeout(retry, HEDGE_MS);
      first.catch(retry);
    });
    return await Promise.any([first, second]);
  } finally {
    clearTimeout(timer);
    for (const controller of controllers) controller.abort(); // stop whichever request is still running
  }
}

const literal = (value: string) => `"${value.replace(/[\\"]/g, "\\$&").replace(/\s+/g, " ")}"`;
const qid = (uri: string) => uri.split("/").pop() ?? "";
// Current (no end date, not deprecated) owners and stock tickers of ?item.
const FACTS = `
  OPTIONAL {
    { VALUES ?prop { ${OWNER_PROPS.map(p => "p:" + p).join(" ")} } ?item ?prop ?st . ?claim wikibase:claim ?prop ; wikibase:statementProperty ?ps . ?st ?ps ?val .
      FILTER NOT EXISTS { ?st pq:P582 [] } FILTER NOT EXISTS { ?st wikibase:rank wikibase:DeprecatedRank } BIND("owner" AS ?kind) }
    UNION { ?item p:P414 ?ex . ?ex pq:P249 ?val . FILTER NOT EXISTS { ?ex pq:P582 [] } FILTER NOT EXISTS { ?ex wikibase:rank wikibase:DeprecatedRank } BIND("ticker" AS ?kind) }
  }
  OPTIONAL { ?item rdfs:label ?enLabel . FILTER(LANG(?enLabel) = "en") }`;

const factsCache = new Map<string, { at: number; facts: Facts }>();
const DAY = 24 * 60 * 60 * 1000;
// Caches live for a day but are capped so a long-running server can't grow without limit.
const MAX_CACHE = 5000;
function remember<V>(cache: Map<string, V>, key: string, value: V) {
  cache.delete(key);
  cache.set(key, value);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value!);
}
function addFacts(rows: Record<string, { value: string }>[], into: Map<string, Facts>) {
  for (const row of rows) {
    const id = qid(row.item.value);
    const facts = into.get(id) ?? { label: "", owners: [], tickers: [] };
    into.set(id, facts);
    if (row.enLabel) facts.label = row.enLabel.value;
    if (row.kind?.value === "ticker" && !facts.tickers.includes(row.val.value)) facts.tickers.push(row.val.value);
    if (row.kind?.value === "owner") {
      const owner = qid(row.val.value), prop = OWNER_PROPS.indexOf(qid(row.prop.value));
      if (/^Q\d+$/.test(owner) && !facts.owners.some(o => o.id === owner)) facts.owners.push({ id: owner, prop });
    }
  }
}
async function loadFacts(ids: string[], into: Map<string, Facts>, deadline: number) {
  const missing: string[] = [];
  for (const id of ids) {
    const cached = factsCache.get(id);
    if (cached && Date.now() - cached.at < DAY) into.set(id, cached.facts); else missing.push(id);
  }
  if (!missing.length) return;
  const fresh = new Map<string, Facts>();
  addFacts(await sparql(`SELECT ?item ?prop ?kind ?val ?enLabel WHERE { VALUES ?item { ${missing.map(id => "wd:" + id).join(" ")} } ${FACTS} }`, deadline), fresh);
  for (const id of missing) {
    const facts = fresh.get(id) ?? { label: "", owners: [], tickers: [] };
    remember(factsCache, id, { at: Date.now(), facts }); into.set(id, facts);
  }
}

// `complete` is false when the time budget ran out; those answers may be missing an owner
// and must not be cached.
async function lookupWikidata(names: string[], index: CatalogIndex): Promise<{ results: Map<string, ResolvedBrand | null>; complete: boolean }> {
  const results = new Map<string, ResolvedBrand | null>();
  if (!names.length) return { results, complete: true };
  const deadline = Date.now() + BUDGET_MS;
  // Search in small batches (top 5 hits per name) so one slow batch can't sink the rest;
  // then load those hits' facts. (One combined query is far slower on Wikidata's side.)
  const searchBatch = (batch: string[]) => sparql(`SELECT ?term ?item ?ord WHERE {
    VALUES ?term { ${batch.map(literal).join(" ")} }
    SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "EntitySearch"; mwapi:search ?term; mwapi:language "en"; mwapi:limit "5" .
      ?item wikibase:apiOutputItem mwapi:item . ?ord wikibase:apiOrdinal true . } }`, deadline);
  const batches: string[][] = [];
  for (let i = 0; i < names.length; i += 6) batches.push(names.slice(i, i + 6));
  const settled = await Promise.allSettled(batches.map(searchBatch));
  const searched = batches.filter((_, i) => settled[i].status === "fulfilled").flat();
  const rows = settled.flatMap(result => result.status === "fulfilled" ? result.value : []);
  if (!searched.length) throw new Error("Wikidata search unavailable");
  const facts = new Map<string, Facts>();
  const hits = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const byTerm = hits.get(row.term.value) ?? new Map<string, number>();
    hits.set(row.term.value, byTerm);
    byTerm.set(qid(row.item.value), Number(row.ord.value));
  }
  await loadFacts([...new Set(rows.map(row => qid(row.item.value)))], facts, deadline);

  // Walk up to three owner levels (YouTube -> Google -> Alphabet).
  let frontier = [...new Set([...facts.values()].flatMap(f => f.owners.map(o => o.id)))].filter(id => !facts.has(id));
  let complete = true;
  for (let depth = 0; depth < 3 && frontier.length; depth++) {
    try { await loadFacts(frontier.slice(0, 200), facts, deadline); }
    catch { complete = false; break; } // Use what we have; don't cache it.
    frontier = [...new Set(frontier.flatMap(id => facts.get(id)?.owners.map(o => o.id) ?? []))].filter(id => !facts.has(id));
  }

  function inCatalog(id: string): CatalogAsset | null {
    const node = facts.get(id);
    if (!node) return null;
    // Several share classes (GOOGL, GOOG): take the one with the most familiar version.
    const assets = node.tickers.map(ticker => index.byTicker.get(ticker.toUpperCase()))
      // Short tickers collide across exchanges, so they also need matching company names.
      .filter((asset): asset is CatalogAsset => Boolean(asset && (!node.label || sameCompany(node.label, asset.name) || baseTicker(asset).length >= 4)))
      .sort((a, b) => versionRank(a) - versionRank(b) || a.symbol.length - b.symbol.length);
    if (assets.length) return assets[0];
    return node.label && node.tickers.length ? matchCatalogName(index, node.label, true) : null;
  }
  function resolveFrom(start: string, name: string): ResolvedBrand | null {
    const queue = [start], seen = new Set<string>();
    while (queue.length) {
      const id = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const asset = inCatalog(id);
      if (asset) return { brand: name, parent: asset.name, symbol: asset.symbol };
      const node = facts.get(id);
      queue.push(...[...(node?.owners ?? [])].sort((a, b) => a.prop - b.prop).map(o => o.id));
    }
    // Not tradeable here: report it only when the hit really is this brand (same name) and is
    // listed or *owned* by a company; "made by" links (shoe -> cobbler) are too loose.
    const node = facts.get(start);
    if (!node || !sameName(name, node.label)) return null;
    const owner = node.owners.filter(o => o.prop <= 1).sort((a, b) => a.prop - b.prop)[0];
    const parent = owner ? facts.get(owner.id)?.label : node.tickers.length ? node.label : "";
    return parent ? { brand: name, parent, symbol: null } : null;
  }

  for (const name of searched) {
    const wanted = normalizeName(name);
    // Accept the top search hit, or one of the next two whose name starts with the brand
    // ("Whole Foods" -> "Whole Foods Market").
    const ids = [...(hits.get(name) ?? new Map())].sort((a, b) => a[1] - b[1]).map(([id]) => id).slice(0, 3)
      .filter((id, n) => n === 0 || normalizeName(facts.get(id)?.label ?? "").startsWith(wanted));
    let best: ResolvedBrand | null = null;
    for (const id of ids) {
      const label = facts.get(id)?.label ?? "";
      const found = resolveFrom(id, displayName(name, label));
      if (found?.symbol) { best = found; break; }
      best ??= found;
    }
    results.set(name, best);
  }
  return { results, complete };
}

// Typed "starbucks coffee" / "roblox" -> "Starbucks" / "Roblox" when the official name is
// contained in what was typed; otherwise keep the user's words.
function displayName(typed: string, official: string): string {
  const a = normalizeName(typed), b = normalizeName(official);
  return official && b.length >= 2 && (a === b || a.startsWith(b + " ")) ? official : typed;
}

// ---------- Public API ----------

const brandCache = new Map<string, { at: number; value: ResolvedBrand | null }>();

/**
 * Resolves names to catalog stocks. Names that are not brands resolve to null.
 * `wikidata: false` keeps the lookup local (used for text that must not leave the app).
 */
export async function resolveBrands(names: string[], options: { wikidata?: boolean } = {}): Promise<Map<string, ResolvedBrand | null>> {
  const index = await catalogIndex();
  const results = new Map<string, ResolvedBrand | null>();
  const remote: string[] = [];
  for (const name of new Set(names.map(n => n.trim()).filter(Boolean))) {
    const key = normalizeName(name);
    const cached = brandCache.get(key);
    if (cached && Date.now() - cached.at < DAY) { results.set(name, cached.value); continue; }
    const asset = matchCatalogName(index, name);
    if (asset) {
      const value = { brand: displayName(name, coreTitle(asset.name)), parent: asset.name, symbol: asset.symbol };
      remember(brandCache, key, { at: Date.now(), value }); results.set(name, value);
    } else if (options.wikidata !== false && key.length >= 2) remote.push(name);
    else results.set(name, null);
  }
  if (remote.length) {
    try {
      const { results: found, complete } = await lookupWikidata(remote.slice(0, 40), index);
      for (const name of remote) {
        const value = found.get(name) ?? null;
        if (complete && found.has(name)) remember(brandCache, normalizeName(name), { at: Date.now(), value });
        results.set(name, value);
      }
    } catch {
      for (const name of remote) results.set(name, null); // Wikidata down: catalog matches still work.
    }
  }
  return results;
}

/** Finds brands mentioned in free text ("I watch Netflix and use Instagram"). */
export async function findBrandsInText(text: string): Promise<ResolvedBrand[]> {
  const candidates = brandCandidates(text);
  const resolved = await resolveBrands(candidates.map(c => c.text));
  const taken: Candidate[] = [];
  const out: ResolvedBrand[] = [];
  for (const candidate of candidates) {
    const value = resolved.get(candidate.text.trim());
    if (!value || taken.some(t => candidate.start <= t.end && t.start <= candidate.end)) continue;
    taken.push(candidate);
    out.push(value);
  }
  return out;
}
