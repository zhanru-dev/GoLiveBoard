import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";
import { parse } from "yaml";

const WORKFLOW = readFileSync(
  new URL("../.github/workflows/deploy.yml", import.meta.url),
  "utf8",
);
const CI = parse(
  readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
);

/**
 * Build once, deploy many: the deploy pushes the arm64 images CI scanned
 * and tested, never a build of its own, which could pick up other OS
 * packages (docs/06, section 4).
 */
describe("the deploy workflow", () => {
  it("builds no image", () => {
    expect(WORKFLOW).not.toMatch(
      /docker (image )?build|docker buildx|docker compose[^\n]* build/,
    );
  });

  it("keeps the images CI tested, on main, on arm64, after the browser tests", () => {
    const steps = CI.jobs.images.steps;
    const names = steps.map((step) => step.name);
    const tests = names.indexOf(
      "Browser and smoke tests against the stack, over HTTPS",
    );
    const save = names.indexOf("Keep the tested arm64 images for the deploy");
    const upload = names.indexOf("Upload the tested arm64 images");

    expect(tests).toBeGreaterThan(-1);
    expect(save).toBeGreaterThan(tests);
    expect(upload).toBe(save + 1);
    for (const step of [steps[save], steps[upload]]) {
      expect(step.if).toBe(
        "github.event_name == 'push' && matrix.platform == 'linux/arm64'",
      );
    }
    expect(steps[save].run).toContain(
      "docker save goliveboard-api:local goliveboard-web:local",
    );
    expect(steps[upload].with.name).toBe("release-images-${{ github.sha }}");
    expect(steps[upload].with.path).toBe("release-images/images.tar.gz");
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

const PUSH = STEPS.find((step) => step.name === "Push the images CI tested");
const SHA = "e".repeat(40);

/**
 * The push step's own script, in bash, with fakes of `aws` (IN_ECR lists
 * the targets already there), `gh` (FOUND_RUN is the green CI run GitHub
 * answers; DOWNLOAD=fail when the run kept no images) and `docker`
 * (ARCH_<target> is a loaded image's platform). Every call is recorded.
 */
function push(env) {
  const dir = mkdtempSync(join(tmpdir(), "push-images-"));
  const fake = (name, body) => {
    writeFileSync(
      join(dir, name),
      `#!/usr/bin/env bash\necho "${name} $*" >> "$FAKE_STATE/calls"\n${body}\n`,
    );
    chmodSync(join(dir, name), 0o755);
  };
  fake(
    "aws",
    'target="${4#goliveboard-}"\n[[ " ${IN_ECR:-} " == *" $target "* ]]',
  );
  fake(
    "gh",
    [
      'if [[ "$1" == api ]]; then echo "${FOUND_RUN:-}"; exit 0; fi',
      '[[ "${DOWNLOAD:-}" != fail ]] || exit 1',
      'mkdir -p "${@: -1}" && echo images > "${@: -1}/images.tar.gz"',
    ].join("\n"),
  );
  fake(
    "docker",
    [
      'if [[ "$1" == load ]]; then [[ -s "$3" ]]; exit; fi',
      'if [[ "$1 $2" == "image inspect" ]]; then t="${5#goliveboard-}"; t="${t%:local}"; v="ARCH_$t"; echo "${!v:-arm64}"; fi',
    ].join("\n"),
  );
  writeFileSync(join(dir, "calls"), "");
  const result = spawnSync("bash", ["-e", "-c", PUSH.run], {
    encoding: "utf8",
    env: {
      PATH: `${dir}:${process.env.PATH ?? ""}`,
      FAKE_STATE: dir,
      RUNNER_TEMP: dir,
      REGISTRY: "registry.example",
      SHA,
      CI_RUN_ID: "",
      REPO: "zhanru-dev/GoLiveBoard",
      ...env,
    },
  });
  const calls = readFileSync(join(dir, "calls"), "utf8")
    .trim()
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => line.replaceAll(dir, "<temp>"));
  return { status: result.status, calls, log: result.stdout + result.stderr };
}

const pushed = (calls) =>
  calls
    .filter((call) => call.startsWith("docker push"))
    .map((call) => call.slice(12));

describe("pushing the images CI tested", () => {
  it("pushes CI's images of the commit after its CI run, tagged with the commit", () => {
    const run = push({ CI_RUN_ID: "123" });

    expect(run.status, run.log).toBe(0);
    expect(run.calls).toContain(
      `gh run download 123 --repo zhanru-dev/GoLiveBoard --name release-images-${SHA} --dir <temp>/release-images`,
    );
    expect(run.calls).toContain(
      "docker load --input <temp>/release-images/images.tar.gz",
    );
    expect(run.calls).toContain(
      `docker tag goliveboard-api:local registry.example/goliveboard-api:${SHA}`,
    );
    expect(run.calls).toContain(
      `docker tag goliveboard-web:local registry.example/goliveboard-web:${SHA}`,
    );
    expect(pushed(run.calls)).toEqual([
      `registry.example/goliveboard-api:${SHA}`,
      `registry.example/goliveboard-web:${SHA}`,
    ]);
    expect(run.calls.some((call) => call.startsWith("gh api"))).toBe(false);
  });

  it("loads before it tags, and tags before it pushes", () => {
    const { calls } = push({ CI_RUN_ID: "123" });
    const first = (prefix) =>
      calls.findIndex((call) => call.startsWith(prefix));

    expect(first("docker load")).toBeGreaterThan(first("gh run download"));
    expect(first("docker tag")).toBeGreaterThan(first("docker load"));
    expect(first("docker push")).toBeGreaterThan(first("docker tag"));
  });

  it("pushes nothing and downloads nothing when both images are already in ECR", () => {
    const run = push({ CI_RUN_ID: "123", IN_ECR: "api web" });

    expect(run.status, run.log).toBe(0);
    expect(run.calls.filter((call) => !call.startsWith("aws"))).toEqual([]);
    expect(run.log).toContain(
      `registry.example/goliveboard-web:${SHA} is already in ECR`,
    );
  });

  it("pushes only the image ECR does not have", () => {
    const run = push({ CI_RUN_ID: "123", IN_ECR: "api" });

    expect(run.status, run.log).toBe(0);
    expect(pushed(run.calls)).toEqual([
      `registry.example/goliveboard-web:${SHA}`,
    ]);
  });

  it("finds the commit's green CI run on main when run by hand", () => {
    const run = push({ FOUND_RUN: "456" });

    expect(run.status, run.log).toBe(0);
    expect(run.calls).toContain(
      `gh api repos/zhanru-dev/GoLiveBoard/actions/workflows/ci.yml/runs?head_sha=${SHA}&event=push&status=success --jq .workflow_runs[0].id // empty`,
    );
    expect(
      run.calls.some((call) => call.startsWith("gh run download 456 ")),
    ).toBe(true);
    expect(pushed(run.calls)).toHaveLength(2);
  });

  it("deploys nothing, saying why, when no green CI run tested the commit", () => {
    const run = push({});

    expect(run.status).not.toBe(0);
    expect(run.log).toContain(`No green CI run on main tested ${SHA}`);
    expect(run.calls.filter((call) => call.startsWith("docker"))).toEqual([]);
  });

  it("deploys nothing, saying why, when the CI run kept no images", () => {
    const run = push({ CI_RUN_ID: "123", DOWNLOAD: "fail" });

    expect(run.status).not.toBe(0);
    expect(run.log).toContain(`CI run 123 kept no images for ${SHA}`);
    expect(run.calls.filter((call) => call.startsWith("docker"))).toEqual([]);
  });

  it("pushes nothing when an image is not arm64", () => {
    const run = push({ CI_RUN_ID: "123", ARCH_web: "amd64" });

    expect(run.status).not.toBe(0);
    expect(run.log).toContain(
      "goliveboard-web from CI run 123 is amd64, not arm64",
    );
    expect(pushed(run.calls)).toEqual([]);
  });
});
