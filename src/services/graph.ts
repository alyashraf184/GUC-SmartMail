import { PublicClientApplication } from "@azure/msal-browser";
import type { AnalysisWindow, MailMessage } from "../types";

const clientId = import.meta.env.VITE_AZURE_CLIENT_ID;
const tenantId = import.meta.env.VITE_AZURE_TENANT_ID ?? "common";
const scopes = ["Mail.Read"];

const msal = clientId
  ? new PublicClientApplication({
      auth: {
        clientId,
        authority: `https://login.microsoftonline.com/${tenantId}`,
        redirectUri: window.location.origin
      },
      cache: {
        cacheLocation: "localStorage"
      }
    })
  : null;

type GraphMessage = {
  id: string;
  subject?: string;
  receivedDateTime?: string;
  webLink?: string;
  isRead?: boolean;
  hasAttachments?: boolean;
  bodyPreview?: string;
  from?: {
    emailAddress?: {
      name?: string;
      address?: string;
    };
  };
};

export async function fetchRecentMessages(count: AnalysisWindow): Promise<MailMessage[]> {
  if (!msal) {
    throw new Error("Missing VITE_AZURE_CLIENT_ID. Using sample inbox instead.");
  }

  await msal.initialize();
  const account = msal.getAllAccounts()[0];
  const authResult = account
    ? await msal.acquireTokenSilent({ scopes, account })
    : await msal.loginPopup({ scopes });

  const params = new URLSearchParams({
    "$top": String(count),
    "$select": "id,subject,from,receivedDateTime,bodyPreview,isRead,hasAttachments,webLink",
    "$orderby": "receivedDateTime desc"
  });

  const response = await fetch(`https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?${params}`, {
    headers: {
      Authorization: `Bearer ${authResult.accessToken}`
    }
  });

  if (!response.ok) {
    throw new Error(`Graph returned ${response.status}: ${await response.text()}`);
  }

  const payload = (await response.json()) as { value: GraphMessage[] };
  return payload.value.map(toMailMessage);
}

function toMailMessage(message: GraphMessage): MailMessage {
  return {
    id: message.id,
    subject: message.subject || "(no subject)",
    sender: message.from?.emailAddress?.name || message.from?.emailAddress?.address || "Unknown sender",
    senderAddress: message.from?.emailAddress?.address,
    receivedAt: message.receivedDateTime || new Date().toISOString(),
    preview: message.bodyPreview || "",
    isRead: message.isRead,
    hasAttachments: message.hasAttachments,
    webLink: message.webLink
  };
}
