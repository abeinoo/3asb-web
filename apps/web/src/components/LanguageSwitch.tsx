import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import { Button } from "./Button";
import { Icon } from "./Icon";

/**
 * Switches between Arabic and English instantly, without a reload, and saves
 * the choice on this device only (FD-16: the API has no endpoint to save it).
 * The visible label is the target language, written in that language.
 */
export function LanguageSwitch({ withIcon = false }: { withIcon?: boolean }) {
  const { locale, chooseLocale } = useLocale();
  const t = useT();
  const target = locale === "ar" ? "en" : "ar";
  return (
    <Button variant="quiet" onPress={() => chooseLocale(target)}>
      {withIcon ? <Icon name="globe" size="sm" /> : null}
      {/* The accessible name contains the visible text (WCAG 2.5.3): "Change language to العربية". */}
      <span className="visually-hidden">{t("language.switchLabel")}</span>{" "}
      <span lang={target}>{t("language.switch")}</span>
    </Button>
  );
}
