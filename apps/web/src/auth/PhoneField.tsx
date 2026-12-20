import { DIAL_CODES, findDialCode, hasEnoughPhoneDigits, isInternationalInput } from "@3asb/core";
import { useMemo } from "react";
import { FieldError, Input, Label, Text, TextField } from "react-aria-components";
import { Icon } from "../components/Icon";
import { useLocale } from "../i18n/LocaleProvider";
import { useT } from "../i18n/useT";
import styles from "./Auth.module.css";

export interface PhoneFieldProps {
  region: string;
  onRegionChange: (region: string) => void;
  value: string;
  onChange: (value: string) => void;
  isDisabled?: boolean;
}

/**
 * Country code and national number. The country list is a native select (named
 * by Intl, so both languages come from the platform), laid over a compact "+20"
 * box. The number row is always left to right: it is physical geometry, a phone
 * number reads the same in both languages. Only the shape is checked here; Work
 * Pulse decides whether the number is valid.
 */
export function PhoneField({ region, onRegionChange, value, onChange, isDisabled }: PhoneFieldProps) {
  const t = useT();
  const { locale } = useLocale();
  const regions = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return DIAL_CODES.map(({ region: code, dial }) => ({
      code,
      // Isolated (U+2066…U+2069) so "+20" keeps its order inside Arabic text.
      label: `${names.of(code) ?? code} (\u2066+${dial}\u2069)`,
    }));
  }, [locale]);

  return (
    <TextField
      name="phone"
      type="tel"
      value={value}
      onChange={onChange}
      isRequired
      isDisabled={isDisabled}
      validate={(typed) => {
        if (typed.trim() === "") return t("auth.phoneRequired");
        return hasEnoughPhoneDigits(typed) ? null : t("auth.phoneTooShort");
      }}
      className={styles.field}
    >
      <Label className={styles.label}>{t("auth.phone")}</Label>
      <div className={styles.phoneRow} dir="ltr">
        {/* A number typed with "+" or "00" is sent as typed, so the code box steps back. */}
        <span className={styles.dial} data-overridden={isInternationalInput(value) || undefined}>
          <span aria-hidden="true" className="figures">
            +{findDialCode(region)?.dial}
          </span>
          <span aria-hidden="true" className={styles.dialChevron} />
          <select
            className={styles.dialSelect}
            aria-label={t("auth.phoneCountry")}
            value={region}
            disabled={isDisabled}
            onChange={(event) => onRegionChange(event.target.value)}
            dir={locale === "ar" ? "rtl" : "ltr"}
          >
            {regions.map((option) => (
              <option key={option.code} value={option.code}>
                {option.label}
              </option>
            ))}
          </select>
        </span>
        <Input className={`${styles.input} ${styles.phoneInput} figures`} dir="ltr" inputMode="tel" autoComplete="tel-national" />
      </div>
      <Text slot="description" className={`${styles.hint} ${styles.hintWithIcon}`}>
        <Icon name="info" size="sm" />
        {t("auth.phoneHint")}
      </Text>
      <FieldError className={styles.error} />
    </TextField>
  );
}
