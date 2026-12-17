/**
 * What happens around a session: signed in, signed out, ended elsewhere, or
 * found expired by any request. One place, so every path clears the same state:
 * the CSRF token (memory), the query cache, and the other tabs.
 */
import type { MeContext } from "@3asb/api";
import type { QueryClient } from "@tanstack/react-query";
import type { AnyRouter } from "@tanstack/react-router";
import { createContext, use, type ReactNode } from "react";
import { csrf } from "../api/client";
import { meQueryKey } from "../api/session";
import type { SessionChannel } from "./broadcast";
import { safeRedirect, type SignInSearch } from "./redirect";

export interface SessionLifecycle {
  /** After a successful sign-in in this tab. */
  signedIn(me: MeContext, redirect: string | undefined): Promise<void>;
  /** After a successful sign-out in this tab. */
  signedOut(): Promise<void>;
  /** Any request answered 401. Acts only if this tab had a session. */
  unauthenticated(): void;
  /** Stops listening to other tabs. */
  dispose(): void;
}

export interface LifecycleDeps {
  queryClient: QueryClient;
  router: () => AnyRouter;
  channel: SessionChannel;
}

export function createSessionLifecycle({ queryClient, router, channel }: LifecycleDeps): SessionLifecycle {
  const reset = () => {
    csrf.clear();
    queryClient.clear();
  };

  const toSignIn = (search: SignInSearch) => router().navigate({ to: "/sign-in", search, replace: true });

  const unsubscribe = channel.subscribe((message) => {
    if (message.type === "signed-out") {
      reset();
      void toSignIn({ reason: "signed-out-elsewhere" });
      return;
    }
    // Another tab signed in: this tab's CSRF token is stale, and the user may be
    // someone else. Reset (not clear) so mounted screens refetch /me in place.
    csrf.clear();
    if (router().state.location.pathname === "/sign-in") void router().navigate({ to: "/", replace: true });
    else void queryClient.resetQueries();
  });

  return {
    async signedIn(me, redirect) {
      queryClient.setQueryData(meQueryKey, me);
      channel.post({ type: "signed-in" });
      const target = safeRedirect(redirect);
      if (target) await router().navigate({ href: target, replace: true });
      else await router().navigate({ to: "/", replace: true });
    },
    async signedOut() {
      reset();
      channel.post({ type: "signed-out" });
      await toSignIn({ reason: "signed-out" });
    },
    unauthenticated() {
      const hadSession = queryClient.getQueryData(meQueryKey) !== undefined;
      if (!hadSession) return; // first load: the route guard sends the user to sign-in
      const redirect = safeRedirect(router().state.location.href);
      reset();
      void toSignIn(redirect ? { reason: "expired", redirect } : { reason: "expired" });
    },
    dispose() {
      unsubscribe();
      channel.close();
    },
  };
}

const LifecycleContext = createContext<SessionLifecycle | null>(null);

export function SessionLifecycleProvider({ value, children }: { value: SessionLifecycle; children: ReactNode }) {
  return <LifecycleContext value={value}>{children}</LifecycleContext>;
}

export function useSessionLifecycle(): SessionLifecycle {
  const value = use(LifecycleContext);
  if (!value) throw new Error("useSessionLifecycle must be used inside <SessionLifecycleProvider>");
  return value;
}
