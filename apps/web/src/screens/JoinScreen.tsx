import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { BusinessJoinFlow } from "../join/BusinessJoinFlow";
import { JoinByLink } from "../join/JoinByLink";

const route = getRouteApi("/join");

/**
 * "Join an existing business". By default the applicant searches the business
 * directory and sends their own employee information for review
 * (BusinessJoinFlow). An invite link still works: opened directly
 * (?registration_token=…) or pasted after "I have an invite link" (JoinByLink).
 */
export function JoinScreen() {
  const search = route.useSearch();
  const [mode, setMode] = useState<"search" | "link">(search.registration_token ? "link" : "search");
  return mode === "link" ? (
    <JoinByLink onSearchInstead={() => setMode("search")} />
  ) : (
    <BusinessJoinFlow onInviteLink={() => setMode("link")} />
  );
}
