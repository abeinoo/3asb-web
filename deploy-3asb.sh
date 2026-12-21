#!/usr/bin/env bash
set -Eeuo pipefail

# Deploy the 3asb React frontend from this Mac to the production server.
# Builds locally, uploads to a unique staging directory, creates a release,
# switches the current symlink atomically, and rolls back unless the live site
# serves exactly this build.
#
# Deploys only a clean checkout of origin/main (FD-41). With local work in the usual
# checkout, deploy from a separate worktree:
#   git fetch origin && git worktree add --detach ../3asb-deploy origin/main
#   cd ../3asb-deploy && npm ci && ./deploy-3asb.sh

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$APP_DIR"

SERVER="root@135.181.46.35"
REMOTE_BASE="/var/www/3asb"
SITE_URL="https://3asb.com"
RELEASE_ID="$(date +%Y%m%d%H%M%S)"
REMOTE_INCOMING="${REMOTE_BASE}/incoming-${RELEASE_ID}"
REMOTE_RELEASE="${REMOTE_BASE}/releases/${RELEASE_ID}"
LOCAL_DIST="${APP_DIR}/apps/web/dist"

# BEGIN deploy-source-check
# Only the merged main commit, unmodified, may be built for production: HEAD must be origin/main
# (just fetched), with no tracked or untracked changes. Settings that would override
# apps/web/.env.production (.env.production.local, exported VITE_* variables) are refused too.
verify_deploy_source() {
  local repo="$1"
  local head upstream dirty vars

  if ! git -C "$repo" fetch --quiet origin main; then
    echo "ERROR: Deploy source check failed: could not fetch origin/main." >&2
    return 1
  fi
  head="$(git -C "$repo" rev-parse --verify --quiet HEAD)" || head=""
  upstream="$(git -C "$repo" rev-parse --verify --quiet origin/main)" || upstream=""
  if [[ -z "$head" || -z "$upstream" ]]; then
    echo "ERROR: Deploy source check failed: cannot resolve HEAD or origin/main." >&2
    return 1
  fi
  if [[ "$head" != "$upstream" ]]; then
    echo "ERROR: Deploy source check failed: HEAD (${head}) is not origin/main (${upstream})." >&2
    echo "       Deploy only the merged main commit, for example from a clean worktree (see the top of this script)." >&2
    return 1
  fi
  if ! dirty="$(git -C "$repo" status --porcelain --untracked-files=all)"; then
    echo "ERROR: Deploy source check failed: git status did not run." >&2
    return 1
  fi
  if [[ -n "$dirty" ]]; then
    echo "ERROR: Deploy source check failed: the checkout has local changes, which would enter the build:" >&2
    printf '%s\n' "$dirty" >&2
    return 1
  fi
  if [[ -e "${repo}/apps/web/.env.production.local" ]]; then
    echo "ERROR: Deploy source check failed: apps/web/.env.production.local exists and would override apps/web/.env.production." >&2
    return 1
  fi
  # Names only, never values.
  vars="$(env | sed -n 's/^\(VITE_[A-Za-z0-9_]*\)=.*/\1/p')"
  if [[ -n "$vars" ]]; then
    echo "ERROR: Deploy source check failed: exported VITE_ variables would override the env files:" >&2
    printf '       %s\n' $vars >&2
    return 1
  fi
  echo "Deploy source check passed: clean checkout of origin/main at ${head}."
}
# END deploy-source-check

echo "== 3asb frontend deployment =="
echo "Branch: $(git branch --show-current 2>/dev/null || echo unknown)"
echo "Commit: $(git rev-parse --short HEAD 2>/dev/null || echo unknown)"

echo
echo "== Checking deploy source =="
verify_deploy_source "$APP_DIR" || {
  echo "Deployment stopped before the build. Nothing was deployed." >&2
  exit 1
}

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

# BEGIN remote-asset-check
# Every asset index.html references must exist, non-empty, before current is switched.
test -s "${release}/index.html"
grep -oE '(src|href)="/assets/[^"]+' "${release}/index.html" |
while IFS= read -r ref; do
  asset="${ref#*=\"}"   # src="/assets/x" -> /assets/x (without the quote)
  test -s "${release}${asset}" || {
    echo "ERROR: Missing referenced asset: ${asset}"
    exit 1
  }
done
# END remote-asset-check

printf '%s' "$previous" > "${base}/.previous-${release_id}"
link="${base}/current.new-${release_id}"
ln -s "$release" "$link"
mv -Tf "$link" "${base}/current"

echo "PREVIOUS_RELEASE=${previous}"
echo "NEW_RELEASE=${release}"
REMOTE_SCRIPT

# BEGIN live-release-check
# The live site must serve exactly this build: index.html and every file in assets/, byte for byte,
# and /sign-in must load. HTTP 200 on / alone does not prove the new release is the one served.
verify_live_release() (
  site="$1"
  dist="$2"
  tmp="$(mktemp -d)" || exit 1
  trap 'rm -rf "$tmp"' EXIT

  fetch() { # url, output file; prints the HTTP status ("000" when nothing answered)
    curl -L -sS -o "$2" -w '%{http_code}' --max-time 20 -H 'Cache-Control: no-cache' "$1" 2>/dev/null || true
  }

  code="$(fetch "${site}/" "${tmp}/index.html")"
  if [[ "$code" != "200" ]] || ! cmp -s "${tmp}/index.html" "${dist}/index.html"; then
    echo "Live check: ${site}/ (HTTP ${code}) does not serve this build's index.html." >&2
    exit 1
  fi
  code="$(fetch "${site}/sign-in" "${tmp}/sign-in.html")"
  if [[ "$code" != "200" ]]; then
    echo "Live check: ${site}/sign-in answered HTTP ${code}." >&2
    exit 1
  fi
  count=0
  for file in "${dist}"/assets/*; do
    [[ -f "$file" ]] || continue
    name="${file##*/}"
    code="$(fetch "${site}/assets/${name}" "${tmp}/asset")"
    if [[ "$code" != "200" ]] || ! cmp -s "${tmp}/asset" "$file"; then
      echo "Live check: ${site}/assets/${name} (HTTP ${code}) is not this build's file." >&2
      exit 1
    fi
    count=$((count + 1))
  done
  if [[ "$count" -eq 0 ]]; then
    echo "Live check: this build has no assets to compare." >&2
    exit 1
  fi
  echo "Live check passed: ${site} serves this build (index.html and ${count} assets, byte for byte)."
)
# END live-release-check

echo
echo "== Checking public frontend =="
live_ok=false
for attempt in 1 2 3; do
  if verify_live_release "$SITE_URL" "$LOCAL_DIST"; then
    live_ok=true
    break
  fi
  if [[ "$attempt" -lt 3 ]]; then
    echo "Retrying the live check in 5 seconds..."
    sleep 5
  fi
done

if [[ "$live_ok" != "true" ]]; then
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
  rollback_code="$(curl -L -sS -o /dev/null -w '%{http_code}' --max-time 20 "${SITE_URL}/" || true)"
  echo "Frontend HTTP after rollback: ${rollback_code}"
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
