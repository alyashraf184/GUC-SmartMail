import { describe, expect, it } from "vitest";
import { OwaServiceError } from "../mail/owaProtocol";
import type { MailMessage } from "../types";
import { describeProgress, describeSyncError, initialSyncState, syncReducer, type SyncState } from "./syncState";

const message = (id: string): MailMessage => ({ id, subject: id, sender: "S", receivedAt: "2026-12-15T00:00:00.000Z", preview: "" });

describe("syncReducer", () => {
  it("shows cached mail until a live sync lands", () => {
    let state = syncReducer(initialSyncState, { type: "cacheLoaded", messages: [message("cached")], lastSyncedAt: 1 });
    expect(state).toMatchObject({ origin: "cache", phase: "idle" });

    state = syncReducer(state, { type: "started" });
    state = syncReducer(state, { type: "succeeded", messages: [message("live")], at: 2, stats: { fetched: 1, fromCache: 0 } });
    state = syncReducer(state, { type: "cacheLoaded", messages: [message("late cache")] });

    expect(state.messages.map((entry) => entry.id)).toEqual(["live"]);
    expect(state).toMatchObject({ phase: "ready", origin: "live", lastSyncedAt: 2 });
  });

  it("keeps the previous results visible when a run is stopped or fails", () => {
    const ready: SyncState = { phase: "ready", messages: [message("a")], origin: "live" };
    const stopped = syncReducer(syncReducer(ready, { type: "started" }), { type: "stopped" });
    expect(stopped).toMatchObject({ phase: "stopped", messages: [message("a")] });

    const failed = syncReducer(syncReducer(ready, { type: "started" }), { type: "failed", error: { code: "X", message: "nope" } });
    expect(failed).toMatchObject({ phase: "error", messages: [message("a")], error: { code: "X" } });
  });

  it("shows saved mail while the scan goes on, and rests when GUC mail isn't open", () => {
    let state = syncReducer(syncReducer(initialSyncState, { type: "started" }), { type: "cacheLoaded", messages: [message("saved")], lastSyncedAt: 1 });
    expect(state).toMatchObject({ phase: "syncing", origin: "cache", messages: [message("saved")] });
    state = syncReducer(state, { type: "waiting" });
    expect(state).toMatchObject({ phase: "idle", messages: [message("saved")] });
    expect(state.error).toBeUndefined();
  });

  it("ignores progress that arrives after a run ended", () => {
    const stopped: SyncState = { phase: "stopped", messages: [], origin: "none" };
    expect(syncReducer(stopped, { type: "progress", progress: { phase: "listing" } })).toBe(stopped);
  });
});

describe("messages", () => {
  it("explains known OWA errors in plain words", () => {
    expect(describeSyncError(new OwaServiceError("x", "SessionExpired")).message).toMatch(/expired/);
    expect(describeSyncError(new OwaServiceError("Access is denied.", "ErrorAccessDenied")).message).toBe("Access is denied.");
  });

  it("describes progress", () => {
    expect(describeProgress({ phase: "bodies", done: 20, total: 45 })).toBe("Reading new emails 20/45...");
  });
});

describe("clearing", () => {
  it("returns to the initial state", () => {
    const ready: SyncState = { phase: "ready", messages: [message("a")], origin: "live", lastSyncedAt: 5 };
    expect(syncReducer(ready, { type: "cleared" })).toEqual(initialSyncState);
  });
});
