import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * scripts/deploy/release.sh, the deploy pipeline's release step (docs/06,
 * section 4), against fakes of `aws` and `curl` that record what the script
 * asks the host to do: the order of migrate, deploy and rollback is the
 * whole point of the script.
 */
const RELEASE = fileURLToPath(new URL("./deploy/release.sh", import.meta.url));
const SHA = "a".repeat(40);
const PREVIOUS = "b".repeat(40);

/**
 * A fake `aws ssm`: send-command records "<action> <sha>"; the command
 * succeeds unless FAIL names it ("migrate", "current", or "deploy:<sha>").
 * A deploy prints "previous=$PREVIOUS" (when set) and makes its SHA the one
 * running; "current" prints "current=$PREVIOUS".
 *
 * And a fake `aws rds`, for the snapshot before a risky migration: each
 * call is recorded as "snapshot create|wait|list|delete <id>"; FAIL names
 * "snapshot-create", "snapshot-wait", "snapshot-list" or "snapshot-delete"
 * to make it fail; the list answers $SNAPSHOTS.
 */
const FAKE_AWS = String.raw`#!/usr/bin/env bash
set -u
state=$FAKE_STATE
args="$*"
arg() { local key=$1; shift; while (($#)); do [[ $1 == "$key" ]] && { echo "$2"; return; }; shift; done; }
case $args in
  "ssm send-command"*)
    params=$(arg --parameters "$@")
    action=$(sed -n 's/^Action=\([a-z]*\),Sha=\(.*\)$/\1/p' <<<"$params")
    sha=$(sed -n 's/^Action=\([a-z]*\),Sha=\(.*\)$/\2/p' <<<"$params")
    echo "$action\${sha:+ $sha}" >> "$state/calls"
    n=$(($(wc -l < "$state/calls")))
    echo "$action $sha" > "$state/command-$n"
    echo "command-$n"
    ;;
  "rds "*)
    failing=" \${FAIL:-} "
    case $2 in
      create-db-snapshot) step=create; id=$(arg --db-snapshot-identifier "$@") ;;
      wait) step=wait; id=$(arg --db-snapshot-identifier "$@") ;;
      describe-db-snapshots) step=list; id=$(arg --db-instance-identifier "$@") ;;
      delete-db-snapshot) step=delete; id=$(arg --db-snapshot-identifier "$@") ;;
      *) echo "unexpected aws $args" >&2; exit 64 ;;
    esac
    echo "snapshot $step $id" >> "$state/calls"
    [[ $step == create ]] && echo "$args" > "$state/create-args"
    [[ $failing == *" snapshot-$step "* ]] && exit 1
    [[ $step == list ]] && echo "\${SNAPSHOTS:-}"
    exit 0
    ;;
  "ssm get-command-invocation"*)
    id=$(arg --command-id "$@")
    read -r action sha < "$state/$id"
    query=$(arg --query "$@")
    failing=" \${FAIL:-} "
    if [[ $failing == *" $action "* || $failing == *" $action:$sha "* ]]; then status=Failed; else status=Success; fi
    case $query in
      Status) echo "$status" ;;
      StandardOutputContent)
        if [[ $action == current ]]; then
          [[ -n \${PREVIOUS:-} ]] && echo "current=$PREVIOUS"
        fi
        if [[ $action == deploy ]]; then
          [[ -n \${PREVIOUS:-} ]] && echo "previous=$PREVIOUS"
          [[ -n \${LAST_GOOD:-} ]] && echo "last_good=$LAST_GOOD"
          echo "$sha" > "$state/running"
          echo "deployed=$sha"
        fi
        ;;
      StandardErrorContent) echo "fake failure" ;;
    esac
    ;;
  *) echo "unexpected aws $args" >&2; exit 64 ;;
esac
`;

/** A fake `curl`: ready unless the running SHA is listed in NOT_READY. */
const FAKE_CURL = String.raw`#!/usr/bin/env bash
running=$(cat "$FAKE_STATE/running" 2>/dev/null)
[[ " \${NOT_READY:-} " == *" $running "* ]] && exit 22
exit 0
`;

/**
 * A fake risk check (RISK_COMMAND): records the SHA it was given, prints
 * $RISKY and exits with $RISK_EXIT.
 */
const FAKE_RISK = String.raw`#!/usr/bin/env bash
echo "$1" >> "$FAKE_STATE/risk-calls"
[[ -n \${RISKY:-} ]] && printf '%s\n' "$RISKY"
exit \${RISK_EXIT:-0}
`;

/** String.raw keeps "\${": bash needs a plain "${". */
const shell = (script) => script.replaceAll("\\${", "${");

function release(env = {}) {
  const dir = mkdtempSync(join(tmpdir(), "release-test-"));
  writeFileSync(join(dir, "aws"), shell(FAKE_AWS));
  writeFileSync(join(dir, "curl"), shell(FAKE_CURL));
  writeFileSync(join(dir, "risk"), shell(FAKE_RISK));
  for (const fake of ["aws", "curl", "risk"]) {
    chmodSync(join(dir, fake), 0o755);
  }
  writeFileSync(join(dir, "calls"), "");
  writeFileSync(join(dir, "risk-calls"), "");
  const result = spawnSync("bash", [RELEASE], {
    encoding: "utf8",
    timeout: 20_000,
    env: {
      PATH: `${dir}:${process.env.PATH ?? ""}`,
      FAKE_STATE: dir,
      SHA,
      INSTANCE_ID: "i-0123456789abcdef0",
      DEPLOY_DOCUMENT: "goliveboard-demo-deploy",
      SITE_URL: "https://goliveboard.example.com",
      SMOKE_COMMAND: "exit 0",
      DB_INSTANCE_ID: "goliveboard-demo",
      RISK_COMMAND: "risk",
      READY_TIMEOUT: "1",
      POLL_SECONDS: "0",
      ROLLBACK_PAUSE: "0",
      PREVIOUS,
      ...env,
    },
  });
  const lines = (file) =>
    readFileSync(join(dir, file), "utf8")
      .split("\n")
      .filter((line) => line !== "");
  const steps = lines("calls");
  const created = (() => {
    try {
      return readFileSync(join(dir, "create-args"), "utf8").trim();
    } catch {
      return "";
    }
  })();
  return {
    status: result.status,
    // What the host is asked to do, after asking what runs: the order of
    // migrate, deploy and rollback.
    calls: steps.filter(
      (step) =>
        step !== "current" &&
        !step.startsWith("snapshot ") &&
        !step.startsWith("verified "),
    ),
    steps,
    risk: lines("risk-calls"),
    // The report folder each smoke run was given, in order (reported()).
    reports: (() => {
      try {
        return lines("reports");
      } catch {
        return [];
      }
    })(),
    created,
    log: result.stderr,
  };
}

/** Smoke tests that fail on this release only: the previous one passes them. */
const FAILS_ON_THIS_RELEASE = `[[ $(cat "$FAKE_STATE/running") != ${SHA} ]]`;

const SNAPSHOT = new RegExp(
  `^goliveboard-demo-pre-${SHA.slice(0, 12)}-\\d{14}$`,
);

// Each test runs the script in bash with fake commands; see host-deploy.test.mjs.
describe("release.sh", { timeout: 30_000 }, () => {
  it("migrates, then deploys, and stops there when the release is healthy", () => {
    const run = release();

    expect(run.calls).toEqual([`migrate ${SHA}`, `deploy ${SHA}`]);
    expect(run.status, run.log).toBe(0);
  });

  it("deploys the previous release again when the smoke tests fail, and fails the run", () => {
    const run = release({ SMOKE_COMMAND: FAILS_ON_THIS_RELEASE });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.status).toBe(1);
    expect(run.log).toContain(
      `rolled back to ${PREVIOUS}: ready, and its smoke tests pass`,
    );
  });

  it("rolls back when the release never becomes healthy on the host", () => {
    const run = release({ FAIL: `deploy:${SHA}` });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.status).toBe(1);
  });

  it("rolls back when the public URL never says it is ready", () => {
    const run = release({ NOT_READY: SHA });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.status).toBe(1);
  });

  it("deploys nothing when the migration fails: the running release stays", () => {
    const run = release({ FAIL: "migrate" });

    expect(run.calls).toEqual([`migrate ${SHA}`]);
    expect(run.status).toBe(1);
  });

  it("fails without a rollback on the first release, when there is nothing to go back to", () => {
    const run = release({ PREVIOUS: "", SMOKE_COMMAND: "exit 1" });

    expect(run.calls).toEqual([`migrate ${SHA}`, `deploy ${SHA}`]);
    expect(run.status).toBe(1);
    expect(run.log).toContain("nothing to roll back to");
  });

  it("refuses anything but a full commit SHA before touching the host", () => {
    const run = release({ SHA: "main; rm -rf /" });

    expect(run.calls).toEqual([]);
    expect(run.status).toBe(2);
  });
});

const snapshotSteps = (steps) =>
  steps
    .filter((step) => step.startsWith("snapshot "))
    .map((step) => step.replace(/goliveboard-demo-pre-a{12}-\d{14}/, "<new>"));

describe(
  "release.sh, the snapshot before a risky migration",
  { timeout: 30_000 },
  () => {
    it("asks the host what runs, and checks the migrations new since then, before migrating", () => {
      const run = release();

      expect(run.steps).toEqual([
        "current",
        `migrate ${SHA}`,
        `deploy ${SHA}`,
        `verified ${SHA}`,
      ]);
      expect(run.risk).toEqual([PREVIOUS]);
      expect(run.status, run.log).toBe(0);
    });

    it("takes no snapshot when no new migration is risky", () => {
      const run = release({ RISKY: "" });

      expect(snapshotSteps(run.steps)).toEqual([]);
      expect(run.status, run.log).toBe(0);
    });

    it("snapshots the database, and waits for it, before a risky migration", () => {
      const run = release({
        RISKY: "20270101000000_rename: renames a table, column or value",
      });

      expect(
        run.steps
          .slice(0, 4)
          .map((step) =>
            step.replace(/goliveboard-demo-pre-a{12}-\d{14}/, "<new>"),
          ),
      ).toEqual([
        "current",
        "snapshot create <new>",
        "snapshot wait <new>",
        "snapshot list goliveboard-demo",
      ]);
      expect(run.steps.slice(-3)).toEqual([
        `migrate ${SHA}`,
        `deploy ${SHA}`,
        `verified ${SHA}`,
      ]);
      expect(run.created).toContain(
        "--db-instance-identifier goliveboard-demo ",
      );
      expect(
        run.created
          .split(" ")
          .find((word) => word.startsWith("goliveboard-demo-pre-")),
      ).toMatch(SNAPSHOT);
      expect(run.created).toContain(`Key=Release,Value=${SHA}`);
      expect(run.log).toContain(
        "20270101000000_rename: renames a table, column or value",
      );
      expect(run.status, run.log).toBe(0);
    });

    it("snapshots to be safe when it cannot tell which migrations are new", () => {
      const run = release({ RISK_EXIT: "2" });

      expect(snapshotSteps(run.steps)).toEqual([
        "snapshot create <new>",
        "snapshot wait <new>",
        "snapshot list goliveboard-demo",
      ]);
      expect(run.log).toContain("cannot tell which migrations are new");
      expect(run.status, run.log).toBe(0);
    });

    it("gives the check no SHA when the host cannot say what runs, and snapshots when it cannot tell", () => {
      const run = release({ FAIL: "current", RISK_EXIT: "2" });

      expect(run.risk).toEqual([]);
      expect(snapshotSteps(run.steps)[0]).toBe("snapshot create <new>");
      expect(run.calls).toEqual([`migrate ${SHA}`, `deploy ${SHA}`]);
    });

    it("snapshots when asked to, as a rehearsal, with nothing risky", () => {
      const run = release({ SNAPSHOT_FORCE: "1" });

      expect(snapshotSteps(run.steps)[0]).toBe("snapshot create <new>");
      expect(run.log).toContain("(asked for)");
      expect(run.status, run.log).toBe(0);
    });

    it("migrates nothing when the snapshot cannot be taken", () => {
      const run = release({
        RISKY: "x: drops a column",
        FAIL: "snapshot-create",
      });

      expect(run.calls).toEqual([]);
      expect(run.status).toBe(1);
      expect(run.log).toContain("the snapshot failed; nothing migrated");
    });

    it("migrates nothing when the snapshot never becomes available", () => {
      const run = release({
        RISKY: "x: drops a column",
        FAIL: "snapshot-wait",
      });

      expect(run.calls).toEqual([]);
      expect(run.status).toBe(1);
    });

    it("keeps the newest three pre-migration snapshots and deletes the older ones", () => {
      const run = release({
        RISKY: "x: drops a column",
        SNAPSHOTS: [
          "goliveboard-demo-pre-111111111111-20261201100000",
          "goliveboard-demo-pre-444444444444-20261210100000\tgoliveboard-demo-pre-222222222222-20261205100000",
          "goliveboard-demo-pre-333333333333-20261208100000",
          "goliveboard-demo-pre-000000000000-20261120100000",
        ].join("\t"),
      });

      expect(
        snapshotSteps(run.steps).filter((step) =>
          step.startsWith("snapshot delete"),
        ),
      ).toEqual([
        "snapshot delete goliveboard-demo-pre-111111111111-20261201100000",
        "snapshot delete goliveboard-demo-pre-000000000000-20261120100000",
      ]);
      expect(run.status, run.log).toBe(0);
    });

    it("still migrates when the old snapshots cannot be listed or deleted", () => {
      const listed = release({
        RISKY: "x: drops a column",
        FAIL: "snapshot-list",
      });
      const deleted = release({
        RISKY: "x: drops a column",
        FAIL: "snapshot-delete",
        SNAPSHOTS:
          "a-pre-1-20261101000000 a-pre-2-20261102000000 a-pre-3-20261103000000 a-pre-4-20261104000000",
      });

      expect(listed.calls).toEqual([`migrate ${SHA}`, `deploy ${SHA}`]);
      expect(listed.log).toContain(
        "could not list the snapshots; keeping them all",
      );
      expect(deleted.calls).toEqual([`migrate ${SHA}`, `deploy ${SHA}`]);
      expect(deleted.log).toContain(
        "could not delete the older snapshot a-pre-1-20261101000000",
      );
    });

    it("needs the database instance to snapshot", () => {
      const run = release({ DB_INSTANCE_ID: "" });

      expect(run.steps).toEqual([]);
      expect(run.status).not.toBe(0);
    });
  },
);

/** Smoke tests that fail on this release, and on the previous one the first N times. */
const failsFirst = (times) =>
  `n=$(cat "$FAKE_STATE/smoke" 2>/dev/null || echo 0); echo $((n + 1)) > "$FAKE_STATE/smoke"; ` +
  `[[ $(cat "$FAKE_STATE/running") != ${SHA} ]] && ((n > ${times}))`;

/** A smoke command that notes the report folder it was given, then runs `then`. */
const reported = (then) =>
  `echo "$PLAYWRIGHT_HTML_OUTPUT_DIR" >> "$FAKE_STATE/reports"; ${then}`;

describe(
  "release.sh, keeping each smoke run's report",
  { timeout: 30_000 },
  () => {
    it("gives a passing release's smoke tests a report folder of their own", () => {
      const run = release({ SMOKE_COMMAND: reported("exit 0") });

      expect(run.reports).toEqual(["smoke-reports/release"]);
      expect(run.status, run.log).toBe(0);
    });

    it("keeps the failed release's report apart from the rollback's", () => {
      const run = release({ SMOKE_COMMAND: reported(FAILS_ON_THIS_RELEASE) });

      expect(run.reports).toEqual([
        "smoke-reports/release",
        "smoke-reports/rollback-1",
      ]);
      expect(run.status).toBe(1);
    });

    it("gives each rollback attempt a report folder of its own", () => {
      const run = release({ SMOKE_COMMAND: reported("exit 1") });

      expect(run.reports).toEqual([
        "smoke-reports/release",
        "smoke-reports/rollback-1",
        "smoke-reports/rollback-2",
      ]);
    });

    it("puts the reports where it is told", () => {
      const run = release({
        SMOKE_REPORTS: "out/smoke",
        SMOKE_COMMAND: reported(FAILS_ON_THIS_RELEASE),
      });

      expect(run.reports).toEqual([
        "out/smoke/release",
        "out/smoke/rollback-1",
      ]);
    });

    it("runs no smoke tests, and so leaves no report, when the migration fails", () => {
      const run = release({
        FAIL: "migrate",
        SMOKE_COMMAND: reported("exit 0"),
      });

      expect(run.reports).toEqual([]);
      expect(run.status).toBe(1);
    });
  },
);

describe("release.sh, verifying the rollback", { timeout: 30_000 }, () => {
  it("runs the smoke tests against the previous release, and succeeds the rollback only when they pass", () => {
    const run = release({ SMOKE_COMMAND: FAILS_ON_THIS_RELEASE });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.log).toContain(`rolling back to ${PREVIOUS} (attempt 1 of 2)`);
    expect(run.log).not.toContain("ROLLBACK FAILED");
    expect(run.status).toBe(1);
  });

  it("drops the drill's forced failure for the rollback's smoke tests", () => {
    const run = release({
      SMOKE_FORCE_FAILURE: "1",
      SMOKE_COMMAND: '[[ -z "${SMOKE_FORCE_FAILURE:-}" ]]',
    });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.log).toContain(
      `rolled back to ${PREVIOUS}: ready, and its smoke tests pass`,
    );
    expect(run.status).toBe(1);
  });

  it("tries once more when the previous release fails its smoke tests the first time", () => {
    const run = release({ SMOKE_COMMAND: failsFirst(1) });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.log).toContain("(attempt 2 of 2)");
    expect(run.log).toContain(
      `rolled back to ${PREVIOUS}: ready, and its smoke tests pass`,
    );
    expect(run.status).toBe(1);
  });

  it("says loudly that the rollback failed when the previous release never passes its smoke tests", () => {
    const run = release({ SMOKE_COMMAND: "exit 1" });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.log).toContain(
      `ROLLBACK FAILED: ${PREVIOUS} is not ready and passing its smoke tests after 2 attempts`,
    );
    expect(run.log).toContain("::error title=Rollback failed::");
    expect(run.status).toBe(1);
  });

  it("tries twice, and fails loudly, when the previous release never becomes healthy on the host", () => {
    const run = release({ FAIL: `deploy:${SHA} deploy:${PREVIOUS}` });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.log).toContain("ROLLBACK FAILED");
    expect(run.status).toBe(1);
  });

  it("tries twice when the previous release never becomes ready", () => {
    const run = release({ NOT_READY: `${SHA} ${PREVIOUS}` });

    expect(
      run.calls.filter((call) => call === `deploy ${PREVIOUS}`),
    ).toHaveLength(2);
    expect(run.log).toContain("ROLLBACK FAILED");
    expect(run.status).toBe(1);
  });
});

const GOOD = "c".repeat(40);

describe("release.sh, the last known good release", { timeout: 30_000 }, () => {
  it("records the release as the last known good one once its smoke tests pass", () => {
    const run = release();

    expect(run.steps.slice(-2)).toEqual([`deploy ${SHA}`, `verified ${SHA}`]);
    expect(run.log).toContain(`${SHA} is the last known good release`);
    expect(run.status, run.log).toBe(0);
  });

  it("records nothing for a release whose smoke tests fail", () => {
    const run = release({ SMOKE_COMMAND: FAILS_ON_THIS_RELEASE });

    expect(run.steps).not.toContain(`verified ${SHA}`);
  });

  it("rolls back to the last known good release, not to the one that ran before", () => {
    const run = release({
      LAST_GOOD: GOOD,
      SMOKE_COMMAND: FAILS_ON_THIS_RELEASE,
    });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${GOOD}`,
    ]);
    expect(run.steps.at(-1)).toBe(`verified ${GOOD}`);
    expect(run.log).toContain(`last known good: ${GOOD}`);
    expect(run.status).toBe(1);
  });

  it("rolls back to the release that ran before until the host knows a good one, and records it", () => {
    const run = release({ SMOKE_COMMAND: FAILS_ON_THIS_RELEASE });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
    expect(run.steps.at(-1)).toBe(`verified ${PREVIOUS}`);
    expect(run.log).toContain("last known good: none recorded");
  });

  it("rolls back to the release that ran before when this release is the one recorded", () => {
    const run = release({
      LAST_GOOD: SHA,
      SMOKE_COMMAND: FAILS_ON_THIS_RELEASE,
    });

    expect(run.calls).toEqual([
      `migrate ${SHA}`,
      `deploy ${SHA}`,
      `deploy ${PREVIOUS}`,
    ]);
  });

  it("records nothing when the rollback fails", () => {
    const run = release({ LAST_GOOD: GOOD, SMOKE_COMMAND: "exit 1" });

    expect(run.steps.filter((step) => step.startsWith("verified "))).toEqual(
      [],
    );
    expect(run.log).toContain(`ROLLBACK FAILED: ${GOOD}`);
  });

  it("still releases when the host cannot record it, saying so", () => {
    const run = release({ FAIL: "verified" });

    expect(run.status, run.log).toBe(0);
    expect(run.log).toContain(
      `could not record ${SHA} as the last known good release`,
    );
    expect(run.log).toContain(`released ${SHA}`);
  });
});
