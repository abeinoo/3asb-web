import { useEffect } from "react";
import { useT } from "./useT";

/** Sets the tab title as "<page> · <app name>", in the current language. */
export function useDocumentTitle(page: string): void {
  const t = useT();
  const appName = t("app.name");
  useEffect(() => {
    document.title = `${page} · ${appName}`;
  }, [page, appName]);
}
