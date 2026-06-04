# GUC SmartMail

Outlook add-in prototype for university email triage. It ranks recent messages by urgency, summarizes previews, extracts action items, and groups mail into practical buckets such as deadlines, replies, academic messages, announcements, and low priority items.

## Current MVP

- Vite + React assistant panel UI.
- Browser preview that keeps a mock mail client visible and docks SmartMail on the right.
- Mock inbox for design and local testing.
- Microsoft Graph service for reading recent inbox messages once Azure app settings are configured.
- Rule-based ranking/classification that can later be replaced or augmented by an AI summarizer.

## Product Shape

GUC SmartMail is not meant to replace the mail page. The intended experience is:

1. The normal GUC/Outlook mail page loads as usual.
2. The user opens SmartMail from Outlook add-ins or from an injected sidebar.
3. SmartMail appears as a compact right-side assistant panel.
4. The panel scans recent messages, ranks the important ones, extracts actions, and lets the user jump between categories.

The local browser preview includes a simplified mail page behind the panel so the layout can be judged before Outlook sideloading or browser-extension injection.

## Run Locally

```powershell
npm install
npm run dev
```

Open `https://localhost:3000` for Outlook sideloading, or `http://127.0.0.1:3000` for quick browser preview.

## Build Browser Extension

The browser extension targets the GUC webmail page:

```text
https://mail.guc.edu.eg/owa/*
```

Build the loadable extension folder:

```powershell
npm run build:extension
```

Then load `dist-extension` in Chrome or Edge:

1. Open `edge://extensions` or `chrome://extensions`.
2. Enable Developer mode.
3. Choose Load unpacked.
4. Select `C:\Users\blob\Desktop\GUC SmartMail\dist-extension`.
5. Open `https://mail.guc.edu.eg/owa/#path=/mail`.

The extension injects a SmartMail sidebar iframe on the right side of the GUC mail page without covering the top notification, settings, help, and profile icons. It activates only on the mail view, not on login/auth pages. When open, the sidebar reserves space on the right so the mailbox content is squeezed left instead of being covered. In extension mode, SmartMail starts empty, scans live mail-list rows from the GUC page, and sends those messages into the same local analyzer used by the preview app.

Current extension behavior:

- Analyze requests a live scan from the GUC mail page instead of using sample data.
- The content script starts from the top of the inbox list, scrolls the mail list container to collect more recently loaded rows, then restores the original scroll position.
- SmartMail cards keep a source-row reference; selecting a card opens the corresponding email in the original GUC mail page.
- Local summaries prioritize action/deadline sentences. Real hosted AI summarization can be added later behind a backend/API boundary; no API key should be embedded directly in the extension.

## Connect Outlook

Create an Azure app registration and add these environment variables:

```powershell
$env:VITE_AZURE_CLIENT_ID="your-app-client-id"
$env:VITE_AZURE_TENANT_ID="your-tenant-id-or-common"
```

The app currently requests `Mail.Read` through Microsoft Graph. University tenants may require admin approval before this permission works.

## Next Steps

- Add real AI summaries once privacy constraints are agreed.
- Calibrate DOM extraction against the live GUC mail page if sender/subject/preview parsing needs adjustment.
- Add safe confirmed mailbox actions such as flag/pin and archive after live OWA command selectors are verified.
- Add hosted AI summarization once the privacy/API boundary is chosen.
- Add user rules for boosted senders and ignored newsletters.
- Add due-date extraction and calendar-style views.
- Package/sideload the Outlook manifest for real Outlook testing.
