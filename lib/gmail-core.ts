import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
export const RECEIPT_QUERY = 'newer_than:90d -in:spam -in:trash {subject:receipt subject:invoice subject:"order confirmation" subject:"subscription renewal" subject:"payment received"}';
export type BrandHint = { brand: string; parent: string; symbol: string | null };
export type BrandSignal = BrandHint & { receiptCount: number };
/** Resolves names to companies; `wikidata: false` must keep the lookup on this server. */
export type BrandResolver = (names: string[], options?: { wikidata?: boolean }) => Promise<Map<string, BrandHint | null>>;
export type GmailPart = {
  mimeType?: string;
  filename?: string;
  headers?: { name?: string; value?: string }[];
  body?: { data?: string; attachmentId?: string };
  parts?: GmailPart[];
};
export type GmailMessage = { id?: string; payload?: GmailPart };
export class GmailError extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number) { super(code); this.code = code; this.status = status; }
}

// Authenticated encryption keeps bearer credentials unreadable to browser scripts.
// Purpose separation prevents an OAuth state cookie from being used as a session.
export function seal(value: object, keyHex: string, purpose: string): string {
  if (!/^[a-f0-9]{64}$/i.test(keyHex)) throw new Error("Invalid Gmail encryption key");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  cipher.setAAD(Buffer.from(purpose));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64url");
}
export function unseal<T extends { expiresAt: number }>(value: string | undefined, keyHex: string, purpose: string): T | null {
  try {
    if (!value || value.length > 3800 || !/^[a-f0-9]{64}$/i.test(keyHex)) return null;
    const bytes = Buffer.from(value, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), bytes.subarray(0, 12));
    decipher.setAAD(Buffer.from(purpose));
    decipher.setAuthTag(bytes.subarray(12, 28));
    const result = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString()) as T;
    return Number.isFinite(result.expiresAt) && result.expiresAt > Date.now() ? result : null;
  } catch { return null; }
}
export function stateMatches(expected: string, actual: string | null): boolean {
  if (!actual || actual.length > 200) return false;
  const a = Buffer.from(expected), b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}
export function newAuthorization(clientId: string, redirectUri: string) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(32).toString("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri,
    response_type: "code", scope: GMAIL_SCOPE, state, access_type: "online",
    prompt: "consent select_account", code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url") }).toString();
  return { url: url.toString(), state, verifier, expiresAt: Date.now() + 600_000 };
}

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().replace(/[\u200B-\u200D\uFEFF]/g, "").replace(/\s+/gu, " ");
const header = (message: GmailMessage, name: string) =>
  message.payload?.headers?.find(h => h.name?.toLowerCase() === name)?.value?.slice(0, 500) ?? "";

// Personal mailbox providers: a sender here is a person, not a store, and is never looked up.
const PERSONAL_DOMAINS = new Set(["gmail", "googlemail", "yahoo", "ymail", "outlook", "hotmail", "live", "msn",
  "icloud", "me", "mac", "aol", "proton", "protonmail", "pm", "gmx", "zoho", "yandex", "mail", "fastmail", "hey"]);
const SENDER_NOISE = /\b(no-?reply|do-?not-?reply|receipts?|orders?|order confirmation|billing|payments?|invoices?|notifications?|support|team|store|shop|customer service|accounts?|info|hello|news|via)\b/gi;

// "Spotify <no-reply@spotify.com>" -> ["Spotify", "spotify"].
export function senderNames(from: string): string[] {
  const address = /<([^>]+)>/.exec(from)?.[1] ?? (from.includes("@") ? from.trim() : "");
  const domainParts = (address.split("@")[1] ?? "").toLowerCase().split(".").filter(Boolean);
  // email.uber.com -> uber; amazon.co.uk -> amazon
  const label = domainParts.length >= 3 && ["co", "com", "net", "org"].includes(domainParts.at(-2)!) ? domainParts.at(-3) : domainParts.at(-2);
  if (label && PERSONAL_DOMAINS.has(label)) return [];
  const display = from.replace(/<[^>]*>/, "").replace(/["']/g, "").replace(SENDER_NOISE, " ").replace(/[^\p{L}\p{N}&.+-]+/gu, " ").trim();
  // Use the display name only when it agrees with the domain ("Uber" <noreply@uber.com>),
  // so a person's name ("Jane Doe" <jane@shop.com>) is never looked up.
  const compact = display.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const agrees = Boolean(label && compact && (compact.includes(label) || label.includes(compact)));
  return [...new Set([agrees ? display : "", label ?? ""].filter(name => name.length >= 2 && name.length <= 60 && !name.includes("@")))];
}
// Subject words between generic receipt words: "Your Spotify receipt" -> ["Spotify"].
const SUBJECT_NOISE = /\b(your|you|the|a|an|for|from|of|on|at|to|with|is|has|been|was|thanks|thank|order|orders|confirmation|confirmed|receipt|receipts|invoice|payment|received|subscription|renewal|renewed|purchase|#?\d[\w-]*)\b/gi;
export function subjectNames(subject: string): string[] {
  return [...new Set(subject.replace(SUBJECT_NOISE, ",").split(/[,:;|!?()\[\]-]+/).map(part => part.trim()).filter(part => part.length >= 2 && part.length <= 40))];
}

const RECEIPT_SUBJECT = /\b(receipt|invoice|order confirmation|subscription renewal|payment received)\b/;

/**
 * Brands from receipt emails, using only the From and Subject headers.
 * Sender names may be looked up on Wikidata (company names, never personal addresses);
 * subject words are matched against the stock catalog on this server only.
 */
export async function extractSignals(messages: GmailMessage[], resolve: BrandResolver): Promise<BrandSignal[]> {
  const perMessage: { senders: string[]; subjects: string[] }[] = [];
  const seen = new Set<string>();
  for (const message of messages) {
    if (!message.id || seen.has(message.id)) continue;
    seen.add(message.id);
    const subject = header(message, "subject");
    // Search results are hints, not proof of a purchase. Recheck receipt-like subjects.
    if (!RECEIPT_SUBJECT.test(normalize(subject))) continue;
    perMessage.push({ senders: senderNames(header(message, "from")), subjects: subjectNames(subject) });
  }
  const [bySender, bySubject] = await Promise.all([
    resolve([...new Set(perMessage.flatMap(m => m.senders))]),
    resolve([...new Set(perMessage.flatMap(m => m.subjects))], { wikidata: false }),
  ]);
  const counts = new Map<string, BrandSignal>();
  for (const message of perMessage) {
    const found = new Map<string, BrandHint>();
    for (const name of message.senders) { const hint = bySender.get(name); if (hint) found.set(hint.symbol ?? normalize(hint.parent), hint); }
    for (const name of message.subjects) { const hint = bySubject.get(name); if (hint) found.set(hint.symbol ?? normalize(hint.parent), hint); }
    // A company counts at most once per message.
    for (const [key, hint] of found) {
      const existing = counts.get(key);
      if (existing) existing.receiptCount++;
      else counts.set(key, { brand: hint.brand, parent: hint.parent, symbol: hint.symbol, receiptCount: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.receiptCount - a.receiptCount || a.brand.localeCompare(b.brand));
}

export async function googleJson(url: string | URL, options: RequestInit, fetcher: typeof fetch = fetch) {
  const response = await fetcher(url, { ...options, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new GmailError(response.status === 401 ? "RECONNECT_REQUIRED" : "GOOGLE_UNAVAILABLE", response.status === 401 ? 401 : 502);
  return response.json();
}

export async function scanReceiptEmails(token: string, resolve: BrandResolver, fetcher: typeof fetch = fetch) {
  const listUrl = new URL("https://gmail.googleapis.com/gmail/v1/users/me/messages");
  listUrl.search = new URLSearchParams({ q: RECEIPT_QUERY, maxResults: "50", fields: "messages/id,nextPageToken" }).toString();
  const options = { headers: { Authorization: `Bearer ${token}` } };
  const list = await googleJson(listUrl, options, fetcher) as { messages?: { id: string }[]; nextPageToken?: string };
  const ids = [...new Set((list.messages ?? []).map(item => item.id))].slice(0, 50);
  const messages: GmailMessage[] = [];
  // Five requests at a time, at most 50 receipt emails per explicit scan.
  // Only the From and Subject headers are requested; message bodies are never downloaded.
  for (let i = 0; i < ids.length; i += 5) {
    const batch = await Promise.all(ids.slice(i, i + 5).map(async id => {
      const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}`);
      url.search = new URLSearchParams([["format", "metadata"], ["metadataHeaders", "From"], ["metadataHeaders", "Subject"], ["fields", "id,payload/headers"]]).toString();
      return await googleJson(url, options, fetcher) as GmailMessage;
    }));
    messages.push(...batch);
  }
  return { signals: await extractSignals(messages, resolve), scannedCount: messages.length, truncated: Boolean(list.nextPageToken), windowDays: 90 };
}
