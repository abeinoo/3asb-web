import type { MeContext } from "@3asb/api";
import { isApiError } from "@3asb/core";
import { useRouter } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { csrf } from "../api/client";
import { requestGoogleNonce, signInWithGoogle } from "../api/google";
import { Button } from "../components/Button";
import { ErrorReference, Notice, useDescribeError } from "../components/States";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { useSessionLifecycle } from "../session/lifecycle";
import styles from "./Auth.module.css";
import { accountOutcome, type AccountOutcome } from "./accountOutcome";
import { googleClientId } from "./google/config";
import { beginGoogleRedirect, isGoogleReturn, readGoogleReturn, type GoogleReturn } from "./google/redirect";

type Phase =
  | { kind: "idle" }
  /** Fetching the nonce, then leaving for Google. */
  | { kind: "preparing" }
  /** Back from Google with a token: Work Pulse is checking it. */
  | { kind: "signing-in" }
  /** Work Pulse answered 404: Google Sign-In is off on this server. */
  | { kind: "unavailable" };

interface Failure {
  message: string;
  requestId: string | null;
}

/**
 * Set when Work Pulse says Google Sign-In is off (404), for the rest of the page's
 * life, so switching sign-in steps does not offer it again. Memory only.
 */
let offOnThisServer = false;

/**
 * Google's answer, read once from the address when the page comes back from Google.
 * Module state, not component state: React's StrictMode mounts the screen twice, and the
 * answer (and its single request to Work Pulse) must be used exactly once.
 */
type GoogleAnswer = Exclude<GoogleReturn, { kind: "none" }>;

interface Landing {
  hash: string;
  result: GoogleAnswer;
  /** The one POST /auth/google/session for this answer, shared by every mount. */
  request: Promise<MeContext> | null;
  /** Shown to the person; a later mount (another sign-in step) shows nothing of it. */
  done: boolean;
}
let landing: Landing | null = null;

function takeLanding(hash: string): Landing | null {
  if (landing?.hash !== hash) {
    const result = readGoogleReturn(hash);
    if (result.kind === "none") return null;
    landing = { hash, result, request: null, done: false };
  }
  return landing.done ? null : landing;
}

/** The answer has been shown; no later mount repeats it. */
function settleLanding(value: Landing): void {
  value.done = true;
}

/** The single Work Pulse request for this answer's token. */
function landingRequest(value: Landing, idToken: string, nonce: string): Promise<MeContext> {
  value.request ??= signInWithGoogle({ idToken, nonce });
  return value.request;
}

/** Test seam. */
export function resetGoogleAvailability(): void {
  offOnThisServer = false;
  landing = null;
}

/**
 * "Continue with Google": one press. The press fetches a fresh Work Pulse nonce and sends
 * the page to Google's account chooser (OpenID Connect redirect, google/redirect.ts).
 * Google sends the browser back to /sign-in with the ID token, and this component, on
 * the sign-in screen again, posts it to Work Pulse. Nothing is fetched or loaded from
 * Google before the press (the nonce endpoint is rate limited per IP, and a workplace
 * often shares one).
 *
 * Why not Google Identity Services here: it fixes the nonce when its own button is
 * initialized, and only a press on that button opens the chooser, so the 3asb button had
 * to fetch the nonce and then show Google's button: two presses (FD-34, replaced by FD-38).
 *
 * The ID token goes straight to Work Pulse, which decides who, if anyone, it signs
 * in, and links a first sign-in to an existing account by its own rules
 * (authentication_modernization.md §6): nothing here matches or links accounts,
 * and no one-time code follows. It is never decoded, logged or stored here; the
 * nonce is used once. After a valid token without a session, the account outcome
 * (422 auth.*) goes to `onOutcome`, so the sign-in screen shows the same next
 * steps as the email path. Neither
 * is kept in a query cache: this is local state, not a TanStack mutation, because a
 * mutation would keep its variables (the token) in the cache after it settles.
 */
export interface GoogleSignInProps {
  redirect: string | undefined;
  /** A verified Google account with no session for it (422 auth.<outcome>). */
  onOutcome?: (outcome: AccountOutcome) => void;
}

export function GoogleSignIn(props: GoogleSignInProps) {
  const clientId = googleClientId();
  if (!clientId) return null; // not configured for this build: the option does not exist
  return <GoogleSignInOption clientId={clientId} {...props} />;
}

/** The `google.<reason>` a refusal names, if any. */
function googleReason(error: unknown): string | null {
  if (!isApiError(error)) return null;
  return error.details.find((detail) => detail.code?.startsWith("google."))?.code ?? null;
}

function GoogleSignInOption({ clientId, redirect, onOutcome }: GoogleSignInProps & { clientId: string }) {
  const t = useT();
  const { locale } = useLocale();
  const describe = useDescribeError();
  const lifecycle = useSessionLifecycle();
  const router = useRouter();

  // Back from Google? Read its answer once (see takeLanding), before the first paint.
  const [arrived] = useState(() => takeLanding(router.state.location.hash));
  const [phase, setPhase] = useState<Phase>(() =>
    offOnThisServer ? { kind: "unavailable" } : arrived?.result.kind === "credential" ? { kind: "signing-in" } : { kind: "idle" },
  );
  const [failure, setFailure] = useState<Failure | null>(() =>
    arrived?.result.kind === "refused" ? { message: t("google.failed"), requestId: null } : null,
  );
  const [expired, setExpired] = useState(() => arrived?.result.kind === "expired");

  /** Bumped on every start and unmount: a late answer from an older attempt is ignored. */
  const attempt = useRef(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);

  useEffect(
    () => () => {
      attempt.current += 1;
    },
    [],
  );

  function explain(error: unknown): Failure {
    if (isApiError(error)) {
      // One opaque 401 for every token or nonce problem: never guess which.
      if (error.code === "unauthenticated") return { message: t("google.failed"), requestId: null };
      const reason = googleReason(error);
      if (reason === "google.email_unverified") return { message: t("google.emailUnverified"), requestId: error.requestId };
      if (reason === "google.identity_conflict") return { message: t("google.identityConflict"), requestId: error.requestId };
      if (error.code === "forbidden") return { message: t("signIn.sessionChanged"), requestId: error.requestId };
      if (error.code === "rate_limited" && error.retryAfterSeconds) {
        return { message: t("signIn.rateLimited", { seconds: error.retryAfterSeconds }), requestId: error.requestId };
      }
      if (error.code === "service_unavailable") return { message: t("google.serviceUnavailable"), requestId: error.requestId };
    }
    const described = describe(error);
    return { message: described.message, requestId: described.requestId };
  }

  function fail(error: unknown) {
    if (isApiError(error) && error.code === "not_found") {
      offOnThisServer = true;
      setPhase({ kind: "unavailable" });
      return;
    }
    const outcome = accountOutcome(error);
    if (outcome && onOutcome) {
      setPhase({ kind: "idle" });
      onOutcome(outcome);
      return;
    }
    // A CSRF refusal means the in-memory token is stale (another tab signed in or out).
    if (isApiError(error) && error.code === "forbidden") csrf.clear();
    setFailure(explain(error));
    setPhase({ kind: "idle" });
    returnFocus.current = true;
  }

  async function start() {
    // One attempt at a time. A press is a discrete event, so React re-renders before the next press arrives.
    if (phase.kind !== "idle") return;
    const current = ++attempt.current;
    setFailure(null);
    setExpired(false);
    setPhase({ kind: "preparing" });
    let nonce;
    try {
      nonce = await requestGoogleNonce();
    } catch (error) {
      if (current === attempt.current) fail(error);
      return;
    }
    if (current !== attempt.current) return;
    try {
      // The page leaves for Google; "Opening Google…" stays until it has.
      beginGoogleRedirect({ clientId, nonce: nonce.nonce, expiresAt: nonce.expiresAt, redirect, locale });
    } catch {
      // Session storage refused (a locked-down browser): the round trip cannot be checked, so it is not started.
      setFailure({ message: t("google.failed"), requestId: null });
      setPhase({ kind: "idle" });
      returnFocus.current = true;
    }
  }

  // Back from Google: take the token out of the address at once, then use the answer.
  useEffect(() => {
    if (!arrived || arrived.done) return;
    const { result } = arrived;
    if (isGoogleReturn(router.state.location.hash)) {
      void router.navigate({ to: "/sign-in", search: result.redirect ? { redirect: result.redirect } : {}, replace: true });
    }
    if (result.kind !== "credential") {
      settleLanding(arrived); // cancelled, expired or refused: said by the initial state, nothing sent
      returnFocus.current = true;
      return;
    }
    const current = ++attempt.current;
    landingRequest(arrived, result.idToken, result.nonce).then(
      async (me) => {
        if (current !== attempt.current) return;
        settleLanding(arrived);
        await lifecycle.signedIn(me, result.redirect);
      },
      (error: unknown) => {
        if (current !== attempt.current) return;
        settleLanding(arrived);
        fail(error);
      },
    );
    // Once per mount: `arrived` is fixed for the component's life.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Back from Google's page with the browser's Back button: the page may come from the
  // back-forward cache still saying "Opening Google…". Start over.
  useEffect(() => {
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      attempt.current += 1;
      setPhase((current) => (current.kind === "preparing" ? { kind: "idle" } : current));
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);

  // Back on the 3asb button after a cancel, a failure or an expiry, so keyboard users keep their place.
  useEffect(() => {
    if (phase.kind === "idle" && returnFocus.current) {
      returnFocus.current = false;
      trigger.current?.focus();
    }
  }, [phase]);

  if (phase.kind === "unavailable") return <Notice tone="info">{t("google.unavailable")}</Notice>;

  return (
    <div className={styles.google}>
      {failure ? (
        <Notice tone="error">
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
        </Notice>
      ) : null}
      {expired ? <Notice tone="info">{t("google.expired")}</Notice> : null}

      {/* Not isDisabled while busy: a disabled button drops keyboard focus. start() ignores
          presses until the attempt ends, and the label and the status below say what is happening. */}
      <Button ref={trigger} variant="quiet" block onPress={() => void start()} data-busy={phase.kind !== "idle" || undefined}>
        {phase.kind === "preparing"
          ? t("google.preparing")
          : phase.kind === "signing-in"
            ? t("google.signingIn")
            : t("google.continue")}
      </Button>
      <p role="status" className="visually-hidden">
        {phase.kind === "preparing" ? t("google.preparing") : phase.kind === "signing-in" ? t("google.signingIn") : ""}
      </p>
    </div>
  );
}
