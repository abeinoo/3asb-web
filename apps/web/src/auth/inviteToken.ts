/**
 * The registration token from what someone pastes: the whole invite link
 * (`…/join?registration_token=…`, the Rails web link) or the token alone.
 * Returns null for an empty value. Rails decides whether the token is valid.
 */
export function readInviteToken(pasted: string): string | null {
  const value = pasted.trim();
  if (value === "") return null;
  const query = value.indexOf("?");
  if (query !== -1) {
    const token = new URLSearchParams(value.slice(query + 1).split("#")[0]).get("registration_token")?.trim();
    return token ? token : null;
  }
  // A bare token has no spaces; anything else is not a link or a token.
  return /\s/.test(value) ? null : value;
}
