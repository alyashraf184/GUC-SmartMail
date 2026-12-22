# GUC SmartMail

A sidebar inside GUC webmail (`mail.guc.edu.eg`), for Chrome, Edge, Opera and Opera GX. It reads your newest emails and tells you what changed since you last looked, what you have to do, and by when. It docks on the right of the mail page, which shrinks to make room.

![SmartMail docked beside a mail page, showing what arrived since the last visit](docs/screenshots/mail-light.png)

*Every screenshot here uses made-up emails, and the page beside SmartMail is a simple stand-in for GUC mail. No real mail is shown.*

**Jump to:** [Features](#features) · [Install](#install) · [Privacy and security](#privacy-and-security) · [AI providers](#ai-providers) · [How it reads mail](#how-it-reads-mail) · [Development](#development) · [Glossary](#glossary)

## Features

| Today | Coming up, on the same page | Ask |
| --- | --- | --- |
| <img src="docs/screenshots/today.png" width="260" alt="Today page with a numbered brief that links to the source emails"> | <img src="docs/screenshots/coming-up.png" width="260" alt="The Coming up list with a quiz and an exam, and a button that adds every date to a calendar"> | <img src="docs/screenshots/ask.png" width="260" alt="Ask page with a question, its answer and the email behind it"> |

### Today

SmartMail checks for new mail every time you open the sidebar, and when you come back to the mail tab after five minutes or more.

- **Since you last looked**: a short brief of the new mail, where each point links to the emails it came from. You can also ask for your last 10, 20 or 50 emails.
- **To do**: one list of everything your emails ask of you, soonest first. Ticks are remembered.
- **Coming up**: quizzes, exams, lectures and other dates your emails mention that aren't tasks. Save one date, or all of them with your tasks' deadlines, as a calendar file that Google, Outlook and Apple Calendar can open.
- **Changed**: what was moved, postponed or cancelled. The old date is dropped everywhere, so a postponed quiz doesn't show up twice.
- **Worth a look**, then everything else. Emails of one conversation are read as one, and you can show a single course.

Open an email to read it, open it in Outlook, prioritize, mute or hide its sender, or **draft a reply**: say what you want in your own words, and copy the result into Outlook. SmartMail can't send email.

The brief needs an AI. Without one, SmartMail picks the points with its own simple rules. If the AI fails part-way, those rules fill the gaps and the brief says so.

Dates are read from the email text and can be wrong, so check the email before you rely on one. If one is wrong, open the email and remove it there; you can put it back in the same place.

### Ask

Ask something like "When is the next quiz?". SmartMail searches your last 150 emails on your computer, sends only the ones that match (8 at most) to your AI, and shows the emails behind the answer. The older emails are read the first time you open Ask, which takes a second or two. If you ask about time, it also sends one line for each upcoming date: subject, sender and date. Without AI, you get the matching emails.

### Reminders

The number on the toolbar button counts what is due in the next 24 hours. In Settings you can turn on notifications: a day and three hours before a deadline, and an hour before an event. SmartMail doesn't read mail in the background, so reminders only know the dates from the last time you opened it.

### Arabic

Dates, tasks and postponements are found in Arabic emails too, and Ask searches in both languages. Chrome's built-in AI doesn't know Arabic, so those emails get SmartMail's own summary instead.

### Dark mode

The sun/moon switch in the header turns SmartMail **and the whole mail page** dark or light together. Until you use it, both follow your system. Photos in emails keep a natural look (very vivid colours come back a little softer), and Outlook's own dark top bar blends in.

![The same page in dark mode: the mail page and SmartMail are both dark](docs/screenshots/mail-dark.png)

### Settings

- **Ranking**: your courses, senders to always prioritize, and senders to mute.
- **Hidden mail**: senders you never want to see, and a switch that hides anything about music. Hidden mail is left out everywhere, and the Today page tells you how many emails were hidden and why.
- **AI**: which AI to use, with a button to test the connection, and whether it may write the brief by itself. A cloud AI never does that unless you turn it on.
- **Reminders**: notifications before a deadline or event. Off until you turn them on.
- **Shortcut**: shows the keyboard shortcut and lets you change it.
- **Privacy**: clears everything SmartMail saved about your mail.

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
5. SmartMail appears on the right and reads your newest mail.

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
- **Mail stays in your browser.** Emails, AI summaries, ticked tasks and reminder dates are saved on your computer, unencrypted, like the rest of your browser's data. Email text leaves it only if you choose a cloud AI provider.
- **One mailbox at a time.** If someone else signs in to GUC mail in the same browser, SmartMail forgets the first person's mail before showing anything. Saved mail is also dropped after about six months.
- **What syncs.** Your settings (courses, sender lists, scan size, AI choice) are saved in the browser's sync storage, so they can follow you to your other computers if browser sync is on. API keys never sync.
- **Clearing.** **Clear stored mail** removes the saved emails, AI summaries, the brief, ticks and reminders. Your settings and API keys stay until you change them or remove the extension.
- **AI output is not trusted.** Email text is sent to the model marked as untrusted, the reply is shown as plain text only, and due dates come from SmartMail's own date parser, not from the model. An AI can still be wrong, or be misled by a cleverly written email, so check the email before you act.
- **Not reviewed yet.** This is a student project, not an official GUC one, and it hasn't had an outside security review. Get that review, and permission from GUC's IT department, before giving it to other students.

What the extension asks the browser for:

| Permission | Why |
| --- | --- |
| `mail.guc.edu.eg` | To read your mail and show the sidebar there |
| `storage` | To save your settings |
| `alarms` | To wake up for the next reminder, without contacting GUC |
| `notifications` (optional) | Asked for only when you turn reminders on |
| `scripting` | To run the mail requests and add the sidebar inside the GUC mail tab |
| AI provider sites (optional) | Asked for only when you choose that provider |

## AI providers

| Provider | Key | Where your email text goes |
| --- | --- | --- |
| Chrome on-device AI (default) | none | Nowhere: Gemini Nano runs inside Chrome. Needs Chrome 138+ on a supported computer; the first brief downloads the model. Doesn't know Arabic. |
| Groq | free | Groq's servers. The free tier has daily limits. |
| OpenRouter | free | OpenRouter and the free model's host; some free hosts log prompts. |
| Google Gemini | free | Google. On the free tier Google may use prompts to improve its products, so avoid it for private mail. |
| Ollama | none | Nowhere: a model on your own computer. If it refuses to connect, start Ollama with `OLLAMA_ORIGINS=chrome-extension://*`. |

Each provider has its own key, which is only ever sent to that provider. You can also turn the AI off: everything except the written brief, answers in words and reply drafts works without it.

## How it reads mail

GUC mail runs on on-premises Exchange Server 2019 with Outlook on the web (OWA). Microsoft Graph, Microsoft's official way for apps to read mail, can't reach that kind of mailbox. SmartMail instead asks the OWA page you are signed in to, using the same service OWA uses itself (`/owa/service.svc`):

1. `FindItem` lists the newest emails, up to 100 per request.
2. `GetItem` fetches their text in batches of 20, only for emails it hasn't seen before.
3. Everything is cached in IndexedDB in your browser, so the next check only fetches new mail.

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
| `npm run test:e2e` | Builds the extension and tries it in a real browser, against a fake GUC mail server and a fake AI. Needs Google Chrome. |
| `npm run typecheck` | Checks the TypeScript code in strict mode. |
| `npm run build` | Production build, into `.output/chrome-mv3`. |
| `npm run build:edge` / `npm run build:opera` | The same extension, built into `.output/edge-mv3` / `.output/opera-mv3`. |
| `npm audit --omit=dev` | Looks for known security problems in the libraries that ship with the extension. |
| `npm run zip` | A zip for the Chrome Web Store. |
| `node scripts/make-icons.mjs` | Regenerates the PNG icons from the icon design. |

GitHub runs the typecheck, both kinds of tests, the build and the audit on every push (`.github/workflows/checks.yml`).

The browser tests run Chrome without a window, on an empty, throwaway profile, so your own tabs, mail and settings are never touched, and they can't reach the internet. They don't run in Opera GX: it can't be started quietly in the background, so check changes there by hand.

### Layout

```text
e2e/                browser tests, the fake mail server and the fake AI
src/
  entrypoints/      background worker (toolbar button), the content scripts that dock SmartMail in GUC mail and set the page's theme, and the panel page
  background/       the toolbar number and reminders
  dock/             the dock: page layout rules, resize edge, messages, the mail page's dark mode
  mail/             OWA protocol, transport (runs inside the mail tab), mail source, incremental sync
  services/         ranking, dates (chrono-node), changes, conversations, to-do list, search, calendar files, reminders, Arabic, hidden-mail rules
  ai/               provider contract, Chrome on-device and OpenAI-compatible providers, and the brief, questions and reply drafts
  store/            IndexedDB caches for mail and AI digests, and saved ticks, brief and last visit
  ui/               React panel: Today, Ask, Settings
  dev/              sample mail, sample AI and the preview page
```

The UI talks to the outside world only through `PanelEnv` (`src/ui/env.ts`): the extension implementation uses OWA, IndexedDB and `chrome.storage`; the preview uses sample data. A future Microsoft 365 migration only needs a Graph-backed `MailSource`.

See [REVAMP_PLAN.md](REVAMP_PLAN.md) for the reasoning behind the rewrite.

## Glossary

- **OWA**: Outlook on the web, the site GUC mail runs on.
- **Exchange**: Microsoft's mail server software, which stores the mailboxes.
- **Dock**: the SmartMail sidebar inside the mail page.
- **Panel**: the SmartMail interface shown in the dock.
- **Priority score**: importance combined with urgency.
- **VIP sender**: a sender you chose to always prioritize.
- **Muted sender**: a sender you chose to push down the list.
- **Hidden mail**: emails SmartMail leaves out completely, by sender or topic.
- **Brief**: a short summary of your newest emails.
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
- **Calendar file (.ics)**: a small text file with dates, which every calendar app can open.
- **Fixture**: sample data used by the tests.
- **Vitest**: the tool that runs the tests.
- **Unit test**: a check of one small piece of code on its own.
- **End-to-end (e2e) test**: a check of the whole extension in a real browser, clicking through it like a person would.
- **Typecheck**: checking the TypeScript code for type mistakes without running it.
