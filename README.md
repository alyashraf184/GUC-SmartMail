# GUC SmartMail

A sidebar inside GUC webmail (`mail.guc.edu.eg`), for Chrome, Edge, Opera and Opera GX. It reads your newest emails, ranks them by what needs you, finds the real deadlines in the text, and can write an AI brief of the latest ones. It docks on the right of the mail page, which shrinks to make room.

![SmartMail docked beside a mail page, with the inbox ranked by priority](docs/screenshots/mail-light.png)

*Every screenshot here uses made-up emails, and the page beside SmartMail is a simple stand-in for GUC mail. No real mail is shown.*

**Jump to:** [Features](#features) · [Install](#install) · [Privacy and security](#privacy-and-security) · [AI providers](#ai-providers) · [How it reads mail](#how-it-reads-mail) · [Development](#development) · [Glossary](#glossary)

## Features

| Deadlines | Brief | Hidden mail |
| --- | --- | --- |
| <img src="docs/screenshots/deadlines.png" width="260" alt="Deadlines tab, grouped into Tomorrow and This week"> | <img src="docs/screenshots/brief.png" width="260" alt="Brief tab with a numbered overview that links to the source emails"> | <img src="docs/screenshots/hidden-mail.png" width="260" alt="Hidden mail settings with a list of senders and a music checkbox"> |

### Inbox

Your newest 25, 50, 100 or 250 emails, grouped into **Needs you**, **Worth a look** and **Everything else**. Each email gets a priority score out of 100 that combines importance (who sent it, your courses, senders you prioritize, required actions) with urgency (unread, real due dates).

- Filter by unread, by emails with a date, or by category.
- Expand an email to see its dates, to-do items and text, or open it in Outlook.
- Prioritize or mute a sender in one click.

### Deadlines

Every upcoming deadline and event found in your mail, grouped Today / Tomorrow / This week / Later. Reminder emails about the same thing merge into one entry. Dates are read from the email text and can be wrong, so check the email before you rely on one.

### Brief

An AI summary of your last 10, 20, 30 or 50 emails:

- **What matters**: a short overview, where each point links to the emails it came from.
- **To do**: a checklist of what those emails ask of you.
- **Email by email**: a short summary of each one, most important first.

If the AI fails part-way, the brief still finishes: SmartMail fills in its own simpler summaries and tells you it did.

### Dark mode

The sun/moon switch in the header turns SmartMail **and the whole mail page** dark or light together. Until you use it, both follow your system. Photos in emails keep a natural look (very vivid colours come back a little softer), and Outlook's own dark top bar blends in.

![The same page in dark mode: the mail page and SmartMail are both dark](docs/screenshots/mail-dark.png)

### Settings

- **Ranking**: your courses, senders to always prioritize, and senders to mute.
- **Hidden mail**: senders you never want to see, and a switch that hides anything about music. Hidden mail is left out of the inbox, the deadlines and the brief.
- **AI brief**: which AI writes it, with a button to test the connection.
- **Shortcut**: shows the keyboard shortcut and lets you change it.
- **Privacy**: clears the stored mail and AI summaries.

> [!IMPORTANT]
> Some mail is hidden from the start: the English Center, German Center, OnSpot, SCAD, GUC Library and Travel Office, plus anything about music. If you need any of these, remove them under **Settings > Hidden mail**.

## Install

You need [Node.js](https://nodejs.org/) 22 or newer (it runs the build tools) and [Git](https://git-scm.com/) (it downloads the code).

1. Download the code and build the extension:

   ```powershell
   git clone https://github.com/alyashraf184/GUC-SmartMail.git
   cd GUC-SmartMail
   npm install
   npm run build
   ```

2. Open your browser's extensions page (`chrome://extensions`, `edge://extensions` or `opera://extensions`) and turn on **Developer mode**.
3. Choose **Load unpacked** and pick the `.output/chrome-mv3` folder. The same folder works in all four browsers.
4. Open `https://mail.guc.edu.eg/owa/` and sign in.
5. SmartMail appears on the right. Press **Scan inbox**.

After rebuilding, press the reload button on the extension's card so the browser picks up the new version.

### Using the sidebar

| To | Do this |
| --- | --- |
| Hide it | The hide button in its header, the toolbar icon, or Alt+Shift+M |
| Bring it back | The SmartMail tab on the right edge, the toolbar icon, or Alt+Shift+M |
| Resize it | Drag its left edge |
| Reach it from another tab | Click the toolbar icon: it switches to GUC mail, or opens it |

It remembers its width and whether it was open.

## Privacy and security

- **Read-only.** SmartMail never marks mail as read, and never moves, deletes or sends anything.
- **No password.** It uses the mail page you are already signed in to, and never sees or sends your password.
- **Mail stays in your browser.** Emails and AI summaries are cached on your computer. Email text leaves it only if you choose a cloud AI provider.
- **What syncs.** Your settings (courses, sender lists, scan size, AI choice) are saved in the browser's sync storage, so they can follow you to your other computers if browser sync is on. API keys never sync.
- **Clearing.** **Clear stored mail** removes cached emails and AI summaries. Your settings and API key stay until you change them or remove the extension.
- **AI output is not trusted.** Email text is sent to the model marked as untrusted, the reply is shown as plain text only, and due dates come from SmartMail's own date parser, not from the model.

What the extension asks the browser for:

| Permission | Why |
| --- | --- |
| `mail.guc.edu.eg` | To read your mail and show the sidebar there |
| `storage` | To save your settings |
| `scripting` | To run the mail requests and add the sidebar inside the GUC mail tab |
| AI provider sites (optional) | Asked for only when you choose that provider |

## AI providers

| Provider | Key | Where your email text goes |
| --- | --- | --- |
| Chrome on-device AI (default) | none | Nowhere: Gemini Nano runs inside Chrome. Needs Chrome 138+ on a supported computer; the first brief downloads the model. |
| Groq | free | Groq's servers. The free tier has daily limits. |
| OpenRouter | free | OpenRouter and the free model's host; some free hosts log prompts. |
| Google Gemini | free | Google. On the free tier Google may use prompts to improve its products, so avoid it for private mail. |
| Ollama | none | Nowhere: a model on your own computer. If it refuses to connect, start Ollama with `OLLAMA_ORIGINS=chrome-extension://*`. |

You can also turn the AI off. The inbox and deadlines don't need it.

## How it reads mail

GUC mail runs on on-premises Exchange Server 2019 with Outlook on the web (OWA). Microsoft Graph, Microsoft's official way for apps to read mail, can't reach that kind of mailbox. SmartMail instead asks the OWA page you are signed in to, using the same service OWA uses itself (`/owa/service.svc`):

1. `FindItem` lists the newest emails, up to 100 per request.
2. `GetItem` fetches their text in batches of 20, only for emails it hasn't seen before.
3. Everything is cached in IndexedDB in your browser, so the next scan only fetches new mail.

On GUC's server (checked on 2026-12-15) a page of 100 emails lists in about 70 ms and 20 bodies arrive in about 140 ms, so a 100-email first scan takes under a second. If your session expires, SmartMail tells you to sign in again.

> [!NOTE]
> The OWA service is undocumented. The requests match what GUC's server (Exchange 15.1) accepted in that check, and tests run on fixtures with the same structure. If an Exchange update changes the format, the panel shows "unexpected format" rather than wrong data.

## Development

To try the interface without signing in to anything, run `npm run preview` and open one of these:

- http://127.0.0.1:3000: the panel with sample mail and a sample AI. Nothing contacts GUC or an AI service. A dropdown switches between signed in, signed out, no mail tab and an expiring session.
- http://127.0.0.1:3000/dock.html: the sidebar on a mock GUC mail page, to check how the page makes room and how dark mode looks.

| Command | What it does |
| --- | --- |
| `npm run preview` | Starts the two preview pages above. |
| `npm run dev` | Builds the extension into `.output/chrome-mv3-dev` and rebuilds it as you edit; load that folder unpacked. |
| `npm test` | Unit tests (Vitest). |
| `npm run typecheck` | Checks the TypeScript code in strict mode. |
| `npm run build` | Production build, into `.output/chrome-mv3`. |
| `npm run build:edge` / `npm run build:opera` | The same extension, built into `.output/edge-mv3` / `.output/opera-mv3`. |
| `npm run zip` | A zip for the Chrome Web Store. |
| `node scripts/make-icons.mjs` | Regenerates the PNG icons from the icon design. |

### Layout

```text
src/
  entrypoints/      background worker (toolbar button), the content scripts that dock SmartMail in GUC mail and set the page's theme, and the panel page
  dock/             the dock: page layout rules, resize edge, messages, the mail page's dark mode
  mail/             OWA protocol, transport (runs inside the mail tab), mail source, incremental sync
  services/         ranking, hidden-mail rules, deadline parsing (chrono-node), summaries, text cleanup
  ai/               provider contract, Chrome on-device and OpenAI-compatible providers, brief pipeline
  store/            IndexedDB caches for mail and AI digests
  ui/               React panel: Inbox, Deadlines, Brief, Settings
  dev/              sample mail, sample AI and the preview page
```

The UI talks to the outside world only through `PanelEnv` (`src/ui/env.ts`): the extension implementation uses OWA, IndexedDB and `chrome.storage`; the preview uses sample data. A future Microsoft 365 migration only needs a Graph-backed `MailSource`.

See [REVAMP_PLAN.md](REVAMP_PLAN.md) for the reasoning behind the rewrite.

## Glossary

- **OWA**: Outlook on the web, the site GUC mail runs on.
- **Exchange**: Microsoft's mail server software, which stores the mailboxes.
- **Dock**: the SmartMail sidebar inside the mail page.
- **Panel**: the SmartMail interface shown in the dock.
- **Scan**: fetching and ranking your newest emails.
- **Priority score**: importance combined with urgency.
- **VIP sender**: a sender you chose to always prioritize.
- **Muted sender**: a sender you chose to push down the list.
- **Hidden mail**: emails SmartMail leaves out completely, by sender or topic.
- **Brief**: an AI summary of your last few emails.
- **Digest**: the saved AI summary of a single email.
- **Provider**: the service or program that runs the AI model.
- **API key**: a secret code that lets an app use an online service.
- **Gemini Nano**: the small AI model that runs inside Chrome.
- **Ollama**: a program that runs AI models on your own computer.
- **IndexedDB**: a database built into the browser, used here as a cache.
- **Cache**: saved data that avoids fetching the same thing twice.
- **Content script**: extension code that runs inside a web page.
- **Background worker**: extension code that runs outside any page.
- **Manifest**: the file that tells the browser what an extension needs.
- **Load unpacked**: installing an extension from a folder on your computer.
- **Fixture**: sample data used by the tests.
- **Vitest**: the tool that runs the unit tests.
- **Typecheck**: checking the TypeScript code for type mistakes without running it.
