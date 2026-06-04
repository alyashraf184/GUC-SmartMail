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

The extension injects a SmartMail sidebar iframe on the right side of the GUC mail page without covering the top notification, settings, help, and profile icons. In extension mode, SmartMail starts empty, scans visible live mail-list rows from the GUC page, and sends those messages into the same local rule-based analyzer used by the preview app.

## Connect Outlook

Create an Azure app registration and add these environment variables:

```powershell
$env:VITE_AZURE_CLIENT_ID="your-app-client-id"
$env:VITE_AZURE_TENANT_ID="your-tenant-id-or-common"
```

The app currently requests `Mail.Read` through Microsoft Graph. University tenants may require admin approval before this permission works.

## Next Steps

- Add real AI summaries once privacy constraints are agreed.
- Improve DOM extraction against the live GUC mail page after testing the first injected extension.
- Add user rules for boosted senders and ignored newsletters.
- Add due-date extraction and calendar-style views.
- Package/sideload the Outlook manifest for real Outlook testing.
