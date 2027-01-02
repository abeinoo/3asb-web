import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  lazyRouteComponent,
  notFound,
  Outlet,
  redirect,
  useRouterState,
  type RouterHistory,
} from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { isUnauthenticated } from "./api/queryClient";
import { meQueryKey, meQueryOptions } from "./api/session";
import { findSection } from "./navigation/sections";
import { AppShell } from "./screens/AppShell";
import { FullPageError, InlineError } from "./screens/ErrorScreens";
import { HomeScreen } from "./screens/HomeScreen";
import { NotFoundScreen } from "./screens/NotFoundScreen";
import { PageLoading } from "./screens/PageLoading";
import { SectionScreen } from "./screens/SectionScreen";
import { SignInScreen } from "./screens/SignInScreen";
import { parseSignInSearch, safeRedirect } from "./session/redirect";

export interface RouterContext {
  queryClient: QueryClient;
}

/**
 * Moves focus to the new page's main region after each client-side navigation to
 * another page (WCAG 2.4.3). A change of search only (such as sign-in's ?step=)
 * stays on the same page, whose own focus handling moves focus to the new step.
 */
function RootLayout() {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Compare with the previous address rather than counting renders: StrictMode
  // runs effects twice in development, and the first page load must keep focus.
  const previous = useRef(pathname);
  useEffect(() => {
    if (previous.current === pathname) return;
    previous.current = pathname;
    document.getElementById("main")?.focus();
  }, [pathname]);
  return <Outlet />;
}

const rootRoute = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  errorComponent: FullPageError,
  notFoundComponent: NotFoundScreen,
});

/**
 * Already signed in (a live cookie session): go to the app instead of a public form.
 * Checked on arrival only: a change of search on the same page (sign-in's ?step=)
 * is not a new visit and asks the API nothing.
 */
async function redirectIfSignedIn({ context, cause }: { context: RouterContext; cause: "preload" | "enter" | "stay" }) {
  if (cause === "stay") return;
  const cached = context.queryClient.getQueryData(meQueryKey);
  const me = cached ?? (await context.queryClient.fetchQuery({ ...meQueryOptions, retry: false }).catch(() => undefined));
  if (me) throw redirect({ to: "/", replace: true });
}

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: parseSignInSearch,
  // Right after a sign-out, stay here even if /me answers: a browser can also hold a
  // Rails session of somebody else (after a phone sign-out, Work Pulse
  // phone_otp_sign_in.md §8.11), which must never look like a continuation.
  beforeLoad: ({ context, cause, search }) =>
    search.reason === "signed-out" ? undefined : redirectIfSignedIn({ context, cause }),
  component: SignInScreen,
});

// Onboarding: first-time activation and invite-link registration. Loaded on demand,
// since most visits are sign-ins.
const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/welcome",
  beforeLoad: redirectIfSignedIn,
  component: lazyRouteComponent(() => import("./screens/WelcomeScreen"), "WelcomeScreen"),
});

const activateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/activate",
  beforeLoad: redirectIfSignedIn,
  component: lazyRouteComponent(() => import("./screens/ActivateScreen"), "ActivateScreen"),
});

const joinRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/join",
  /** The Rails invite link's own parameter, so a link can open this page directly. */
  validateSearch: (search: Record<string, unknown>): { registration_token?: string } =>
    typeof search["registration_token"] === "string" && search["registration_token"] !== ""
      ? { registration_token: search["registration_token"] }
      : {},
  beforeLoad: redirectIfSignedIn,
  component: lazyRouteComponent(() => import("./screens/JoinScreen"), "JoinScreen"),
});

/**
 * Public legal pages (FD-52): open to everyone, signed in or not, with no
 * redirect and no session check, so Meta, Google and anyone without an account
 * can read them. Loaded on demand with their own text.
 */
const privacyPolicyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/privacy-policy",
  component: lazyRouteComponent(() => import("./screens/LegalScreen"), "PrivacyPolicyScreen"),
});

const dataDeletionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/data-deletion",
  component: lazyRouteComponent(() => import("./screens/LegalScreen"), "DataDeletionScreen"),
});

/**
 * UI prototypes for review, in development builds only. import.meta.env.DEV is
 * false in a production build, so this route and its chunk are left out of it.
 * They are not connected to Work Pulse (see OtpPrototypeScreen).
 */
const prototypeRoutes = import.meta.env.DEV
  ? [
      createRoute({
        getParentRoute: () => rootRoute,
        path: "/prototype/otp",
        component: lazyRouteComponent(() => import("./screens/OtpPrototypeScreen"), "OtpPrototypeScreen"),
      }),
    ]
  : [];

/** Everything behind the session. /me is loaded first; a 401 goes to sign-in and comes back after. */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "_app",
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.ensureQueryData(meQueryOptions);
    } catch (error) {
      if (!isUnauthenticated(error)) throw error;
      const back = safeRedirect(location.href);
      throw redirect({ to: "/sign-in", search: back && back !== "/" ? { redirect: back } : {}, replace: true });
    }
  },
  component: AppShell,
  errorComponent: FullPageError,
  notFoundComponent: NotFoundScreen,
});

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/",
  component: HomeScreen,
});


const sectionRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "$section",
  beforeLoad: ({ params }) => {
    if (!findSection(params.section)) throw notFound();
  },
  component: SectionScreen,
  // Rendered inside the shell, so the navigation stays usable.
  notFoundComponent: NotFoundScreen,
});

const routeTree = rootRoute.addChildren([
  signInRoute,
  welcomeRoute,
  activateRoute,
  joinRoute,
  privacyPolicyRoute,
  dataDeletionRoute,
  ...prototypeRoutes,
  appRoute.addChildren([homeRoute, sectionRoute]),
]);

export interface AppRouterOptions {
  queryClient: QueryClient;
  /** Browser history by default; tests pass a memory history. */
  history?: RouterHistory;
}

export function createAppRouter({ queryClient, history }: AppRouterOptions) {
  return createRouter({
    routeTree,
    context: { queryClient },
    // Served at the root of its own origin, https://3asb.com/ (FD-32).
    basepath: "/",
    ...(history ? { history } : {}),
    defaultPendingComponent: PageLoading,
    defaultErrorComponent: InlineError,
    scrollRestoration: true,
  });
}

export type AppRouter = ReturnType<typeof createAppRouter>;

declare module "@tanstack/react-router" {
  interface Register {
    router: AppRouter;
  }
}
