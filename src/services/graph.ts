import { InteractionRequiredAuthError, PublicClientApplication } from "@azure/msal-browser";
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
        cacheLocation: "sessionStorage"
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
  body?: {
    content?: string;
    contentType?: string;
  };
  from?: {
    emailAddress?: {
      name?: string;
      address?: string;
    };
  };
};

export async function fetchRecentMessages(count: AnalysisWindow, signal?: AbortSignal): Promise<MailMessage[]> {
  if (!msal) {
    throw new Error("Missing VITE_AZURE_CLIENT_ID. Graph is required to scan emails that are not rendered on screen.");
  }

  await msal.initialize();
  const account = msal.getAllAccounts()[0];
  let authResult;
  if (!account) {
    authResult = await msal.loginPopup({ scopes });
  } else {
    try {
      authResult = await msal.acquireTokenSilent({ scopes, account });
    } catch (error) {
      if (!(error instanceof InteractionRequiredAuthError)) {
        throw error;
      }
      authResult = await msal.acquireTokenPopup({ scopes, account });
    }
  }

  const params = new URLSearchParams({
    "$top": String(count === "all" ? 100 : Math.min(100, count)),
    "$select": "id,subject,from,receivedDateTime,bodyPreview,body,isRead,hasAttachments,webLink",
    "$orderby": "receivedDateTime desc"
  });

  const messages: GraphMessage[] = [];
  const maxMessages = count === "all" ? 5000 : count;
  let url: string | undefined = `https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?${params}`;

  while (url && messages.length < maxMessages) {
    const response = await fetch(url, {
      signal,
      headers: {
        Authorization: `Bearer ${authResult.accessToken}`
      }
    });

    if (!response.ok) {
      throw new Error(`Graph returned ${response.status}: ${await response.text()}`);
    }

    const payload = (await response.json()) as { value: GraphMessage[]; "@odata.nextLink"?: string };
    messages.push(...payload.value);
    url = payload["@odata.nextLink"];
  }

  return messages.slice(0, maxMessages).map(toMailMessage);
}

function toMailMessage(message: GraphMessage): MailMessage {
  return {
    id: message.id,
    subject: message.subject || "(no subject)",
    sender: message.from?.emailAddress?.name || message.from?.emailAddress?.address || "Unknown sender",
    senderAddress: message.from?.emailAddress?.address,
    receivedAt: message.receivedDateTime || new Date().toISOString(),
    preview: message.bodyPreview || "",
    body: textFromGraphBody(message.body?.content),
    isRead: message.isRead,
    hasAttachments: message.hasAttachments,
    webLink: message.webLink
  };
}

function textFromGraphBody(content?: string) {
  if (!content) {
    return undefined;
  }

  const document = new DOMParser().parseFromString(content, "text/html");
  const text = document.body.textContent || content;
  return text.replace(/\s+/g, " ").trim() || undefined;
}
