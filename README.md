<div align="center">

# hodlings

**Say it, own it.**

Tell it the brands you use. See which of those companies you can own.

[How it works](#how-it-works) · [Run it locally](#run-it-locally)

<img src="docs/images/homepage.jpg" alt="The hodlings homepage: a mic button and a text box to say or type the brands you use, with examples like Instagram, owned by Meta" width="800">

</div>

---

## What it is

You use brands every day: Netflix, Costco, Roblox, Instagram. Each one belongs to a company, and many of those companies sell shares you can buy.

Press the mic and say something like *"I watch Netflix and shop at Costco."* hodlings finds the company behind each brand and shows you which ones you can buy a piece of today.

## How it works

1. **You talk or type.** You check what it heard before anything is sent.
2. **It finds the companies.** Grok (an AI) matches brands to companies. If Grok is off, the app checks the live stock catalog and looks up who owns each brand on Wikidata, a free public database.
3. **It checks the list.** Only companies in the real, live catalog show up, so you never see a made-up stock.
4. **You see your results.** Save them on your device, have them read aloud, or practice buying.

**Practice.** Start with $100 (not real money) about three months in the past. Buy companies you know, then press Next day or Skip a week to see what really happened to their prices, with a chart for each one. End the run whenever you want to see your best and worst picks.

**Optional: Gmail.** Connect Gmail and hodlings can spot brands in your receipts. It reads only the sender and subject line, never the email itself. You pick which brands to add, and the AI only sees the brand names you choose. [Details](docs/gmail.md)

## Built with

Next.js · React · Tailwind CSS · True Markets · Wikidata · Tiingo · Grok (xAI) · ElevenLabs · Gmail API

## Run it locally

```bash
git clone https://github.com/evu725/hodlings.git
cd hodlings
npm install
cp .env.example .env.local
npm run dev
```

Open <http://localhost:3000>. It works with no keys. Add these to `.env.local` for more features:

| Key | Adds |
| --- | --- |
| `XAI_API_KEY`, `XAI_MODEL` | Smarter brand matching |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` | Reading results aloud |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GMAIL_SESSION_KEY` | Gmail receipts ([setup](docs/gmail.md)) |
| `TIINGO_API_KEY` | Practice trading with real past prices (free key from [Tiingo](https://www.tiingo.com)) |

Voice works best in Chrome. To deploy, import the repo on [Vercel](https://vercel.com) and add the same keys there.

To run the tests (needs Node 22.6 or newer):

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

---

<div align="center">
<sub>Owning a stock means owning a small piece of a company. Its price can go up or down, so start small.</sub>
</div>
