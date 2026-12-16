# GUC SmartMail

A Chrome/Edge side panel for GUC webmail (`mail.guc.edu.eg`). It reads your newest emails, ranks them by what needs you, finds real deadlines and events in the text, and can write an AI brief of your last X emails.

## Features

- **Inbox**: your newest 25 to 250 emails, ranked by a priority score that combines importance (sender role, your courses, VIP senders, required actions) with urgency (unread, real due dates). Filter by category or unread; expand a card for its dates, to-do items and text; prioritize or mute a sender in one click.
- **Deadlines**: every upcoming deadline and event found in your mail, grouped Today / Tomorrow / This week / Later. Reminder emails about the same thing merge into one entry.
- **Brief**: an AI summary of your last 10, 20, 30 or 50 emails: a short cited overview, a to-do list, and a one-line summary per email.
- **Settings**: your courses, always-prioritize and mute lists, scan size, AI provider, and a button that clears everything SmartMail stored.

## How it reads mail

GUC mail runs on on-premises Exchange Server 2019 with Outlook on the web (OWA). Microsoft Graph can't reach that kind of mailbox, which is why the first version of this project ended up opening every email one by one.

SmartMail instead asks the OWA page you are already signed in to, using the same JSON service OWA uses itself (`/owa/service.svc`):

1. `FindItem` lists the newest N messages in one request (up to 100 per page).
2. `GetItem` fetches plain-text bodies in batches of 20, only for messages it hasn't seen before.
3. Everything is cached in IndexedDB in your browser, so the next scan only fetches new mail.

It never sends your password anywhere, never marks mail as read, and never moves or deletes anything. If your OWA session expires, it tells you to sign in again.

On GUC's server (checked on 2026-12-15) a page of 100 emails lists in about 70 ms and 20 bodies arrive in about 140 ms, so a 100-email first scan takes under a second, and fetching bodies does not change read state.

> The OWA service API is undocumented. The requests match what GUC's server (Exchange 15.1) accepted in that check, and tests run the sync path on fixtures with the same structure. If an Exchange update changes the format, the panel shows "unexpected format" rather than wrong data.

## AI providers

| Provider | Key | Where your email text goes |
| --- | --- | --- |
| Chrome on-device AI (default) | none | Nowhere: Gemini Nano runs inside Chrome. Needs Chrome 138+ on a supported computer; the first brief downloads the model. |
| Groq | free | Groq's servers. Free tier has daily limits. |
| OpenRouter | free | OpenRouter and the free model's host; some free hosts log prompts. |
| Google Gemini | free | Google. On the free tier Google may use prompts to improve its products. |
| Ollama | none | Nowhere: a model on your own computer. Start Ollama with `OLLAMA_ORIGINS=chrome-extension://*`. |

API keys are stored only in this browser's local extension storage and are never synced. Chrome asks for permission the first time SmartMail contacts a cloud provider. Email text is sent to the model fenced and marked as untrusted, and the model's output is shown as plain text only. Due dates in the brief come from SmartMail's own date parser, not from the model.

## Install

```powershell
npm install
npm run build
```

Then in Chrome or Edge:

1. Open `chrome://extensions` (or `edge://extensions`) and turn on Developer mode.
2. Choose **Load unpacked** and pick the `.output/chrome-mv3` folder.
3. Open `https://mail.guc.edu.eg/owa/` and sign in.
4. Click the SmartMail toolbar icon (or press Alt+Shift+M) to open the side panel, then press **Scan inbox**.

In Opera or Opera GX, build with `npm run build:opera` and load `.output/opera-mv3` from `opera://extensions` instead. Opera shows extensions in its own sidebar, and no extension can open that sidebar from a script, so:

- Press Alt+Shift+M, or click the SmartMail icon in the sidebar.
- If the icon isn't there, right-click the sidebar, open **Sidebar setup** and switch on GUC SmartMail under Extensions.
- The toolbar button shows these steps, plus a fallback that opens SmartMail in its own window.

After rebuilding, press the reload button on the extension's card so the browser picks up the new manifest.

## Development

| Command | What it does |
| --- | --- |
| `npm run preview` | The side panel UI at http://127.0.0.1:3000 with sample mail and a sample AI. Nothing contacts GUC or an AI service. A dropdown switches between signed in, signed out, no mail tab and an expiring session. |
| `npm run dev` | Builds the extension in watch mode into `.output/chrome-mv3-dev`; load that folder unpacked. |
| `npm test` | Unit tests (Vitest). |
| `npm run typecheck` | TypeScript in strict mode. |
| `npm run build` / `npm run zip` | Production build / a zip for the Chrome Web Store. |
| `npm run build:opera` | Production build for Opera and Opera GX (sidebar, toolbar popup). |
| `node scripts/make-icons.mjs` | Regenerates the PNG icons from the icon design. |

### Layout

```text
src/
  entrypoints/      background worker (opens the panel), the side panel page, and Opera's toolbar popup
  mail/             OWA protocol, transport (runs inside the mail tab), mail source, incremental sync
  services/         ranking, deadline parsing (chrono-node), summaries, text cleanup
  ai/               provider contract, Chrome on-device and OpenAI-compatible providers, brief pipeline
  store/            IndexedDB caches for mail and AI digests
  ui/               React panel: Inbox, Deadlines, Brief, Settings
  dev/              sample mail, sample AI and the preview page
```

The UI talks to the outside world only through `PanelEnv` (`src/ui/env.ts`): the extension implementation uses OWA, IndexedDB and `chrome.storage`; the preview uses sample data. A future Microsoft 365 migration only needs a Graph-backed `MailSource`.

See [REVAMP_PLAN.md](REVAMP_PLAN.md) for the reasoning behind the rewrite.
