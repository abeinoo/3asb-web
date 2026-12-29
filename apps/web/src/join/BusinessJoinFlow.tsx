import { composePhoneLogin, DEFAULT_DIAL_REGION, type ApiErrorDetail } from "@3asb/core";
import { useMutation } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Fragment, useState } from "react";
import {
  fieldErrors,
  isNotAcceptingRequests,
  submitJoinRequest,
  validateJoinProfile,
  type DirectoryBusiness,
  type JoinProfile,
} from "../api/businessJoin";
import { AuthLayout } from "../auth/AuthLayout";
import styles from "../auth/Auth.module.css";
import { useDescribeAuthError } from "../auth/authErrors";
import { TextButton } from "../auth/TextButton";
import { useStepFocus } from "../auth/useStepFocus";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useDocumentTitle } from "../i18n/useDocumentTitle";
import { useT } from "../i18n/useT";
import { BusinessLogo, BusinessSearch } from "./BusinessSearch";
import { DocumentsStep, type Photos } from "./DocumentsStep";
import { isDocumentField } from "./fieldErrors";
import join from "./Join.module.css";
import { profileFromDraft, ProfileStep, type ProfileDraft } from "./ProfileStep";

/** Work Pulse's field errors when it names at least one field; null otherwise. */
function namedFieldErrors(error: unknown): Map<string, ApiErrorDetail> | null {
  const fields = fieldErrors(error);
  return fields && [...fields.keys()].some((field) => field !== "") ? fields : null;
}

/** A business name inside a sentence of either language (U+2068…U+2069: first strong isolate). */
const isolate = (text: string) => `\u2068${text}\u2069`;

type StepName = "search" | "business" | "info" | "documents" | "submitted";

const EMPTY_DRAFT: ProfileDraft = {
  full_name: "",
  date_of_birth: "",
  phoneRegion: DEFAULT_DIAL_REGION,
  phone: "",
  email: "",
  address: "",
  national_id: "",
  identity_card_expiry_date: "",
  emergency_contact_name: "",
  emergency_contact_phone: "",
  emergency_contact_relationship: "",
  applicant_notes: "",
};

/**
 * Joining a business found in the directory: search → business → information →
 * ID photos → submitted. Every rule is Work Pulse's: the information is checked there
 * before the photos are asked for, and checked again with the photos on submission.
 * The business is named only by its signed directory id. While contact verification
 * is off (OTP delivery not operational yet), no code is asked for: the phone and email
 * reach the business unverified. No account exists until the business approves.
 */
export function BusinessJoinFlow({ onInviteLink }: { onInviteLink: () => void }) {
  const t = useT();
  const describe = useDescribeAuthError();
  useDocumentTitle(t("join.title"));

  const [step, setStep] = useState<StepName>("search");
  const heading = useStepFocus(step);
  const [query, setQuery] = useState("");
  const [business, setBusiness] = useState<DirectoryBusiness | null>(null);
  const [draft, setDraft] = useState<ProfileDraft>(EMPTY_DRAFT);
  const [photos, setPhotos] = useState<Photos>({ id_front: null, id_back: null });
  const [errors, setErrors] = useState<Map<string, ApiErrorDetail> | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  // Work Pulse refused because the business switched join requests off after the search.
  const [stoppedAccepting, setStoppedAccepting] = useState(false);

  const phone = composePhoneLogin(draft.phoneRegion, draft.phone) ?? "";
  const profile: JoinProfile = profileFromDraft(draft, phone);

  /** The business no longer accepts requests: back to it, now shown as not accepting. Nothing was sent. */
  const refusedAsNotAccepting = (error: unknown): boolean => {
    if (!isNotAcceptingRequests(error)) return false;
    setBusiness((current) => (current ? { ...current, acceptingRequests: false } : current));
    setStoppedAccepting(true);
    setErrors(null);
    setStep("business");
    return true;
  };

  const checking = useMutation({
    mutationFn: ({ id, data }: { id: string; data: JoinProfile }) => validateJoinProfile(id, data),
    onSuccess: () => {
      setErrors(null);
      setStep("documents");
    },
    onError: (error) => {
      if (refusedAsNotAccepting(error)) return;
      setErrors(fieldErrors(error));
    },
  });

  const sending = useMutation({
    mutationFn: async ({ id, data, idFront, idBack }: { id: string; data: JoinProfile; idFront: File; idBack: File }) => {
      setProgress(0);
      try {
        await submitJoinRequest({ businessId: id, profile: data, idFront, idBack, onProgress: setProgress });
      } finally {
        setProgress(null);
      }
    },
    onSuccess: () => {
      setErrors(null);
      setPhotos({ id_front: null, id_back: null });
      setStep("submitted");
    },
    onError: (error) => {
      if (refusedAsNotAccepting(error)) return;
      const fields = namedFieldErrors(error);
      if (!fields) return;
      // A refused field: back to the step that has it, the refused photo dropped.
      if (fields.has("id_front")) setPhotos((current) => ({ ...current, id_front: null }));
      if (fields.has("id_back")) setPhotos((current) => ({ ...current, id_back: null }));
      setErrors(fields);
      setStep([...fields.keys()].every(isDocumentField) ? "documents" : "info");
    },
  });

  const select = (chosen: DirectoryBusiness) => {
    setBusiness(chosen);
    setStoppedAccepting(false);
    checking.reset();
    sending.reset();
    setStep("business");
  };

  const changeDraft = (next: ProfileDraft) => {
    setDraft(next);
    checking.reset();
  };

  const changePhotos = (next: Photos) => {
    setPhotos(next);
    sending.reset();
    if (errors) {
      const kept = new Map(errors);
      if (next.id_front !== photos.id_front) kept.delete("id_front");
      if (next.id_back !== photos.id_back) kept.delete("id_back");
      setErrors(kept.size > 0 ? kept : null);
    }
  };

  const send = () => {
    const { id_front: idFront, id_back: idBack } = photos;
    if (!business || !idFront || !idBack || sending.isPending) return;
    sending.mutate({ id: business.id, data: profile, idFront, idBack });
  };

  const checkFailure =
    checking.isError && !fieldErrors(checking.error) && !isNotAcceptingRequests(checking.error) ? describe(checking.error) : null;
  const sendFailure =
    sending.isError && !namedFieldErrors(sending.error) && !isNotAcceptingRequests(sending.error) ? describe(sending.error) : null;

  let body;
  switch (step) {
    case "search":
      body = <BusinessSearch headingRef={heading} query={query} onQueryChange={setQuery} onSelect={select} onInviteLink={onInviteLink} />;
      break;

    case "business":
      body = business ? (
        <Fragment>
          <h1 ref={heading} tabIndex={-1}>
            {t("joinRequest.selectedTitle")}
          </h1>
          <div className={styles.identity}>
            <span className={styles.identityText}>
              <span className={styles.muted}>{t("joinRequest.selectedBusiness")}</span>
              <bdi className={styles.identityValue}>{business.name}</bdi>
              <span className={join.meta}>{t("joinRequest.branchCount", { count: business.branchCount })}</span>
            </span>
            <BusinessLogo business={business} />
          </div>
          {business.acceptingRequests ? (
            <Fragment>
              <p className={styles.muted}>{t("joinRequest.selectedIntro")}</p>
              <Button block onPress={() => setStep("info")}>
                {t("joinRequest.continue")}
              </Button>
            </Fragment>
          ) : stoppedAccepting ? (
            <Notice tone="error">
              <p>{t("joinRequest.stoppedAccepting")}</p>
            </Notice>
          ) : (
            <Notice tone="info">
              <p>{t("joinRequest.notAcceptingBody")}</p>
            </Notice>
          )}
          <div className={styles.links}>
            <TextButton onPress={() => setStep("search")}>{t("joinRequest.changeBusiness")}</TextButton>
          </div>
        </Fragment>
      ) : null;
      break;

    case "info":
      body = (
        <ProfileStep
          headingRef={heading}
          draft={draft}
          onChange={changeDraft}
          errors={errors}
          checking={checking.isPending}
          failure={
            checkFailure ? (
              <Notice tone="error">
                <p>{checkFailure.message}</p>
                <ErrorReference requestId={checkFailure.requestId} />
              </Notice>
            ) : null
          }
          onSubmit={() => {
            if (!business) return;
            setErrors((current) => (current ? new Map([...current].filter(([field]) => isDocumentField(field))) : null));
            checking.mutate({ id: business.id, data: profile });
          }}
          onBack={() => setStep("business")}
        />
      );
      break;

    case "documents":
      body = (
        <DocumentsStep
          headingRef={heading}
          photos={photos}
          onChange={changePhotos}
          errors={errors}
          sending={sending.isPending}
          progress={progress}
          failure={
            sendFailure ? (
              <Notice tone="error">
                <p>{sendFailure.message}</p>
                <ErrorReference requestId={sendFailure.requestId} />
              </Notice>
            ) : null
          }
          onSubmit={send}
          onBack={() => setStep("info")}
        />
      );
      break;

    case "submitted":
      body = (
        <Fragment>
          <span className={join.pending}>{t("joinRequest.pendingBadge")}</span>
          <h1 ref={heading} tabIndex={-1}>
            {t("joinRequest.submittedTitle")}
          </h1>
          <p>{t("joinRequest.submittedBody", { business: isolate(business?.name ?? "") })}</p>
          <p className={styles.muted}>{t("joinRequest.nothingCreated")}</p>
          <div className={styles.links}>
            <Link to="/sign-in" className={styles.textLink}>
              {t("auth.backToSignIn")}
            </Link>
          </div>
        </Fragment>
      );
      break;
  }

  return <AuthLayout>{body}</AuthLayout>;
}
