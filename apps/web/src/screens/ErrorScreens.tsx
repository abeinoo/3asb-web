import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { ErrorState } from "../components/States";
import { PublicFrame } from "./PublicFrame";

/** An error that stops the whole app before the shell can render (for example, /me failing with 500). */
export function FullPageError({ error }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <PublicFrame>
      <ErrorState error={error} asPage onRetry={() => void router.invalidate()} />
    </PublicFrame>
  );
}

/** An error inside the shell: the navigation stays usable. */
export function InlineError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <ErrorState
      error={error}
      asPage
      onRetry={() => {
        reset();
        void router.invalidate();
      }}
    />
  );
}
