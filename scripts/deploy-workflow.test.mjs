import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/**
 * The deploy builds its own images (arm64, from the commit), so what runs
 * is not the image CI checked: it must pass the same package check before
 * it is pushed (docs/security-review.md, "Container images").
 */
const WORKFLOW = readFileSync(
  new URL("../.github/workflows/deploy.yml", import.meta.url),
  "utf8",
);

describe("the deploy workflow", () => {
  it("checks each image's OS packages after building it and before pushing it", () => {
    const build = WORKFLOW.indexOf("docker build ");
    const check = WORKFLOW.indexOf('scripts/check-image-packages.sh "$image"');
    const push = WORKFLOW.indexOf('docker push "$image"');

    expect(build).toBeGreaterThan(-1);
    expect(check).toBeGreaterThan(build);
    expect(push).toBeGreaterThan(check);
  });
});

const STEPS = parse(WORKFLOW).jobs.deploy.steps;
const CHOOSE = STEPS.find((step) => step.name === "Choose the commit");
const RUN = "a".repeat(40);
const NEWER = "b".repeat(40);
const HEAD = "c".repeat(40);
const ASKED = "d".repeat(40);

/**
 * The step's own script, in bash, with a fake `gh` that answers the head
 * of main (MAIN) and records that it was asked.
 */
function choose(env) {
  const dir = mkdtempSync(join(tmpdir(), "choose-commit-"));
  writeFileSync(
    join(dir, "gh"),
    '#!/usr/bin/env bash\necho "$*" >> "$FAKE_STATE/gh-calls"\n[[ -n "${MAIN:-}" ]] || exit 1\necho "$MAIN"\n',
  );
  chmodSync(join(dir, "gh"), 0o755);
  writeFileSync(join(dir, "output"), "");
  writeFileSync(join(dir, "gh-calls"), "");
  const result = spawnSync("bash", ["-e", "-c", CHOOSE.run], {
    encoding: "utf8",
    env: {
      PATH: `${dir}:${process.env.PATH ?? ""}`,
      FAKE_STATE: dir,
      GITHUB_OUTPUT: join(dir, "output"),
      INPUT_SHA: "",
      RUN_SHA: "",
      HEAD_SHA: HEAD,
      REPO: "zhanru-dev/GoLiveBoard",
      ...env,
    },
  });
  const output = Object.fromEntries(
    readFileSync(join(dir, "output"), "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => line.split("=")),
  );
  const asked = readFileSync(join(dir, "gh-calls"), "utf8").trim();
  return {
    status: result.status,
    output,
    asked,
    log: result.stdout + result.stderr,
  };
}

describe("choosing the commit to deploy", () => {
  it("deploys the commit CI checked while it is still the head of main", () => {
    const run = choose({ RUN_SHA: RUN, MAIN: RUN });

    expect(run.status, run.log).toBe(0);
    expect(run.output).toEqual({ sha: RUN, deploy: "true" });
    expect(run.asked).toBe(
      "api repos/zhanru-dev/GoLiveBoard/commits/main --jq .sha",
    );
  });

  it("deploys nothing after CI of a commit main has moved past, saying why", () => {
    const run = choose({ RUN_SHA: RUN, MAIN: NEWER });

    expect(run.status, run.log).toBe(0);
    expect(run.output).toEqual({ sha: RUN, deploy: "false" });
    expect(run.log).toContain(`main has moved past ${RUN} to ${NEWER}`);
  });

  it("fails rather than guess when the head of main cannot be read", () => {
    const run = choose({ RUN_SHA: RUN });

    expect(run.status).not.toBe(0);
    expect(run.output).toEqual({});
  });

  it("fails rather than guess when GitHub answers something that is not a commit", () => {
    const run = choose({ RUN_SHA: RUN, MAIN: "Not Found" });

    expect(run.status).not.toBe(0);
    expect(run.output).toEqual({});
  });

  it("deploys what was asked for by hand, older or not, without asking GitHub", () => {
    const run = choose({ INPUT_SHA: ASKED, MAIN: NEWER });

    expect(run.status, run.log).toBe(0);
    expect(run.output).toEqual({ sha: ASKED, deploy: "true" });
    expect(run.asked).toBe("");
  });

  it("deploys the head of main when run by hand with no commit", () => {
    const run = choose({ MAIN: NEWER });

    expect(run.output).toEqual({ sha: HEAD, deploy: "true" });
    expect(run.asked).toBe("");
  });

  it("refuses a commit that is not a full SHA", () => {
    const run = choose({ INPUT_SHA: "2bb81da" });

    expect(run.status).not.toBe(0);
    expect(run.output).toEqual({});
  });

  it("does nothing after the choice when there is nothing to deploy, except keep a failed run's report", () => {
    const after = STEPS.slice(STEPS.indexOf(CHOOSE) + 1);

    expect(after.length).toBeGreaterThan(5);
    for (const step of after) {
      expect(step.if, step.name ?? step.uses).toBe(
        step.name === "Keep the smoke tests' report"
          ? "failure()"
          : "steps.commit.outputs.deploy == 'true'",
      );
    }
  });
});
