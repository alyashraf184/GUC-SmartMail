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

## Connect Outlook

Create an Azure app registration and add these environment variables:

```powershell
$env:VITE_AZURE_CLIENT_ID="your-app-client-id"
$env:VITE_AZURE_TENANT_ID="your-tenant-id-or-common"
```

The app currently requests `Mail.Read` through Microsoft Graph. University tenants may require admin approval before this permission works.

## Next Steps

- Add real AI summaries once privacy constraints are agreed.
- Decide whether deployment should be a Microsoft-supported Outlook taskpane or a browser extension/sidebar for the GUC webmail surface.
- Add user rules for boosted senders and ignored newsletters.
- Add due-date extraction and calendar-style views.
- Package/sideload the Outlook manifest for real Outlook testing.
