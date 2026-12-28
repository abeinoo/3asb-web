import type { ApiErrorDetail } from "@3asb/core";
import { Fragment, useEffect, useId, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import styles from "../auth/Auth.module.css";
import { Button } from "../components/Button";
import buttonStyles from "../components/Button.module.css";
import { Notice } from "../components/States";
import { useT } from "../i18n/useT";
import { fieldErrorMessageId, photoProblem, PHOTO_TYPES, type DocumentField } from "./fieldErrors";
import join from "./Join.module.css";

export type Photos = Record<DocumentField, File | null>;

export interface DocumentsStepProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  photos: Photos;
  onChange: (photos: Photos) => void;
  /** Work Pulse's errors for id_front / id_back from the last submission. */
  errors: Map<string, ApiErrorDetail> | null;
  /** The request is being sent; progress is the upload fraction (0–1) when known. */
  sending: boolean;
  progress: number | null;
  /** A failure that names no field (network, rate limit, unavailable). */
  failure: ReactNode;
  /** Sends the request: the information and both photos. */
  onSubmit: () => void;
  onBack: () => void;
}

/**
 * Both sides of the national ID, and the last step: the photos stay in the browser
 * until the applicant sends the request, and are uploaded only with it.
 */
export function DocumentsStep({ headingRef, photos, onChange, errors, sending, progress, failure, onSubmit, onBack }: DocumentsStepProps) {
  const t = useT();
  const [attempted, setAttempted] = useState(false);
  const [local, setLocal] = useState<Partial<Record<DocumentField, string>>>({});

  const choose = (side: DocumentField, file: File | null) => {
    const problem = file ? photoProblem(file) : null;
    setLocal((current) => ({ ...current, [side]: problem ? t(`joinRequest.fieldError.${problem}`) : undefined }));
    // A file Work Pulse would refuse is not kept.
    onChange({ ...photos, [side]: problem ? null : file });
  };

  const messageFor = (side: DocumentField): string | null => {
    if (local[side]) return local[side];
    // Work Pulse's answer about a photo stands until another one is chosen (the flow drops it then).
    const detail = errors?.get(side);
    if (detail) return t(fieldErrorMessageId(detail));
    return attempted && !photos[side] ? t("joinRequest.fileMissing") : null;
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAttempted(true);
    if (!sending && photos.id_front && photos.id_back) onSubmit();
  };

  return (
    <Fragment>
      <p className={join.steps}>{t("joinRequest.stepOf", { step: 2, total: 2 })}</p>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("joinRequest.documentsTitle")}
      </h1>
      <p className={styles.muted}>{t("joinRequest.documentsIntro")}</p>
      <form className={styles.form} onSubmit={submit} noValidate aria-label={t("joinRequest.documentsTitle")}>
        <div className={join.photos}>
          <PhotoInput side="id_front" label={t("joinRequest.idFront")} file={photos.id_front} error={messageFor("id_front")} onChoose={choose} />
          <PhotoInput side="id_back" label={t("joinRequest.idBack")} file={photos.id_back} error={messageFor("id_back")} onChoose={choose} />
        </div>
        {attempted && (!photos.id_front || !photos.id_back) ? (
          <Notice tone="error">
            <p>{t("joinRequest.fixErrors")}</p>
          </Notice>
        ) : null}
        {failure}
        <p className={styles.muted}>{t("joinRequest.sendNote")}</p>
        <Button type="submit" block isDisabled={sending}>
          {sending ? t("auth.sending") : t("joinRequest.sendRequest")}
        </Button>
        {progress !== null ? (
          <div className={join.photo}>
            <progress className={join.progress} value={progress} max={1} aria-label={t("joinRequest.uploadLabel")} />
            <p className={join.progressLabel} role="status">
              {t("joinRequest.uploading", { percent: progress })}
            </p>
          </div>
        ) : null}
      </form>
      <div className={styles.links}>
        <Button variant="quiet" onPress={onBack} isDisabled={sending}>
          {t("joinRequest.back")}
        </Button>
      </div>
    </Fragment>
  );
}

interface PhotoInputProps {
  side: DocumentField;
  label: string;
  file: File | null;
  error: string | null;
  onChoose: (side: DocumentField, file: File | null) => void;
}

function PhotoInput({ side, label, file, error, onChoose }: PhotoInputProps) {
  const t = useT();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const preview = usePreview(file);

  return (
    <div className={join.photo}>
      <label htmlFor={inputId} className={styles.label}>
        {label}
      </label>
      <div className={join.preview} data-filled={preview ? "" : undefined}>
        {preview ? <img src={preview} alt={t("joinRequest.fileChosen", { name: file?.name ?? "" })} /> : <span>{label}</span>}
      </div>
      {/* The native control stays focusable and labelled; its browser-language button is replaced by ours. */}
      <input
        id={inputId}
        name={side}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className={`visually-hidden ${join.fileInput}`}
        aria-describedby={error ? `${hintId} ${errorId}` : hintId}
        aria-invalid={error ? true : undefined}
        required
        onChange={(event) => onChoose(side, event.currentTarget.files?.[0] ?? null)}
      />
      <label htmlFor={inputId} className={`${buttonStyles.button} ${join.pick}`} data-variant="quiet" data-block="">
        {file ? t("joinRequest.replaceFile") : t("joinRequest.chooseFile")}
      </label>
      <p id={hintId} className={styles.hint}>
        {file ? t("joinRequest.fileChosen", { name: file.name }) : t("joinRequest.fileHint")}
      </p>
      {error ? (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * A preview of the chosen photo, read in the browser (it is not uploaded here).
 * A data URL, so nothing has to be revoked; a stale read is ignored.
 */
function usePreview(file: File | null): string | null {
  const [read, setRead] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file || typeof FileReader === "undefined") return;
    let live = true;
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (live && typeof reader.result === "string") setRead({ file, url: reader.result });
    });
    reader.readAsDataURL(file);
    return () => {
      live = false;
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [file]);
  return read && read.file === file ? read.url : null;
}
