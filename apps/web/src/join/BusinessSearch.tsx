import { useInfiniteQuery } from "@tanstack/react-query";
import { Fragment, useEffect, useId, useState, type RefObject } from "react";
import { Button as AriaButton, Input, Label, SearchField, Text } from "react-aria-components";
import { MIN_SEARCH_LENGTH, searchBusinesses, type DirectoryBusiness } from "../api/businessJoin";
import styles from "../auth/Auth.module.css";
import { useDescribeAuthError } from "../auth/authErrors";
import { TextButton } from "../auth/TextButton";
import { Button } from "../components/Button";
import { ErrorReference, Notice } from "../components/States";
import { useT } from "../i18n/useT";
import join from "./Join.module.css";

/** Waits this long after the last keystroke before searching. */
export const SEARCH_DEBOUNCE_MS = 300;

function useDebounced(value: string, delay: number): string {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export interface BusinessSearchProps {
  headingRef: RefObject<HTMLHeadingElement | null>;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (business: DirectoryBusiness) => void;
  onInviteLink: () => void;
}

/**
 * The public business directory: name search, then one card per business. Every
 * registered business is listed; one that isn't accepting requests says so (and
 * can still be opened, to explain). Only the published fields are shown.
 */
export function BusinessSearch({ headingRef, query, onQueryChange, onSelect, onInviteLink }: BusinessSearchProps) {
  const t = useT();
  const describe = useDescribeAuthError();
  const hintId = useId();
  const settled = useDebounced(query.trim(), SEARCH_DEBOUNCE_MS);
  const enabled = settled.length >= MIN_SEARCH_LENGTH;

  const results = useInfiniteQuery({
    queryKey: ["business-directory", settled],
    queryFn: ({ pageParam, signal }) => searchBusinesses(settled, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => last.nextPage ?? undefined,
    enabled,
    retry: false,
    staleTime: 30_000,
  });

  const businesses = results.data?.pages.flatMap((page) => page.businesses) ?? [];
  const total = results.data?.pages[0]?.total ?? businesses.length;
  const failure = results.isError ? describe(results.error) : null;
  const searching = enabled && results.isPending;

  return (
    <Fragment>
      <h1 ref={headingRef} tabIndex={-1}>
        {t("joinRequest.searchTitle")}
      </h1>
      <p className={styles.muted}>{t("joinRequest.searchIntro")}</p>
      <div className={join.searchRow} role="search">
        <SearchField value={query} onChange={onQueryChange} className={styles.field} aria-describedby={hintId}>
          <Label className={styles.label}>{t("joinRequest.searchLabel")}</Label>
          <Input className={styles.input} autoComplete="organization" spellCheck={false} />
          <Text slot="description" id={hintId} className={styles.hint}>
            {t("joinRequest.searchHint")}
          </Text>
        </SearchField>
      </div>

      <p role="status" className={join.status}>
        {searching
          ? t("joinRequest.searching")
          : enabled && results.isSuccess && businesses.length > 0
            ? t("joinRequest.resultsCount", { count: total })
            : ""}
      </p>

      {failure ? (
        <Notice tone="error">
          <p>{t("joinRequest.searchFailed")}</p>
          <p>{failure.message}</p>
          <ErrorReference requestId={failure.requestId} />
          <TextButton onPress={() => void results.refetch()}>{t("joinRequest.retry")}</TextButton>
        </Notice>
      ) : null}

      {enabled && results.isSuccess && businesses.length === 0 ? (
        <Notice tone="info">
          <p>{t("joinRequest.noResults", { query: settled })}</p>
          <p>{t("joinRequest.noResultsBody")}</p>
        </Notice>
      ) : null}

      {businesses.length > 0 ? (
        <ul className={join.results} aria-label={t("joinRequest.results")}>
          {businesses.map((business) => (
            <li key={business.id}>
              <BusinessCard business={business} onSelect={onSelect} />
            </li>
          ))}
        </ul>
      ) : null}

      {results.hasNextPage ? (
        <Button variant="quiet" block isDisabled={results.isFetchingNextPage} onPress={() => void results.fetchNextPage()}>
          {results.isFetchingNextPage ? t("joinRequest.loadingMore") : t("joinRequest.showMore")}
        </Button>
      ) : null}

      <div className={styles.links}>
        <TextButton onPress={onInviteLink}>{t("joinRequest.haveInvite")}</TextButton>
      </div>
    </Fragment>
  );
}

function BusinessCard({ business, onSelect }: { business: DirectoryBusiness; onSelect: (business: DirectoryBusiness) => void }) {
  const t = useT();
  return (
    <AriaButton className={join.card} onPress={() => onSelect(business)}>
      <BusinessLogo business={business} />
      <span className={join.cardText}>
        <bdi className={join.cardName}>{business.name}</bdi>
        <span className={join.meta}>
          <span>{t("joinRequest.branchCount", { count: business.branchCount })}</span>
          {business.acceptingRequests ? null : <span className={join.closed}>{t("joinRequest.notAccepting")}</span>}
        </span>
      </span>
      <span aria-hidden="true" className={styles.optionChevron} />
    </AriaButton>
  );
}

/** The logo (decorative: the name is next to it), or the name's first letter. */
export function BusinessLogo({ business }: { business: DirectoryBusiness }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={join.logo} aria-hidden="true">
      {business.logoUrl && !failed ? (
        <img src={business.logoUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        Array.from(business.name.trim())[0]?.toLocaleUpperCase() ?? ""
      )}
    </span>
  );
}
