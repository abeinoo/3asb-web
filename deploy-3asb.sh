#!/usr/bin/env bash
set -Eeuo pipefail

# Deploy the 3asb React frontend from this Mac to the production server.
# Builds locally, uploads to a unique staging directory, creates a release,
# switches the current symlink atomically, and rolls back on frontend HTTP failure.

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

SERVER="root@135.181.46.35"
REMOTE_BASE="/var/www/3asb"
SITE_URL="https://3asb.com"
RELEASE_ID="$(date +%Y%m%d%H%M%S)"
REMOTE_INCOMING="${REMOTE_BASE}/incoming-${RELEASE_ID}"
REMOTE_RELEASE="${REMOTE_BASE}/releases/${RELEASE_ID}"
LOCAL_DIST="${APP_DIR}/apps/web/dist"

echo "== 3asb frontend deployment =="
echo "Branch: $(git branch --show-current 2>/dev/null || echo unknown)"
echo "Commit: $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

if [[ -n "$(git status --porcelain 2>/dev/null || true)" ]]; then
  echo
  echo "WARNING: Local changes will be included in this build:"
  git status --short
fi

for cmd in npm rsync ssh curl; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "ERROR: Missing command: $cmd"; exit 1; }
done

echo
read -r -p "Build and deploy to ${SITE_URL}? Type DEPLOY to continue: " answer
[[ "$answer" == "DEPLOY" ]] || { echo "Cancelled. Nothing was deployed."; exit 0; }

echo
echo "== Building frontend =="
npm run web:build
[[ -s "${LOCAL_DIST}/index.html" && -d "${LOCAL_DIST}/assets" ]] || {
  echo "ERROR: Build output is incomplete: ${LOCAL_DIST}"
  exit 1
}

# BEGIN google-client-id-guard
# The production bundle must carry the production Google OAuth client and never the
# development one (FD-40: a build once picked up apps/web/.env.local's development client,
# and Google answered redirect_uri_mismatch). Scans every file of the build output, not one bundle.
PROD_GOOGLE_CLIENT_ID="914158317178-hv85hs1q0mu4qkng9o7vsocree2u0fe3"
DEV_GOOGLE_CLIENT_ID_PREFIX="914158317178-rabvup69"

verify_google_client_id() {
  local dist="$1"
  local status

  if [[ ! -d "${dist}/assets" ]] || [[ -z "$(find "${dist}/assets" -type f -print -quit 2>/dev/null)" ]]; then
    echo "ERROR: Google client ID check failed: no build assets in ${dist}/assets." >&2
    return 1
  fi

  # grep: 0 = found, 1 = not found, anything else = could not read. Only a clean answer counts.
  status=0
  grep -rqF -e "$PROD_GOOGLE_CLIENT_ID" -- "$dist" || status=$?
  if [[ "$status" -eq 1 ]]; then
    echo "ERROR: Google client ID check failed: the production client ID (${PROD_GOOGLE_CLIENT_ID}) is not in the build." >&2
    echo "       Continue with Google would not work. Check VITE_GOOGLE_CLIENT_ID in apps/web/.env.production." >&2
    return 1
  elif [[ "$status" -ne 0 ]]; then
    echo "ERROR: Google client ID check failed: could not read the build output in ${dist} (grep exit ${status})." >&2
    return 1
  fi

  status=0
  grep -rqF -e "$DEV_GOOGLE_CLIENT_ID_PREFIX" -- "$dist" || status=$?
  if [[ "$status" -eq 0 ]]; then
    echo "ERROR: Google client ID check failed: the development client ID (${DEV_GOOGLE_CLIENT_ID_PREFIX}…) is in the build." >&2
    echo "       Files:" >&2
    grep -rlF -e "$DEV_GOOGLE_CLIENT_ID_PREFIX" -- "$dist" >&2 || true
    echo "       A development value leaked into the production build (for example from apps/web/.env.local)." >&2
    return 1
  elif [[ "$status" -ne 1 ]]; then
    echo "ERROR: Google client ID check failed: could not read the build output in ${dist} (grep exit ${status})." >&2
    return 1
  fi

  echo "Google client ID check passed: production client present, development client absent."
}
# END google-client-id-guard

echo
echo "== Verifying Google client ID =="
verify_google_client_id "$LOCAL_DIST" || {
  echo "Deployment stopped before any upload. Nothing was deployed." >&2
  exit 1
}

echo
echo "== Preparing unique upload directory =="
ssh "$SERVER" "mkdir -p '${REMOTE_INCOMING}'"

echo
echo "== Uploading files =="
rsync -av --delete "${LOCAL_DIST}/" "${SERVER}:${REMOTE_INCOMING}/"

echo
echo "== Creating release and switching current =="
ssh "$SERVER" "bash -s -- '${RELEASE_ID}' '${REMOTE_INCOMING}' '${REMOTE_RELEASE}' '${REMOTE_BASE}'" <<'REMOTE_SCRIPT'
set -Eeuo pipefail
release_id="$1"
incoming="$2"
release="$3"
base="$4"

previous="$(readlink -f "${base}/current" 2>/dev/null || true)"
if [[ -z "$previous" || ! -d "$previous" ]]; then
  echo "ERROR: Cannot identify current release; refusing to deploy."
  exit 1
fi

mkdir -p "$release"
cp -a "${incoming}/." "$release/"
chown -R root:root "$release"
find "$release" -type d -exec chmod 755 {} \;
find "$release" -type f -exec chmod 644 {} \;

test -s "${release}/index.html"
grep -oE '(src|href)="/assets/[^"]+' "${release}/index.html" |
while IFS= read -r ref; do
  asset="${ref#*=}"
  test -s "${release}${asset}" || {
    echo "ERROR: Missing referenced asset: ${asset}"
    exit 1
  }
done

printf '%s' "$previous" > "${base}/.previous-${release_id}"
link="${base}/current.new-${release_id}"
ln -s "$release" "$link"
mv -Tf "$link" "${base}/current"

echo "PREVIOUS_RELEASE=${previous}"
echo "NEW_RELEASE=${release}"
REMOTE_SCRIPT

echo
echo "== Checking public frontend =="
http_code="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 20 "${SITE_URL}/" || true)"
echo "Frontend HTTP: ${http_code}"

if [[ "$http_code" != "200" ]]; then
  echo "ERROR: Frontend check failed. Rolling back..."
  ssh "$SERVER" "bash -s -- '${REMOTE_BASE}' '${RELEASE_ID}'" <<'ROLLBACK_SCRIPT'
set -Eeuo pipefail
base="$1"
release_id="$2"
marker="${base}/.previous-${release_id}"
if [[ ! -s "$marker" ]]; then
  echo "ERROR: Rollback marker missing. Manual recovery is required."
  exit 1
fi
previous="$(cat "$marker")"
link="${base}/current.rollback-${release_id}"
ln -s "$previous" "$link"
mv -Tf "$link" "${base}/current"
echo "Rolled back to: $(readlink -f "${base}/current")"
ROLLBACK_SCRIPT
  exit 1
fi

echo
echo "== Checking API (informational) =="
api_code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 "${SITE_URL}/api/v1/me" || true)"
echo "API HTTP: ${api_code} (401 is expected when not logged in)"

echo
echo "== Deployment complete =="
echo "Release: ${REMOTE_RELEASE}"
echo "Previous releases have been kept."
