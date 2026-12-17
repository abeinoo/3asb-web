/**
 * Cross-tab session sync (architecture §6.1). A sign-in rotates the CSRF token
 * and a sign-out ends the session for every tab, so the other tabs are told.
 * Messages carry no credential or personal data.
 */
export type SessionMessage = { type: "signed-in" } | { type: "signed-out" };

export const SESSION_CHANNEL = "3asb.session";

export function isSessionMessage(value: unknown): value is SessionMessage {
  if (typeof value !== "object" || value === null) return false;
  const type = (value as { type?: unknown }).type;
  return type === "signed-in" || type === "signed-out";
}

export interface SessionChannel {
  post(message: SessionMessage): void;
  subscribe(listener: (message: SessionMessage) => void): () => void;
  close(): void;
}

/** A BroadcastChannel wrapper; a no-op where the API is missing. */
export function openSessionChannel(): SessionChannel {
  if (typeof BroadcastChannel === "undefined") {
    return { post() {}, subscribe: () => () => {}, close() {} };
  }
  const channel = new BroadcastChannel(SESSION_CHANNEL);
  return {
    post(message) {
      channel.postMessage(message);
    },
    subscribe(listener) {
      const onMessage = (event: MessageEvent) => {
        if (isSessionMessage(event.data)) listener(event.data);
      };
      channel.addEventListener("message", onMessage);
      return () => channel.removeEventListener("message", onMessage);
    },
    close() {
      channel.close();
    },
  };
}
