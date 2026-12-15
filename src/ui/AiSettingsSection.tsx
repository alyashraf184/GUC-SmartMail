import { ExternalLink, FlaskConical, ListRestart } from "lucide-react";
import { useId, useState } from "react";
import { abortableDelay, cloudProviders, isCloudProvider } from "../ai/provider";
import type { PanelEnv } from "./env";
import type { AiProviderId, AiSettings, PanelSettings } from "./settings";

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
    <section className="settings-section">
      <h2>AI brief</h2>
      <label className="field">
        <span>Provider</span>
        <select value={draft.provider} onChange={(event) => update({ provider: event.target.value as AiProviderId, model: "" })}>
          {providerOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {draft.provider === "chrome" && (
        <p className="settings-copy">
          Uses Gemini Nano inside Chrome, so your mail never leaves this computer. Needs Chrome 138 or newer on a computer that meets Chrome's requirements; the first
          brief downloads the model.
        </p>
      )}

      {cloud && (
        <>
          <p className="settings-copy">{cloud.note}</p>
          {cloud.needsKey && (
            <label className="field">
              <span>API key</span>
              <input
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={draft.apiKey}
                onChange={(event) => update({ apiKey: event.target.value })}
                placeholder="Paste your key"
              />
              <span className="hint">
                Stored only in this browser, never synced.{" "}
                {cloud.keyUrl && (
                  <button type="button" className="link-button" onClick={() => void env.openUrl(cloud.keyUrl!)}>
                    Get a free key <ExternalLink size={11} />
                  </button>
                )}
              </span>
            </label>
          )}
          <label className="field">
            <span>Model</span>
            <input list={listId} spellCheck={false} value={draft.model} onChange={(event) => update({ model: event.target.value })} placeholder={cloud.defaultModel} />
            <datalist id={listId}>
              {models.map((model) => (
                <option key={model} value={model} />
              ))}
            </datalist>
            <span className="hint">Leave empty for {cloud.defaultModel}. Free model lists change often; load the current list if the default stops working.</span>
          </label>
        </>
      )}

      <div className="settings-actions">
        {cloud && (
          <button type="button" className="secondary-button" disabled={busy} onClick={() => void loadModels()}>
            <ListRestart size={14} /> Load models
          </button>
        )}
        {draft.provider !== "off" && (
          <button type="button" className="secondary-button" disabled={busy} onClick={() => void test()}>
            <FlaskConical size={14} /> Test
          </button>
        )}
        <button type="button" className="primary-button" disabled={busy} onClick={() => void save()}>
          Save
        </button>
      </div>

      {status && (
        <p className={`banner ${status.tone}`} role="status">
          {status.text}
        </p>
      )}
    </section>
  );
}
