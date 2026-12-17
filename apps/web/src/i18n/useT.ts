import type { ShellMessageId } from "@3asb/i18n";
import { useCallback } from "react";
import { useIntl } from "react-intl";

type Values = Record<string, string | number>;

/** Formats a shell message by id. The id is typed against the English catalog. */
export function useT(): (id: ShellMessageId, values?: Values) => string {
  const intl = useIntl();
  return useCallback((id, values) => intl.formatMessage({ id }, values), [intl]);
}
