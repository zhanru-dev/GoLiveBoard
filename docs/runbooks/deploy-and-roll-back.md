# Deploy and roll back

**When:**

- every release;
- a smoke test that fails after a deploy;
- the alerts "API 5xx rate above 2%", "API readiness check failing", "Worker not reporting", "Work waiting more than 5 minutes", "Chat connections failing in browsers" or "Public page slow for real visitors";
- in AWS, the email "ALARM: goliveboard-demo-site-down" (the uptime check failed for 3 minutes in a row: docs/06, section 7).

## Symptoms

- **Alert email:** "API readiness check failing" (no successful check for 2 minutes) or "API 5xx rate above 2%" (for 5 minutes).
- **Alert email about the worker:** "Worker not reporting" (no metrics from it for over 5 minutes: down, crash-looping, or cut off from the database) or "Work waiting more than 5 minutes" (it runs, but a job or an outbox message has waited that long: stuck or overloaded).
- **Dashboard:** "Readiness check" drops to 0, or "Share of 5xx responses" rises.
- **Users:** pages answer 502, or a new release behaves wrongly.
- **The deploy workflow fails at "Snapshot if risky, migrate, deploy, smoke-test"** with `migration failed; the running release stays`: the release that runs is unchanged and fine. Its log says why; `no space left on device` means the host's disk is full of old images (see Actions).
- **It fails with `ROLLBACK FAILED` (an error annotation on the run):** the release failed, and the previous release did not come back ready and passing its smoke tests in two attempts. The site may be down: check it, and the uptime alarm's email. Deploy a known good commit by hand (Actions → Deploy → Run workflow, with **sha**), or follow Checks below.
- **It fails with `the snapshot failed; nothing migrated, the running release stays`:** a migration in the release is risky (the log lists it) and the database snapshot taken before it did not complete. Nothing changed. Check the snapshot in the RDS console (an `AccessDenied` in the log means the deploy role lacks the `SnapshotBeforeMigration` permissions: apply `infra/terraform/environments/demo`), then run the deploy again.

- **Alert email from browsers:** "Chat connections failing in browsers" (they could not connect to the real-time endpoint, or lost it: a proxy, WebSockets blocked, an instance gone) or "Public page slow for real visitors" (the public event page's LCP above 2.5 s at p75). After a release, both point at it first. Neither sees a problem confined to one network (an office proxy that blocks WebSockets, say): everyone behind one address counts as one sender (the telemetry's limits, docs/06, section 7). When one organisation reports that chat does not work, check their network, not the alert.

## Checks

1. **Did a deploy just happen?**
   - Locally: `docker compose -f docker-compose.prod.yml ps`, which shows each service's image and status.
   - In AWS: the deploy workflow's last run.
   - A release less than an hour old is the first suspect.
2. **Is the API up?** `curl -k https://<site>/api/v1/health/ready`:
   - `200` means up;
   - `502` means the proxy cannot reach it;
   - `503` means it is up but a dependency is down (its body says which: `database` or `valkey`).
3. **What does it say?**
   - Locally: `docker compose -f docker-compose.prod.yml logs --tail 50 api`.
   - A crash loop shows the same start-up error again and again.
4. **A dependency?** If readiness says `database` or `valkey` is down, this is not the release. Restore the dependency (PostgreSQL or Valkey) first.
5. **The worker?** For the worker's alerts:
   - `docker compose -f docker-compose.prod.yml ps worker` and `logs --tail 50 worker`: stopped, restarting, or erroring.
   - Stopped with no error (a host restart, a manual stop): start it, `docker compose -f docker-compose.prod.yml up -d --wait worker`. What it missed is in the outbox and the queues, and runs when it is back.
   - Crash-looping after a deploy: roll back, as below.
   - Running but work waits: its logs show what it is stuck on. A job that never finishes holds its queue; restarting the worker hands the job to the next try.

## Actions

**The release is bad: roll back to the previous images.** Do not try to fix forward under an alert.

Locally, images are named by `STACK_API_IMAGE` and `STACK_WEB_IMAGE`:

```bash
# Before every deploy, keep what runs now:
docker tag goliveboard-api:local goliveboard-api:previous
docker tag goliveboard-web:local goliveboard-web:previous

# Roll back:
STACK_API_IMAGE=goliveboard-api:previous STACK_WEB_IMAGE=goliveboard-web:previous \
  docker compose -f docker-compose.prod.yml up -d --wait api worker web
```

**Migrations:**

- They follow expand-and-contract (docs/06, section 4): each one works with both the old and the new code. Rolling back the code does not need rolling back the schema.
- If a migration itself is the problem, restore the database instead ([restore-database.md](restore-database.md)).

**In AWS** (milestone 10):

- The deploy workflow (`.github/workflows/deploy.yml`) runs the smoke tests after each deploy. When they fail, or the release never becomes healthy or ready, it deploys the previous release again by itself and the run goes red (docs/06, section 4).
- **By hand:** in GitHub, **Actions → Deploy → Run workflow**, with **sha** set to the commit to go back to. Its images are already in ECR (immutable tags, the last 20 kept), so nothing is rebuilt. A commit no longer in ECR comes from its green CI run's `release-images-<sha>` artifact (kept 14 days); if that has expired too, re-run that CI run's jobs first. The deploy never builds images itself; the host runs `ACTION=deploy SHA=<sha>` through SSM.
- **After several merges in a row:** the deploy after CI releases only the head of main. A run whose commit main has already moved past deploys nothing, and says so in its log, so an older release never replaces a newer one. The newer commit's own run deploys it once its CI is green. If that CI fails, deploy the older commit by hand, as above.
- **Without GitHub:** run the same command on the host directly:

  ```bash
  aws ssm send-command --instance-ids <host_instance_id> --document-name goliveboard-demo-deploy \
    --parameters Action=deploy,Sha=<full sha>
  ```

- **Which release is running:** use `Action=current`, or `readlink /opt/goliveboard/current` in an SSM session. It also prints `last_good=`: the last release that passed the smoke tests (`/opt/goliveboard/last-good`), which an automatic rollback goes back to. A rollback by hand to that SHA is the safe choice.

**The host's disk is full of images** (`no space left on device` in the deploy's log). The deploy script makes room before the migration pulls the new release's image, and again once the release is healthy: every image no container uses goes (`infra/deploy/host-deploy.sh.tftpl`, 8 December 2026). Before that, only images more than a week old went, and a day of deploys filled the 30 GB disk. If the host still has an older script, install the current one and deploy again:

```bash
cd infra/terraform/environments/demo
terraform plan    # should change only the SSM document goliveboard-demo-deploy
terraform apply
gh workflow run deploy.yml --ref main
```

## Verification

- `curl -k https://<site>/api/v1/health/ready` answers `200`.
- `docker compose ... ps` shows the previous images, `healthy`.
- The dashboard's readiness is back at 1 within a minute, and the alert resolves by itself.
- Run `npm run test:e2e:stack -- e2e/smoke.spec.ts`.

## Rehearsals

| Date       | Where       | What                                                                                          | Result                                                                                                                                                                                                                                          |
| ---------- | ----------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-11-18 | Local stack | Stopped Valkey: readiness 503                                                                 | "API readiness check failing" fired, and its email reached Mailpit after 231 s. Valkey restarted; the alert resolved                                                                                                                            |
| 2026-11-19 | Local stack | Deployed a release that fails on start (`goliveboard-api:release-b`)                          | `ps`: `Restarting`; readiness `502`; logs: the start-up error repeated. Rolled back to `release-a`: **healthy 20 s after the rollback started**, readiness `200`                                                                                |
| 2026-11-19 | Local stack | Stopped the worker, with nothing queued (the case the M9 review found unalerted)              | "Worker not reporting": pending 5 min 20 s after the stop, firing a minute later, **email after 425 s**. "Work waiting more than 5 minutes" stayed quiet, as designed. Worker started (`up -d --wait worker`): resolved about 40 s later        |
| 2026-11-27 | AWS (demo)  | Deployed an older commit (`dd82a39`) with `break_smoke_test`: the smoke tests fail on purpose | Smoke tests failed at 12:37:51; the pipeline deployed the previous release (`bbd3ff6`) by itself, **back at 12:38:17**, and the run failed as it should ([run 45999912831](https://github.com/zhanru-dev/GoLiveBoard/actions/runs/45999912831)) |
