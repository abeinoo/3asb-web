import { isApiError } from "@3asb/core";
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { NetworkError } from "./client";

const MAX_READ_RETRIES = 2;

/** Reads retry on network errors and 5xx only (architecture §5.3). */
export function shouldRetryRead(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_READ_RETRIES) return false;
  if (error instanceof NetworkError) return true;
  return isApiError(error) && error.status >= 500;
}

export function isUnauthenticated(error: unknown): boolean {
  return isApiError(error) && error.code === "unauthenticated";
}

export interface AppQueryClientOptions {
  /** Called when any request finds the session gone (401). */
  onUnauthenticated: () => void;
}

export function createAppQueryClient({ onUnauthenticated }: AppQueryClientOptions): QueryClient {
  const handle = (error: unknown) => {
    if (isUnauthenticated(error)) onUnauthenticated();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: handle }),
    mutationCache: new MutationCache({ onError: handle }),
    defaultOptions: {
      queries: { retry: shouldRetryRead, refetchOnWindowFocus: true },
      // Writes are never retried: the API has no idempotency keys (§5.3).
      mutations: { retry: false },
    },
  });
}
