import type { AppLocale } from "@3asb/core";
import { createMemoryHistory } from "@tanstack/react-router";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { App, createApp, type AppInstance } from "../App";
import type { SessionChannel, SessionMessage } from "../session/broadcast";
import { csrf } from "../api/client";

/** An in-process stand-in for BroadcastChannel, so tests can play "the other tab". */
export function fakeChannel() {
  const listeners = new Set<(message: SessionMessage) => void>();
  const posted: SessionMessage[] = [];
  const channel: SessionChannel = {
    post: (message) => void posted.push(message),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close: () => listeners.clear(),
  };
  return {
    channel,
    posted,
    /** Delivers a message as if another tab had sent it. */
    receive: (message: SessionMessage) => act(() => listeners.forEach((listener) => listener(message))),
  };
}

export interface RenderAppOptions {
  path?: string;
  locale?: AppLocale;
  localeIsChoice?: boolean;
  /** Wrap in StrictMode, as main.tsx does in development (effects mount, unmount and mount again). */
  strict?: boolean;
}

/** Renders the real app (router, providers, lifecycle) at a path (the app is served at the root). */
export function renderApp({ path = "/", locale = "en", localeIsChoice = true, strict = false }: RenderAppOptions = {}) {
  csrf.clear();
  const tab = fakeChannel();
  const app: AppInstance = createApp({ history: createMemoryHistory({ initialEntries: [path] }), channel: tab.channel });
  const tree = <App app={app} initialLocale={locale} initialIsChoice={localeIsChoice} />;
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...view, app, tab };
}
