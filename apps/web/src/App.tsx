import type { AppLocale } from "@3asb/core";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { RouterProvider, type RouterHistory } from "@tanstack/react-router";
import { createAppQueryClient } from "./api/queryClient";
import { LocaleProvider } from "./i18n/LocaleProvider";
import { createAppRouter, type AppRouter } from "./router";
import { openSessionChannel, type SessionChannel } from "./session/broadcast";
import { createSessionLifecycle, SessionLifecycleProvider, type SessionLifecycle } from "./session/lifecycle";

export interface AppInstance {
  queryClient: QueryClient;
  router: AppRouter;
  lifecycle: SessionLifecycle;
}

export interface CreateAppOptions {
  history?: RouterHistory;
  channel?: SessionChannel;
}

/** Wires the query client, router and session lifecycle together. Tests use it with a memory history. */
export function createApp({ history, channel = openSessionChannel() }: CreateAppOptions = {}): AppInstance {
  // The query client must exist before the lifecycle, which needs the query client: bind late.
  const late: { lifecycle?: SessionLifecycle } = {};
  const queryClient = createAppQueryClient({ onUnauthenticated: () => late.lifecycle?.unauthenticated() });
  const router = createAppRouter({ queryClient, ...(history ? { history } : {}) });
  const lifecycle = createSessionLifecycle({ queryClient, router: () => router, channel });
  late.lifecycle = lifecycle;
  return { queryClient, router, lifecycle };
}

export interface AppProps {
  app: AppInstance;
  initialLocale: AppLocale;
  initialIsChoice: boolean;
}

export function App({ app, initialLocale, initialIsChoice }: AppProps) {
  return (
    <QueryClientProvider client={app.queryClient}>
      <LocaleProvider initial={initialLocale} initialIsChoice={initialIsChoice}>
        <SessionLifecycleProvider value={app.lifecycle}>
          <RouterProvider router={app.router} />
        </SessionLifecycleProvider>
      </LocaleProvider>
    </QueryClientProvider>
  );
}
