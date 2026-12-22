import { FlaskConical, ListRestart } from "lucide-react";
import { useId, useState } from "react";
import { abortableDelay, cloudProviders, isCloudProvider } from "../ai/provider";
import type { PanelEnv } from "./env";
import { writesByItself, type AiProviderId, type AiSettings, type PanelSettings } from "./settings";

const providerOptions: Array<{ id: AiProviderId; label: string }> = [
  { id: "chrome", label: "Chrome on-device AI (private, no key)" },
  { id: "groq", label: "Groq (free key)" },
  { id: "openrouter", label: "OpenRouter (free key)" },
  { id: "gemini", label: "Google Gemini (free key)" },
  { id: "ollama", label: "Ollama on this computer" },
  { id: "off", label: "Off" }
];

/** Model ids that can't write text (speech, embeddings, images, safety filters). */
const nonChatModel = /embed|whisper|tts|guard|moderation|imagen|image|audio|veo|aqa|transcribe/i;

export function AiSettingsSection({ env, settings, onSave }: { env: PanelEnv; settings: PanelSettings; onSave: (settings: PanelSettings) => Promise<void> }) {
  const [draft, setDraft] = useState<AiSettings>(settings.ai);
  const [models, setModels] = useState<string[]>([]);
  const [status, setStatus] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const listId = useId();
  const ids = { provider: useId(), key: useId(), model: useId(), auto: useId() };
  const cloud = isCloudProvider(draft.provider) ? cloudProviders[draft.provider] : undefined;

  const update = (patch: Partial<AiSettings>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setStatus(null);
  };

  /** Asks for the provider's host permission; must be the first await in a click handler. */
  const permit = async () => {
    const granted = await env.requestAiPermission(draft);
    if (!granted) {
      setStatus({ tone: "error", text: `Without permission SmartMail can't contact ${cloud?.label ?? "the provider"}.` });
    }
    return granted;
  };

  const save = async () => {
    const granted = await permit();
    await onSave({ ...settings, ai: draft });
    if (granted) {
      setStatus({ tone: "info", text: "Saved." });
    }
  };

  const loadModels = async () => {
    if (!(await permit())) {
      return;
    }
    setBusy(true);
    try {
      const provider = env.createAiProvider(draft);
      const ids = (await provider?.listModels?.()) ?? [];
      const usable = ids.filter((id) => !nonChatModel.test(id));
      setModels(usable);
      setStatus({ tone: "info", text: usable.length > 0 ? `${usable.length} models available. Pick one in the Model field.` : "The provider listed no models." });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "Couldn't load models." });
    } finally {
      setBusy(false);
    }
  };

  const test = async () => {
    if (!(await permit())) {
      return;
    }
    setBusy(true);
    setStatus({ tone: "info", text: "Testing..." });
    const controller = new AbortController();
    try {
      const provider = env.createAiProvider(draft);
      if (!provider) {
        setStatus({ tone: "info", text: "AI is off." });
        return;
      }
      const availability = await provider.availability();
      if (availability.status === "unavailable") {
        throw new Error(availability.reason);
      }
      if (availability.status === "needsKey") {
        throw new Error("Add an API key first.");
      }
      const reply = await Promise.race([
        provider.generate({
          system: "You are a connection test. Reply with the single word OK.",
          prompt: "Reply with OK.",
          signal: controller.signal,
          onDownloadProgress: (fraction) => setStatus({ tone: "info", text: `Downloading Chrome's on-device model... ${Math.round(fraction * 100)}%` })
        }),
        abortableDelay(availability.status === "ready" ? 45_000 : 600_000, controller.signal).then(() => {
          throw new Error("The provider took too long to answer.");
        })
      ]);
      setStatus({ tone: "info", text: `Working. ${provider.label} replied "${reply.trim().slice(0, 40)}".` });
    } catch (error) {
      setStatus({ tone: "error", text: error instanceof Error ? error.message : "The test failed." });
    } finally {
      controller.abort();
      setBusy(false);
    }
  };

  return (
    <section className="panel-card" aria-labelledby="set-ai">
      <h2 id="set-ai">AI</h2>
      <div className="field">
        <label htmlFor={ids.provider}>Provider</label>
        <select
          id={ids.provider}
          className="select"
          value={draft.provider}
          onChange={(event) => {
            // Permission to start by itself was given to one provider, so it doesn't carry over to the next.
            update({ provider: event.target.value as AiProviderId, model: "", autoWrite: undefined });
            setModels([]);
          }}
        >
          {providerOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      {draft.provider === "chrome" && (
        <p className="copy">
          Uses Gemini Nano inside Chrome, so your mail never leaves this computer. Needs Chrome 138 or newer on a computer that meets Chrome's requirements; the first
          brief downloads the model. It doesn't know Arabic: those emails get SmartMail's own summary instead.
        </p>
      )}

      {cloud && (
        <>
          <p className="copy">{cloud.note}</p>
          {cloud.needsKey && (
            <div className="field">
              <label htmlFor={ids.key}>API key</label>
              <input
                id={ids.key}
                className="input"
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={draft.apiKeys[draft.provider] ?? ""}
                onChange={(event) => update({ apiKeys: { ...draft.apiKeys, [draft.provider]: event.target.value } })}
                placeholder={`Paste your ${cloud.label} key`}
              />
              <p className="hint">
                Stored in this browser only, never synced, and only ever sent to {cloud.label}.{" "}
                {cloud.keyUrl && (
                  <button type="button" className="link" onClick={() => void env.openUrl(cloud.keyUrl!)}>
                    Get a free key
                  </button>
                )}
              </p>
            </div>
          )}
          <div className="field">
            <label htmlFor={ids.model}>Model</label>
            <input id={ids.model} className="input num" list={listId} spellCheck={false} value={draft.model} onChange={(event) => update({ model: event.target.value })} placeholder={cloud.defaultModel} />
            <datalist id={listId}>
              {models.map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
            <p className="hint">Leave empty for {cloud.defaultModel}. Free model lists change often; load the current list if the default stops working.</p>
          </div>
        </>
      )}

      {draft.provider !== "off" && (
        <label className="check" htmlFor={ids.auto}>
          <input id={ids.auto} type="checkbox" checked={writesByItself(draft)} onChange={(event) => update({ autoWrite: event.target.checked })} />
          <span>
            Write the brief by itself when there is new mail
            {cloud?.needsKey ? `. New emails are then sent to ${cloud.label} without asking each time.` : ""}
          </span>
        </label>
      )}

      <div className="card-actions">
        <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => void save()}>
          Save provider
        </button>
        {draft.provider !== "off" && (
          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void test()}>
            <FlaskConical size={15} aria-hidden="true" /> Test
          </button>
        )}
        {cloud && (
          <button type="button" className="btn btn--quiet" disabled={busy} onClick={() => void loadModels()}>
            <ListRestart size={15} aria-hidden="true" /> Load models
          </button>
        )}
      </div>

      {status && (
        <p className={status.tone === "error" ? "banner banner--error" : "banner"} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}
