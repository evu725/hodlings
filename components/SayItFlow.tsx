"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import SaveDiscoveryButton from "./SaveDiscoveryButton";
import GmailFloatingButton from "./GmailFloatingButton";
import AssetCard from "./AssetCard";
import MicButton from "./MicButton";
import UnavailableList from "./UnavailableList";
import useDiscovery from "@/hooks/useDiscovery";
import { discoveryText } from "@/lib/discovery";
import { toFrontendMatch } from "@/lib/frontend-adapter";

type Phase = "idle" | "listening" | "review" | "loading" | "results";
const EXAMPLES = ["I play Roblox and watch Netflix", "I shop at Lululemon and use Instagram"];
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
      <header className="flex w-full items-center justify-center px-[clamp(1rem,4vw,3rem)] py-[clamp(0.75rem,2.5vh,1.5rem)]">
        <button
          type="button"
          onClick={startOver}
          disabled={busy || listening}
          aria-label="hodlings, start over"
          className="font-serif text-[clamp(1.75rem,3vw,2.25rem)] hover:text-faded"
        >
          hodlings
        </button>
      </header>

      <main
        className={`mx-auto flex w-full max-w-6xl flex-1 flex-col items-center px-[clamp(1rem,4vw,3rem)] py-[2vh] text-center ${
          phase === "idle" ? "justify-center" : ""
        }`}
      >
        <h1
          className={`max-w-5xl text-balance font-serif leading-[1.05] transition-all duration-500 ${
            phase === "idle"
              ? "text-[clamp(2rem,min(7vw,6.5vh),4.75rem)]"
              : "text-3xl sm:text-4xl"
          }`}
        >
          You already invest your time in these companies.{" "}
          <span className="block italic">Now see which ones you can own.</span>
        </h1>

        {phase === "idle" && <p className="mt-4 max-w-xl text-balance text-lg text-faded">
          Tell us the apps and stores you use. We&rsquo;ll show you the companies behind them, and you can practice investing with $100 (not real money).
        </p>}

        {phase !== "results" && (<div className="mt-8 flex w-full max-w-xl flex-col items-center rounded-3xl bg-card px-6 py-8 shadow-[0_10px_40px_rgb(63_46_39/0.08)] sm:px-10">
          <div className="mt-[14px] flex flex-col items-center gap-[calc(1vh+14px)]">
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
              className="mt-6 flex w-full items-center gap-2 rounded-full border border-rule bg-paper p-1.5 pl-5 focus-within:border-ink/40"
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
                className="shrink-0 rounded-full bg-ink px-4 py-2.5 text-sm font-semibold text-paper hover:bg-ink/85 disabled:opacity-30 sm:px-5"
                disabled={!discoveryText(typed, emailBrands)}
              >
                <span aria-hidden="true" className="sm:hidden">→</span>
                <span aria-hidden="true" className="hidden sm:inline">Find companies</span>
              </button>
            </form>

            <div className="mt-6 flex w-full flex-col items-center gap-2">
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
                className="rounded-full bg-ink px-6 py-3 text-sm font-semibold text-paper hover:bg-ink/85 disabled:opacity-40"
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

        {phase === "idle" && <ol className="mt-10 grid w-full max-w-3xl gap-4 text-left sm:grid-cols-3">
          {[
            ["Tell us what you use", "Say or type the apps, games and stores in your life."],
            ["See who owns them", "We find the company behind each brand, like Instagram → Meta."],
            ["Practice with $100", "Buy a piece with $100 that isn't real money, then watch what really happened."],
          ].map(([title, body], i) => <li key={title} className="rounded-3xl bg-card/70 p-5">
            <p className="text-sm font-semibold"><span className="mr-2 inline-grid size-7 place-items-center rounded-full bg-blush text-sm">{i + 1}</span>{title}</p>
            <p className="mt-2 text-sm text-faded">{body}</p>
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

      <footer className="mx-auto mb-8 mt-10 w-full max-w-3xl space-y-3 px-[clamp(1rem,4vw,3rem)] pb-16 text-center text-xs text-faded sm:pb-0">
        <p className="space-x-4"><Link href="/saved" className="underline underline-offset-4">Saved discoveries</Link><Link href="/practice" className="underline underline-offset-4">Practice portfolio</Link></p>
        {!!emailBrands.length && <p>{emailBrands.length} reviewed Gmail {emailBrands.length === 1 ? "brand" : "brands"} included. <button type="button" disabled={busy || listening} onClick={() => { changeEmailBrands([]); setReviewing(true); }} className="underline disabled:opacity-40">Clear</button></p>}
        <p>For learning only, not investment advice. Voice uses your browser&rsquo;s speech service, and brand names may be looked up with Grok or Wikidata.</p>
      </footer>
      <GmailFloatingButton disabled={busy || listening} onNavigate={saveDraft} />
    </div>
  );
}
