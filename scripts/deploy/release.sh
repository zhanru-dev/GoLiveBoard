#!/usr/bin/env bash
# Releases one commit to the AWS demo environment (docs/06, section 4); run
# by .github/workflows/deploy.yml once its images are in ECR and its files
# are in the releases bucket:
#
#   0. snapshot: when a migration this release adds is risky (it drops,
#                renames, changes a type, or updates or deletes rows:
#                scripts/migration-risk.mjs), or when that cannot be told,
#                an RDS snapshot first, kept with the two before it; no
#                snapshot, no migration;
#   1. migrate:  prisma migrate deploy on the host (expand-and-contract, so
#                the running release keeps working);
#   2. deploy:   start the release; the host answers with the SHA it ran
#                before ("previous=") and the last one that passed the smoke
#                tests ("last_good=");
#   3. ready:    wait for /api/v1/health/ready on the public URL;
#   4. smoke:    the smoke tests against the public URL; once they pass, the
#                host records the release as the last known good one;
#   5. on any failure after step 2 began: deploy the last known good release
#      again ("previous" before the host knew one), wait
#      until it is ready and passes the smoke tests (without the drill's
#      forced failure), once more after a pause if it does not, then fail,
#      so the run is red and the site is up. If both attempts fail, the log
#      and an error annotation say so; the uptime alarm emails if the site
#      is down (docs/06, section 7).
#
# Settings (the workflow passes them):
#   SHA             the commit to release (40 hex digits)
#   INSTANCE_ID     the host
#   DEPLOY_DOCUMENT the SSM document that runs infra/deploy/host-deploy.sh
#   SITE_URL        e.g. https://goliveboard.example.com
#   SMOKE_COMMAND   the smoke tests, e.g. "npx playwright test ..."
#   SMOKE_REPORTS   where each smoke run's HTML report goes (default
#                   smoke-reports): release/, then rollback-1/ and rollback-2/,
#                   so the rollback's run cannot overwrite the report of the
#                   run that failed (Playwright empties its report folder)
#   DB_INSTANCE_ID  the RDS instance, e.g. goliveboard-demo
#   RISK_COMMAND    prints the risky migrations new since the SHA it is given
#                   (default: node scripts/deploy/risky-migrations-since.mjs)
#   SNAPSHOT_FORCE  "1": take the snapshot anyway (a rehearsal)
#   SNAPSHOTS_KEPT  pre-migration snapshots kept (default 3)
#   ROLLBACK_PAUSE  seconds before the second rollback attempt (default 20)
#   READY_TIMEOUT   seconds to wait for readiness (default 180)
#   POLL_SECONDS    seconds between polls (default 5)
set -uo pipefail

: "${SHA:?}" "${INSTANCE_ID:?}" "${DEPLOY_DOCUMENT:?}" "${SITE_URL:?}" "${SMOKE_COMMAND:?}" "${DB_INSTANCE_ID:?}"
RISK_COMMAND=${RISK_COMMAND:-node scripts/deploy/risky-migrations-since.mjs}
SNAPSHOTS_KEPT=${SNAPSHOTS_KEPT:-3}
ROLLBACK_PAUSE=${ROLLBACK_PAUSE:-20}
READY_TIMEOUT=${READY_TIMEOUT:-180}
POLL_SECONDS=${POLL_SECONDS:-5}
SMOKE_REPORTS=${SMOKE_REPORTS:-smoke-reports}

if [[ ! $SHA =~ ^[0-9a-f]{40}$ ]]; then
  echo "SHA must be a full commit SHA, not '$SHA'" >&2
  exit 2
fi

log() { echo "[release] $*" >&2; }

# The smoke tests, with their HTML report in a folder of this run's own.
smoke() {
  PLAYWRIGHT_HTML_OUTPUT_DIR="$SMOKE_REPORTS/$1" bash -c "$SMOKE_COMMAND"
}

# Runs the deploy document on the host and waits for it; prints its output,
# also when it failed: a deploy says "previous=" before it starts the
# release, and a rollback needs it most when the release never came up.
host() {
  local action=$1 sha=${2:-} id status
  id=$(aws ssm send-command --instance-ids "$INSTANCE_ID" --document-name "$DEPLOY_DOCUMENT" \
    --parameters "Action=$action,Sha=$sha" --query Command.CommandId --output text) || return 1
  while true; do
    sleep "$POLL_SECONDS"
    status=$(aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE_ID" \
      --query Status --output text 2>/dev/null) || continue
    case $status in
      Pending | InProgress | Delayed) ;;
      Success)
        aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE_ID" \
          --query StandardOutputContent --output text
        return 0
        ;;
      *)
        log "host: $action $sha ended $status"
        aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE_ID" \
          --query StandardOutputContent --output text || true
        aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE_ID" \
          --query StandardErrorContent --output text >&2 || true
        return 1
        ;;
    esac
  done
}

ready() {
  local deadline=$((SECONDS + READY_TIMEOUT))
  while ((SECONDS < deadline)); do
    if curl -fsS -o /dev/null --max-time 10 "$SITE_URL/api/v1/health/ready"; then
      return 0
    fi
    sleep "$POLL_SECONDS"
  done
  log "not ready after ${READY_TIMEOUT}s"
  return 1
}

previous=""
last_good=""

# Records a release as the last known good one: it is running and has just
# passed the smoke tests. A failure here leaves the older record, not the
# site, wrong: the next rollback goes further back.
verified() {
  if host verified "$1" >/dev/null; then
    log "$1 is the last known good release"
  else
    log "could not record $1 as the last known good release"
  fi
}

rollback() {
  # The last release that passed the smoke tests; the one that ran before,
  # until the host has recorded one. "previous" may have been healthy but
  # never verified, when a release and its rollback both failed.
  local target=""
  if [[ -n $last_good && $last_good != "$SHA" ]]; then
    target=$last_good
  elif [[ -n $previous && $previous != "$SHA" ]]; then
    target=$previous
  fi
  if [[ -z $target ]]; then
    log "nothing to roll back to (first release, or the same commit)"
    return 1
  fi
  local attempt
  for attempt in 1 2; do
    log "rolling back to $target (attempt $attempt of 2)"
    # This checkout's smoke tests, against the previous release: they check
    # what every release must do, never this release's new features.
    if host deploy "$target" >/dev/null && ready && SMOKE_FORCE_FAILURE="" smoke "rollback-$attempt"; then
      log "rolled back to $target: ready, and its smoke tests pass"
      verified "$target"
      return 0
    fi
    if ((attempt < 2)); then
      sleep "$ROLLBACK_PAUSE"
    fi
  done
  log "ROLLBACK FAILED: $target is not ready and passing its smoke tests after 2 attempts; the site may be down"
  echo "::error title=Rollback failed::$target did not come back ready and passing its smoke tests. Check the site; the uptime alarm emails if it is down (runbooks/deploy-and-roll-back.md)." >&2
  return 1
}

# Keeps the newest SNAPSHOTS_KEPT pre-migration snapshots. Their names end
# in the UTC time they were taken. A failure here only costs storage.
prune() {
  local ids id
  ids=$(aws rds describe-db-snapshots --db-instance-identifier "$DB_INSTANCE_ID" --snapshot-type manual \
    --query "DBSnapshots[?starts_with(DBSnapshotIdentifier, '$DB_INSTANCE_ID-pre-')].DBSnapshotIdentifier" \
    --output text) || { log "could not list the snapshots; keeping them all"; return 0; }
  for id in $(tr -s '\t ' '\n' <<<"$ids" | awk -F- 'NF { print $NF, $0 }' | sort -r |
    tail -n +$((SNAPSHOTS_KEPT + 1)) | cut -d' ' -f2); do
    if aws rds delete-db-snapshot --db-snapshot-identifier "$id" >/dev/null; then
      log "deleted the older snapshot $id"
    else
      log "could not delete the older snapshot $id"
    fi
  done
}

snapshot() {
  local id
  id="$DB_INSTANCE_ID-pre-${SHA:0:12}-$(date -u +%Y%m%d%H%M%S)"
  log "snapshot $id"
  aws rds create-db-snapshot --db-instance-identifier "$DB_INSTANCE_ID" --db-snapshot-identifier "$id" \
    --tags Key=Purpose,Value=pre-migration Key=Release,Value="$SHA" >/dev/null || return 1
  aws rds wait db-snapshot-available --db-snapshot-identifier "$id" || return 1
  log "snapshot $id is available"
  prune
}

# What runs now; a failed command's output is not trusted.
running=""
if current=$(host current ""); then
  running=$(sed -n 's/^current=\([0-9a-f]\{40\}\)$/\1/p' <<<"$current" | tail -n 1)
fi
if risky=$(bash -c "$RISK_COMMAND \"\$1\"" _ "$running"); then
  if [[ -n $risky ]]; then
    log "risky migrations since ${running:-nothing}:"
    while IFS= read -r line; do log "  $line"; done <<<"$risky"
    reason="risky migrations"
  elif [[ ${SNAPSHOT_FORCE:-} == 1 ]]; then
    reason="asked for"
  else
    reason=""
  fi
else
  log "cannot tell which migrations are new; a snapshot to be safe"
  reason="unknown migrations"
fi
if [[ -n $reason ]]; then
  log "snapshot before migrating ($reason)"
  if ! snapshot; then
    log "the snapshot failed; nothing migrated, the running release stays"
    exit 1
  fi
fi

log "migrating for $SHA"
if ! host migrate "$SHA" >/dev/null; then
  # Nothing changed for users: the running release is untouched.
  log "migration failed; the running release stays"
  exit 1
fi

log "deploying $SHA"
output=$(host deploy "$SHA")
deployed=$?
previous=$(printf '%s\n' "$output" | sed -n 's/^previous=\([0-9a-f]\{40\}\)$/\1/p' | tail -n 1)
last_good=$(printf '%s\n' "$output" | sed -n 's/^last_good=\([0-9a-f]\{40\}\)$/\1/p' | tail -n 1)
log "previous release: ${previous:-none}; last known good: ${last_good:-none recorded}"

if ((deployed != 0)); then
  log "the release did not become healthy"
  rollback
  exit 1
fi

if ! ready; then
  rollback
  exit 1
fi

log "smoke tests against $SITE_URL"
if ! smoke release; then
  log "smoke tests failed"
  rollback
  exit 1
fi

verified "$SHA"
log "released $SHA"
