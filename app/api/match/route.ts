import { findBrandsInText } from "@/lib/brand-resolver";
import { getCatalog } from "@/lib/catalog";
import type { Asset, MatchRequest, MatchResponse } from "@/lib/types";

type ModelMatch = { symbol: string; why: string };
type ModelUnavailable = { brand: string; parent: string };
type ModelResult = {
  matches: ModelMatch[];
  unavailable: ModelUnavailable[];
};

function jsonError(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

// Brands -> companies via the live catalog and Wikidata (see lib/brand-resolver.ts).
async function matchLocal(text: string): Promise<ModelResult> {
  const matches: ModelMatch[] = [];
  const unavailable: ModelUnavailable[] = [];
  for (const found of await findBrandsInText(text)) {
    if (found.symbol) {
      matches.push({
        symbol: found.symbol,
        why: normalizeWhy(found.brand, found.parent),
      });
    } else {
      unavailable.push({ brand: found.brand, parent: found.parent });
    }
  }
  return { matches, unavailable };
}

function normalizeWhy(brand: string, parent: string): string {
  const a = brand.toLowerCase(), b = parent.toLowerCase();
  if (a === b) return `You can own a small piece of ${brand}.`;
  return b.startsWith(a) ? `${brand} is run by ${parent}. You can own a small piece of it.` : `${brand} is owned by ${parent}. You can own a small piece of ${parent}.`;
}

async function catalogPromptList(): Promise<string> {
  const catalog = await getCatalog();

  return catalog
    .map((asset) => `${asset.symbol} — ${asset.name}`)
    .join("\n");
}

async function applyGuardrail(
  result: ModelResult,
  source: MatchResponse["source"],
): Promise<MatchResponse> {
  const catalog = await getCatalog();

  const bySymbol = new Map(
    catalog.map((asset) => [asset.symbol.toUpperCase(), asset]),
  );

  const seen = new Set<string>();
  const matches: MatchResponse["matches"] = [];

  for (const match of result.matches ?? []) {
    const symbol = String(match.symbol ?? "").toUpperCase();
    const asset: Asset | undefined = bySymbol.get(symbol);

    if (!asset || seen.has(asset.symbol)) continue;

    seen.add(asset.symbol);

    matches.push({
      symbol: asset.symbol,
      why:
        typeof match.why === "string" && match.why.trim()
          ? match.why
          : `Matched ${asset.name}`,
      asset,
    });
  }

  const unavailable: MatchResponse["unavailable"] = [];
  const seenUnavailable = new Set<string>();

  for (const item of result.unavailable ?? []) {
    const brand = String(item.brand ?? "").trim();
    const parent = String(item.parent ?? "").trim();

    if (!brand) continue;

    const key = brand.toLowerCase();
    if (seenUnavailable.has(key)) continue;

    seenUnavailable.add(key);
    unavailable.push({
      brand,
      parent: parent || brand,
    });
  }

  return { matches, unavailable, source };
}

async function matchWithGrok(text: string): Promise<ModelResult> {
  const apiKey = process.env.XAI_API_KEY;
  const model = process.env.XAI_MODEL;

  if (!apiKey || !model) {
    throw new Error("Missing Grok configuration");
  }

  const catalogList = await catalogPromptList();

  const system = `You map everyday brands and apps to tokenized stocks.

Use ONLY these catalog symbols (symbol — name). Never invent symbols:
${catalogList}

Return JSON only with this shape:
{"matches":[{"symbol":"NVDA","why":"short reason"}],"unavailable":[{"brand":"Nike","parent":"Nike"}]}

Rules:
- matches.symbol must be copied exactly from the catalog list above.
- If a brand's parent is not in the catalog, put it in unavailable.
- Do not include symbols that are not in the catalog list.
- Skip brands the user did not mention.`;

  const response = await fetch(
    "https://api.x.ai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: text },
        ],
        response_format: { type: "json_object" },
      }),
    },
  );

  if (!response.ok) {
    throw new Error(`Grok HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };

  const content = payload.choices?.[0]?.message?.content;

  if (!content) {
    throw new Error("Empty Grok response");
  }

  const parsed = JSON.parse(content) as ModelResult;

  return {
    matches: Array.isArray(parsed.matches) ? parsed.matches : [],
    unavailable: Array.isArray(parsed.unavailable)
      ? parsed.unavailable
      : [],
  };
}

export async function POST(request: Request) {
  try {
    let body: MatchRequest;

    try {
      body = (await request.json()) as MatchRequest;
    } catch {
      return jsonError("Invalid JSON body", 400);
    }

    const text =
      typeof body?.text === "string" ? body.text.trim() : "";

    if (!text) {
      return jsonError("text is required", 400);
    }

    let source: MatchResponse["source"] = "local";
    let result: ModelResult | null = null;

    if (process.env.XAI_API_KEY) {
      try {
        result = await matchWithGrok(text);
        source = "grok";
      } catch {
        // Fall back to local brand matching if Grok fails.
        source = "local";
      }
    }
    result ??= await matchLocal(text);

    const response = await applyGuardrail(result, source);

    return Response.json(response);
  } catch {
    return jsonError("Failed to match brands", 500);
  }
}