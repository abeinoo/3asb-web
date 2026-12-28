import type { ApiErrorDetail } from "@3asb/core";
import type { ShellMessageId } from "@3asb/i18n";
import { Fragment, type FormEvent, type ReactNode, type RefObject } from "react";
import { FieldError, Form, Input, Label, Text, TextArea, TextField, type FieldErrorRenderProps } from "react-aria-components";
import type { JoinProfile } from "../api/businessJoin";
import styles from "../auth/Auth.module.css";
import { PhoneField } from "../auth/PhoneField";
import { Button } from "../components/Button";
import { Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { fieldErrorMessageId, isDocumentField } from "./fieldErrors";
import join from "./Join.module.css";
import { birthDateFromNationalId, nationalIdProblem } from "./nationalId";

/**
 * The form's values: every profile field as text; the mobile number as region +
 * typed digits. date_of_birth has no input: it is the date the national ID
 * encodes (./nationalId), empty while the ID encodes none.
 */
export interface ProfileDraft {
  full_name: string;
  date_of_birth: string;
  phoneRegion: string;
  phone: string;
  email: string;
  address: string;
  national_id: string;
  identity_card_expiry_date: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  emergency_contact_relationship: string;
  applicant_notes: string;
}

/**
 * The input named for each profile field: the mobile number is PhoneField's
 * "phone", and the date of birth, which comes from the national ID, is shown on
 * the national ID.
 */
const INPUT_FOR: Partial<Record<string, string>> = { phone_number: "phone", date_of_birth: "national_id" };

export function inputNameFor(field: string): string {
  return INPUT_FOR[field] ?? field;
}

interface FieldSpec {
  name: Exclude<keyof ProfileDraft, "phoneRegion" | "phone">;
  label: ShellMessageId;
  hint?: ShellMessageId;
  required: boolean;
  type?: "date" | "tel" | "email";
  ltr?: boolean;
  autoComplete?: string;
  multiline?: boolean;
}

// Required as Work Pulse requires them (EmployeeProfileFields::REQUIRED_FIELDS); Work Pulse checks again.
const IDENTITY: FieldSpec[] = [
  { name: "national_id", label: "joinRequest.field.nationalId", hint: "joinRequest.field.nationalIdHint", required: true, ltr: true },
  { name: "identity_card_expiry_date", label: "joinRequest.field.idExpiry", required: true, type: "date" },
];
const EMERGENCY: FieldSpec[] = [
  { name: "emergency_contact_name", label: "joinRequest.field.emergencyName", required: false },
  { name: "emergency_contact_phone", label: "joinRequest.field.emergencyPhone", required: true, type: "tel", ltr: true },
  { name: "emergency_contact_relationship", label: "joinRequest.field.emergencyRelationship", required: false },
];

export interface ProfileStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  draft: ProfileDraft;
  onChange: (draft: ProfileDraft) => void;
  /** Work Pulse's field errors from the last check, by field. */
  errors: Map<string, ApiErrorDetail> | null;
  checking: boolean;
  failure: ReactNode;
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * The employee information, in the employee form's own fields and groups. The mobile
 * number and the optional email are application data: they are not verified while
 * contact verification is off, and the business sees them as unverified. The job
 * title and the hire date are the business's to set (the hire date by the reviewer,
 * at approval), so neither is asked for.
 *
 * The date of birth is not asked for: it is read from the national ID
 * (./nationalId) and sent with the profile. An ID that encodes no valid date is
 * an error on the national ID, and the step cannot be submitted with it. Work
 * Pulse validates the date again, and the reviewer sees whether it matches the ID.
 */
export function ProfileStep({ headingRef, draft, onChange, errors, checking, failure, onSubmit, onBack }: ProfileStepProps) {
  const t = useT();
  const set = (name: keyof ProfileDraft) => (value: string) =>
    onChange(
      name === "national_id"
        ? { ...draft, national_id: value, date_of_birth: birthDateFromNationalId(value) ?? "" }
        : { ...draft, [name]: value },
    );

  const validationErrors: Record<string, string> = {};
  for (const [field, detail] of errors ?? []) {
    if (field === "" || isDocumentField(field)) continue;
    // A refused date of birth is a problem with the ID it came from; the ID's own error comes first.
    if (field === "date_of_birth") {
      validationErrors["national_id"] ??= t("joinRequest.fieldError.national_id_date");
      continue;
    }
    validationErrors[inputNameFor(field)] = t(fieldErrorMessageId(detail));
  }
  const hasFieldErrors = Object.keys(validationErrors).length > 0;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // The browser refuses an invalid national ID first (validate below); this also holds without it.
    if (!checking && draft.date_of_birth !== "") onSubmit();
  };

  const renderField = (spec: FieldSpec) => (
    <TextField
      key={spec.name}
      name={spec.name}
      value={draft[spec.name]}
      onChange={set(spec.name)}
      isRequired={spec.required}
      isDisabled={checking}
      validate={spec.name === "national_id" ? (value: string) => nationalIdMessage(value, t) : undefined}
      type={spec.type ?? "text"}
      className={styles.field}
    >
      <FieldLabel label={t(spec.label)} optional={!spec.required} />
      {spec.multiline ? (
        <TextArea className={`${styles.input} ${join.textarea}`} />
      ) : (
        <Input
          className={styles.input}
          dir={spec.ltr ? "ltr" : undefined}
          inputMode={spec.name === "national_id" ? "numeric" : spec.type === "email" ? "email" : undefined}
          autoComplete={spec.autoComplete ?? "off"}
          spellCheck={false}
        />
      )}
      {spec.hint ? (
        <Text slot="description" className={styles.hint}>
          {t(spec.hint)}
        </Text>
      ) : null}
      <FieldError className={styles.error}>{(state) => errorText(state, t)}</FieldError>
    </TextField>
  );

  return (
    <Fragment>
      <p className={join.steps}>{t("joinRequest.stepOf", { step: 1, total: 2 })}</p>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("joinRequest.infoTitle")}
      </h1>
      <p className={styles.muted}>{t("joinRequest.infoIntro")}</p>
      {hasFieldErrors ? (
        <Notice tone="error">
          <p>{t("joinRequest.fixErrors")}</p>
        </Notice>
      ) : null}
      {failure}
      <Form className={styles.form} onSubmit={submit} validationErrors={validationErrors} aria-label={t("joinRequest.infoTitle")}>
        <fieldset className={join.fieldset}>
          <legend className={join.legend}>{t("joinRequest.section.personal")}</legend>
          <TextField
            name="full_name"
            value={draft.full_name}
            onChange={set("full_name")}
            isRequired
            isDisabled={checking}
            className={styles.field}
          >
            <FieldLabel label={t("joinRequest.field.fullName")} optional={false} />
            <Input className={styles.input} autoComplete="name" />
            <Text slot="description" className={styles.hint}>
              {t("joinRequest.field.fullNameHint")}
            </Text>
            <FieldError className={styles.error}>{(state) => errorText(state, t)}</FieldError>
          </TextField>
          <PhoneField
            region={draft.phoneRegion}
            onRegionChange={set("phoneRegion")}
            value={draft.phone}
            onChange={set("phone")}
            isDisabled={checking}
          />
          {renderField({
            name: "email",
            label: "joinRequest.field.email",
            hint: "joinRequest.field.emailHint",
            required: false,
            type: "email",
            ltr: true,
            autoComplete: "email",
          })}
          <TextField name="address" value={draft.address} onChange={set("address")} isDisabled={checking} className={styles.field}>
            <FieldLabel label={t("joinRequest.field.address")} optional />
            <Input className={styles.input} autoComplete="street-address" />
            <FieldError className={styles.error}>{(state) => errorText(state, t)}</FieldError>
          </TextField>
        </fieldset>

        <fieldset className={join.fieldset}>
          <legend className={join.legend}>{t("joinRequest.section.identity")}</legend>
          {IDENTITY.map(renderField)}
        </fieldset>

        <fieldset className={join.fieldset}>
          <legend className={join.legend}>{t("joinRequest.section.emergency")}</legend>
          {EMERGENCY.map(renderField)}
        </fieldset>

        <fieldset className={join.fieldset}>
          <legend className={join.legend}>{t("joinRequest.section.notes")}</legend>
          {renderField({
            name: "applicant_notes",
            label: "joinRequest.field.notes",
            hint: "joinRequest.field.notesHint",
            required: false,
            multiline: true,
          })}
        </fieldset>

        <Button type="submit" block>
          {checking ? t("joinRequest.checking") : t("joinRequest.continue")}
        </Button>
        <p role="status" className="visually-hidden">
          {checking ? t("joinRequest.checking") : ""}
        </p>
      </Form>
      <div className={styles.links}>
        <Button variant="quiet" onPress={onBack} isDisabled={checking}>
          {t("joinRequest.back")}
        </Button>
      </div>
    </Fragment>
  );
}

function FieldLabel({ label, optional }: { label: string; optional: boolean }) {
  const t = useT();
  return (
    <Label className={styles.label}>
      {label}
      {optional ? <span className={styles.muted}> ({t("joinRequest.optional")})</span> : null}
    </Label>
  );
}

/** Why the national ID gives no date of birth, in the UI's words; null while it is empty (required says so) or valid. */
function nationalIdMessage(value: string, t: (id: ShellMessageId) => string): string | null {
  const problem = nationalIdProblem(value);
  if (problem === null || problem === "blank") return null;
  return t(problem === "length" ? "joinRequest.fieldError.invalid_national_id" : "joinRequest.fieldError.national_id_date");
}

/** A missing or malformed value in the UI's words; anything else is Work Pulse's code, already translated. */
function errorText(state: FieldErrorRenderProps, t: (id: ShellMessageId) => string): string {
  if (state.validationDetails.valueMissing) return t("joinRequest.required");
  // The browser's own email check, in the UI's words rather than the browser's.
  if (state.validationDetails.typeMismatch) return t("joinRequest.fieldError.invalid");
  return state.validationErrors.join(" ");
}

/** The profile as sent: trimmed, blanks left out, the mobile number composed as on sign-in. */
export function profileFromDraft(draft: ProfileDraft, phone: string): JoinProfile {
  const profile: JoinProfile = {};
  const put = (field: keyof JoinProfile, value: string) => {
    const trimmed = value.trim();
    if (trimmed !== "") profile[field] = trimmed;
  };
  put("full_name", draft.full_name);
  put("national_id", draft.national_id);
  put("identity_card_expiry_date", draft.identity_card_expiry_date);
  put("date_of_birth", draft.date_of_birth);
  put("phone_number", phone);
  put("email", draft.email);
  put("address", draft.address);
  put("emergency_contact_name", draft.emergency_contact_name);
  put("emergency_contact_phone", draft.emergency_contact_phone);
  put("emergency_contact_relationship", draft.emergency_contact_relationship);
  put("applicant_notes", draft.applicant_notes);
  return profile;
}
