"use client";

import { useEffect, useRef, useState } from "react";
import SaveDiscoveryButton from "./SaveDiscoveryButton";
import GmailFloatingButton from "./GmailFloatingButton";
import AssetCard from "./AssetCard";
import MicButton from "./MicButton";
import SiteHeader from "./SiteHeader";
import UnavailableList from "./UnavailableList";
import useDiscovery from "@/hooks/useDiscovery";
import { discoveryText } from "@/lib/discovery";
import { toFrontendMatch } from "@/lib/frontend-adapter";

type Phase = "idle" | "listening" | "review" | "loading" | "results";
const EXAMPLES = ["Roblox and Netflix", "Lululemon and Instagram"];
// Shown beside the mic on larger screens: the whole idea at a glance.
// Owners people recognize, in plain words (no ticker symbols here).
const EXAMPLE_OWNERS = [
  ["Instagram", "owned by", "Meta", ""],
  ["Whole Foods", "owned by", "Amazon", ""],
  ["Xbox", "made by", "Microsoft", ""],
];
const MIC_HINTS: Record<Phase, string> = {
  idle: "Tap and tell me what you use", listening: "Listening… tap to stop",
  review: "Check what I heard, then find companies.", loading: "Finding the companies…", results: "",
};

export default function SayItFlow() {
  const { text: transcript, result: apiResult, emailBrands, busy, listening, speechSupported, notice, audioUrl, draftRestored, attachAudio, changeText, changeEmailBrands, startListening: beginListening, stopListening: endListening, findCompanies, createSpeech, saveDraft, reset } = useDiscovery();
  const [reviewing, setReviewing] = useState(false);
  const typed = transcript;
  const setTyped = changeText;
  const result = apiResult ? toFrontendMatch(apiResult) : null;
  const phase: Phase = listening ? "listening" : result ? "results" : busy ? "loading" : reviewing || emailBrands.length || draftRestored ? "review" : "idle";

  // Coming back from /personalize with newly added Gmail brands: run discovery right away.
  const gmailAutoRun = useRef(false);
  useEffect(() => {
    if (gmailAutoRun.current || !emailBrands.length) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("gmail") !== "added") return;
    gmailAutoRun.current = true;
    window.history.replaceState(null, "", "/");
    void findCompanies();
  }, [emailBrands, findCompanies]);

  function startListening() { setReviewing(true); beginListening(); }
  function stopListening() { endListening(); }
  function findStocks(text: string) {
    if (busy || listening) return;
    setReviewing(true);
    changeText(text);
    void findCompanies(text);
  }
  function startOver() { if (busy || listening) return; reset(); setReviewing(false); }
  return (
    <div className="page-wash flex min-h-dvh flex-col">
      <SiteHeader onHome={startOver} disabled={busy || listening} />

      <main
        className={`mx-auto flex w-full max-w-7xl flex-1 flex-col items-center px-[clamp(1rem,4vw,3rem)] py-[1vh] text-center ${
          phase === "idle" ? "justify-center lg:grid lg:grid-cols-[1.05fr_1fr] lg:grid-rows-[1fr_auto_1fr] lg:content-center lg:gap-x-16 lg:text-left" : ""
        }`}
      >
        <h1
          className={`max-w-5xl text-balance font-serif leading-[1.05] transition-all duration-500 ${
            phase === "idle"
              ? "text-[clamp(1.75rem,min(6vw,5.2vh),3.5rem)] lg:col-start-1 lg:row-start-1 lg:self-end lg:text-[clamp(2.75rem,3.8vw,3.75rem)]"
              : "text-3xl sm:text-4xl"
          }`}
        >
          You already invest your time in these companies.{" "}
          <span className="block italic text-accent">Now see which ones you can own.</span>
        </h1>

        {phase === "idle" && <figure className="hidden lg:col-start-1 lg:row-start-2 lg:mt-5 lg:block">
          <figcaption className="text-sm text-faded">For example:</figcaption>
          <ul className="mt-2.5 space-y-1.5">
            {EXAMPLE_OWNERS.map(([brand, relation, company, hint]) => <li key={brand} className="flex items-center gap-3 text-base">
              <span className="w-36 whitespace-nowrap rounded-full border border-rule bg-card/60 px-4 py-1 text-center">{brand}</span>
              <span aria-hidden="true" className="text-faded">→</span>
              <span>{relation} <strong className="font-semibold">{company}</strong>{hint && <span className="text-faded">, {hint}</span>}</span>
            </li>)}
          </ul>
        </figure>}

        {phase !== "results" && (<div className={`mt-[clamp(1rem,3vh,2rem)] flex w-full max-w-xl flex-col items-center rounded-3xl bg-card text-center px-6 py-[clamp(1rem,2.5vh,2rem)] shadow-[0_10px_40px_rgb(63_46_39/0.08)] sm:px-10 ${phase === "idle" ? "lg:col-start-2 lg:row-span-3 lg:row-start-1 lg:mt-0 lg:self-center lg:justify-self-end" : ""}`}>
          <div className="mt-[14px] flex flex-col items-center gap-[calc(0.5vh+12px)]">
            {/* The extra 14px above and below leaves room for the mic's outer ring. */}
            <MicButton
              listening={phase === "listening"}
              disabled={busy || speechSupported === false}
              onClick={phase === "listening" ? stopListening : startListening}
            />
            <p className="text-lg" aria-live="polite">
              {MIC_HINTS[phase]}
            </p>
          </div>
          {speechSupported === false && <p className="mt-2 text-sm text-faded">Voice isn&rsquo;t available in this browser. Type below instead, or try Chrome or Edge.</p>}
          <p role="status" aria-live="polite" className="mt-2 max-w-xl text-sm empty:hidden">{notice}</p>

        {phase === "idle" && (
          <>
            <form
              className="mt-[clamp(0.75rem,2vh,1.5rem)] flex w-full items-center gap-2 rounded-full border border-rule bg-paper p-1.5 pl-5 focus-within:border-ink/40"
              onSubmit={(e) => {
                e.preventDefault();
                findStocks(typed);
              }}
            >
              <label htmlFor="typed" className="sr-only">
                Or type the brands you use
              </label>
              <input
                id="typed"
                value={typed}
                maxLength={2000}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="Or type: “I watch Netflix”"
                className="min-w-0 flex-1 bg-transparent py-2 text-base placeholder:text-faded focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Find companies"
                className="shrink-0 rounded-full bg-accent px-4 py-2.5 text-sm font-semibold text-white hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50 sm:px-5"
                disabled={!discoveryText(typed, emailBrands)}
              >
                <span aria-hidden="true" className="sm:hidden">→</span>
                <span aria-hidden="true" className="hidden sm:inline">Find companies</span>
              </button>
            </form>

            <div className="mt-[clamp(0.75rem,2vh,1.5rem)] flex w-full flex-col items-center gap-2">
              <span className="text-sm text-faded">
                Not sure what to say? Try one:
              </span>
              <div className="flex flex-wrap justify-center gap-2">
                {EXAMPLES.map((example) => (
                  <button
                    key={example}
                    type="button"
                    onClick={() => findStocks(example)}
                    className="rounded-full border border-rule bg-card px-4 py-2 text-sm hover:border-ink/40"
                  >
                    {example}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {phase === "listening" && (
          <p className="mt-10 max-w-xl font-mono text-lg">
            {transcript}
            <span className="caret ml-0.5 inline-block h-5 w-2 translate-y-0.5 bg-ink" />
          </p>
        )}

        {phase === "review" && (
          <form className="mt-10 w-full max-w-xl text-left" onSubmit={event => {
            event.preventDefault();
            findStocks(transcript);
          }}>
            <label
              htmlFor="transcript"
              className="font-mono text-xs text-faded"
            >
              What I heard
            </label>
            <textarea
              id="transcript"
              value={transcript}
              maxLength={2000}
              onChange={(e) => changeText(e.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  if (discoveryText(transcript, emailBrands)) event.currentTarget.form?.requestSubmit();
                }
              }}
              rows={3}
              className="mt-2 w-full resize-none rounded-sm border border-rule bg-card p-4 font-mono text-base focus:border-ink focus:outline-none"
            />
            {!!emailBrands.length && <p className="mt-2 text-sm">Plus from Gmail: {emailBrands.join(", ")}</p>}
            <p className="mt-2 text-xs text-faded">Press Enter to find companies · Shift+Enter for a new line</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={!discoveryText(transcript, emailBrands)}
                className="rounded-full bg-accent px-6 py-3 text-sm font-semibold text-white hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Find companies
              </button>
              <button
                type="button"
                onClick={startListening}
                className="rounded-full border border-rule px-6 py-3 text-sm hover:border-ink/40"
              >
                Say it again
              </button>
            </div>
          </form>
        )}

        {phase === "loading" && (
          <div className="mt-10 w-full max-w-sm space-y-3 text-left font-mono text-xs text-faded">
            {["Reading your brands", "Finding who owns them", "Checking which ones you can own"].map(
              (step, i) => (
                <p
                  key={step}
                  className="flex animate-pulse justify-between border-b border-dashed border-rule pb-2"
                  style={{ animationDelay: `${i * 200}ms` }}
                >
                  <span>{step}</span>
                  <span>…</span>
                </p>
              ),
            )}
          </div>
        )}

        </div>)}

        {phase === "idle" && <ol aria-label="How it works" className="mt-[clamp(0.75rem,2vh,1.75rem)] flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-sm text-faded lg:col-start-1 lg:row-start-3 lg:mt-6 lg:flex-col lg:items-start lg:justify-start lg:self-start lg:gap-y-2 lg:text-base">
          {["Tell us what you use", "See who owns it", "Practice with $100 (not real money)"].map((step, i) => <li key={step} className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-grid size-6 place-items-center rounded-full bg-card text-xs font-semibold text-ink">{i + 1}</span>{step}
          </li>)}
        </ol>}

        {phase === "results" && result && (
          <div className="mt-10 w-full text-left">
            <p className="font-mono text-xs text-faded">
              {transcript.trim() ? "You said" : "Your brands"}
            </p>
            {transcript.trim() && <p className="mt-1 font-mono text-sm">&ldquo;{transcript}&rdquo;</p>}
            {!!emailBrands.length && <p className="mt-1 font-mono text-sm">From Gmail: {emailBrands.join(", ")}</p>}

            <p className="mt-6 font-serif text-3xl leading-tight" aria-live="polite">
              {result.spokenSummary}
            </p>

            {apiResult?.source === "grok" && <p className="mt-3 text-xs text-faded">Explanations written by AI (Grok).</p>}
            {!!result.available.length && <SaveDiscoveryButton key={result.available.map(asset => asset.symbol).join(",")} companies={result.available.map(asset => ({ symbol: asset.ticker, company: asset.company, why: asset.why }))} />}
            <button type="button" disabled={busy} onClick={createSpeech} className="mt-4 rounded-full border border-rule bg-card px-5 py-3 text-sm disabled:opacity-40">{busy ? "Creating audio…" : "Read it out loud"}</button>
            {audioUrl && <audio ref={attachAudio} controls src={audioUrl} className="mt-4 w-full" aria-label="Spoken discovery summary" />}

            {result.available.length > 0 && (
              <section className="mt-8">
                <h2 className="font-mono text-xs text-faded">
                  Companies to explore · {result.available.length}
                </h2>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  {result.available.map((asset) => (
                    <AssetCard key={asset.assetId} asset={asset} />
                  ))}
                </div>
              </section>
            )}

            <UnavailableList brands={result.unavailable} />

            <button
              type="button"
              onClick={startOver}
              className="mt-10 rounded-full border border-rule bg-card px-6 py-3 text-sm hover:border-ink/40"
            >
              ← Start over
            </button>
          </div>
        )}
      </main>

      <footer className="mx-auto mb-3 mt-[clamp(0.75rem,2vh,2rem)] w-full max-w-3xl space-y-1.5 px-[clamp(1rem,4vw,3rem)] text-center text-xs text-faded">
        {!!emailBrands.length && <p>{emailBrands.length} reviewed Gmail {emailBrands.length === 1 ? "brand" : "brands"} included. <button type="button" disabled={busy || listening} onClick={() => { changeEmailBrands([]); setReviewing(true); }} className="underline disabled:opacity-40">Clear</button></p>}
        <details className="mx-auto max-w-xl pr-14 sm:pr-0">
          <summary className="cursor-pointer list-none">For learning only, not investment advice · <span className="underline underline-offset-4">How we use your words</span></summary>
          <p className="mt-2">Voice uses your browser&rsquo;s speech service, and only starts when you tap the mic. Brand names you say or type may be looked up with Grok or Wikidata to find who owns them.</p>
        </details>
      </footer>
      <GmailFloatingButton disabled={busy || listening} onNavigate={saveDraft} />
    </div>
  );
}
