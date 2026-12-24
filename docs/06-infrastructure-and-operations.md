# 06 · Infrastructure and operations

## 1. Local development

### 1.1 Prerequisites

Node.js 26 (from `.nvmrc`), npm 11, Docker with Compose v2.

### 1.2 Services

`docker-compose.yml` runs the infrastructure; the applications run on the host with hot reload. A Caddy container gives the browser **one origin**, exactly as in production, so cookies, WebSockets and server-sent events behave the same locally.

| Service                          | Image                    | Port on your machine                | Purpose                                                                                                                                                                           |
| -------------------------------- | ------------------------ | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| proxy                            | `caddy:2`                | **3300** (open this in the browser) | Routes `/api/*` and `/realtime` to the API, everything else to the web app                                                                                                        |
| web (host)                       | —                        | 3301                                | `next dev`                                                                                                                                                                        |
| api (host)                       | —                        | 4301                                | NestJS API                                                                                                                                                                        |
| worker (host)                    | —                        | —                                   | NestJS worker: outbox relay and BullMQ consumers (`npm run dev:worker -w @goliveboard/api`, started by `npm run dev`)                                                             |
| postgres                         | `postgres:18-alpine`     | 5443                                | Database (`goliveboard`; tests use their own containers). PostgreSQL 18 images keep data under `/var/lib/postgresql/18/docker`, so the volume is mounted at `/var/lib/postgresql` |
| valkey                           | `valkey/valkey:9-alpine` | 6392                                | Queues, rate limits, pub/sub                                                                                                                                                      |
| s3                               | `chrislusf/seaweedfs`    | 8333                                | S3-compatible object storage (added in milestone 3, with the first upload)                                                                                                        |
| mailpit                          | `axllent/mailpit`        | 1036 (SMTP), 8036 (inbox UI)        | Captures every email sent locally (added in milestone 2, with the first email)                                                                                                    |
| lgtm _(profile `observability`)_ | `grafana/otel-lgtm`      | 3310 (Grafana), 4318 (OTLP/HTTP)    | Traces, metrics, dashboards and alerts, standing in for Grafana Cloud (`npm run observability:up`; set `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318`)                       |

Ports are chosen so GoLiveBoard can run beside the course projects on the same machine. Every port is bound to `127.0.0.1` and can be overridden in `.env`. Images are pinned to exact versions in the compose file; the table shows only the series. A service joins the compose file in the milestone that first uses it, so every service in it is exercised by code and tests.

On Linux, containers reach the applications on the host through `host.docker.internal` (mapped to the Docker bridge), which cannot reach ports bound to `127.0.0.1`; bind the applications to `0.0.0.0` there (`API_HOST=0.0.0.0`, and `--hostname 0.0.0.0` in the web app's `dev` script) and keep a firewall in front of the machine. Docker Desktop on macOS and Windows needs no change.

### 1.3 Everyday commands

| Command                    | What it does                                                                                              |
| -------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run services:up`      | Start the services and wait until all health checks pass                                                  |
| `npm run services:down`    | Stop the services; database data is kept in a named volume                                                |
| `npm run observability:up` | Start Grafana with Tempo, Prometheus and Loki (profile `observability`), with the dashboards and alerts   |
| `npm run db:migrate`       | Apply migrations to the development database                                                              |
| `npm run db:seed`          | Load the demo workspace and sample events                                                                 |
| `npm run dev`              | Start web, api and worker with hot reload                                                                 |
| `npm test`                 | Unit and component tests in every workspace                                                               |
| `npm run test:int`         | API integration tests (starts its own containers)                                                         |
| `npm run test:e2e`         | Playwright against the production builds; run `npm run build` first, as it serves whatever was built last |
| `npm run check`            | Everything CI's quality job runs: format, lint, types, architecture rules                                 |
| `npm run stack:up`         | Build the production images and start the production-like stack (section 1.4)                             |
| `npm run test:e2e:stack`   | Playwright, including the smoke tests, against that stack over HTTPS                                      |
| `npm run stack:down`       | Stop the stack; its data and certificate authority are kept in named volumes                              |

### 1.4 Production-like stack

`docker-compose.prod.yml` runs the **production images** with every dependency in a container, behind Caddy over **HTTPS**. Secure cookies, HSTS and mixed-content rules therefore behave exactly as they will in AWS, and CI runs its browser tests against it (section 3). It is its own Compose project (`goliveboard-stack`), with its own network, volumes and ports, so it can run beside the development services.

| Address                                      | What                                                                     |
| -------------------------------------------- | ------------------------------------------------------------------------ |
| `https://goliveboard.localhost:3443`         | The application (`/api/*` to the API, everything else to the web app)    |
| `https://storage.goliveboard.localhost:3443` | Object storage, which browsers upload to with presigned URLs, as with S3 |
| `http://…:3380`                              | Redirects to HTTPS, keeping the path and query                           |
| `http://127.0.0.1:8037`                      | Mailpit's inbox                                                          |

Browsers resolve every `*.localhost` name to this machine. A host name of its own, rather than `localhost`, matters: cookies and HSTS belong to a host, not a port, so the stack's cookies and its one-year HSTS policy never touch development on `localhost:3300`.

**Images.** `infra/docker/Dockerfile` builds two targets for `linux/amd64` and `linux/arm64` (the AWS host is ARM), from a Node.js Alpine base pinned by digest:

- `api`: the compiled API and its production dependencies. The same image runs the API (default command), the worker (`node dist/worker.js`) and the migrations (`node ../../node_modules/prisma/build/index.js migrate deploy`), so what is migrated, served and worked on is always one build. The Prisma CLI is in it because `@prisma/client` declares it as an optional peer, which npm installs.
- `web`: the Next.js standalone server, with only the files the build traced as used.

Both run as the unprivileged `node` user, own none of their files, carry no package manager (npm is removed: nothing installs packages at run time) and start through `tini`, which passes `SIGTERM` on so Node.js shuts down gracefully. In the stack each application container also has a read-only file system (with `/tmp` and the Next.js cache in memory), no Linux capabilities and `no-new-privileges`.

Building for arm64 on an x86 machine works under QEMU, with one catch: QEMU's default CPU model makes Prisma's WebAssembly schema parser panic, so the Dockerfile passes a Graviton model (`QEMU_CPU=neoverse-n1`) to its build steps. CI builds each platform natively.

**Order of start-up.** A one-off `migrate` container applies pending migrations; the API and the worker start only after it exits successfully, so new code never runs against an old schema. If a migration fails, `stack:up` fails and the API and worker are not started.

**Trusting the certificate.** Caddy signs the stack's certificates with its own local authority (`tls internal`). Browsers warn until you trust that authority; the browser tests check the certificate against it themselves. To trust it on macOS:

```bash
docker compose --file docker-compose.prod.yml cp proxy:/data/caddy/pki/authorities/local/root.crt goliveboard-stack-root.crt
sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain goliveboard-stack-root.crt
```

On Linux, copy it to `/usr/local/share/ca-certificates/` and run `sudo update-ca-certificates` (Firefox and Chromium keep their own trust store and need it imported there). The authority lives in the `caddy-data` volume, so it survives `stack:down`; `docker compose --file docker-compose.prod.yml down --volumes` removes it with all the stack's data.

## 2. Environments

| Environment | Where                     | Data                                                     | Deployed by                        |
| ----------- | ------------------------- | -------------------------------------------------------- | ---------------------------------- |
| **Local**   | Developer machine         | Seeded, disposable                                       | `npm run dev`                      |
| **CI**      | GitHub Actions runners    | Created per job, destroyed after                         | Each pull request and push         |
| **Demo**    | AWS, London (`eu-west-2`) | Demo workspace reset nightly, plus real events run on it | Pipeline, on every merge to `main` |

There is deliberately one cloud environment. Pull requests are verified in CI against production builds; a staging environment would add cost without catching anything CI does not.

## 3. Continuous integration

```mermaid
flowchart LR
  pr["Pull request / push"] --> quality
  pr --> unit
  pr --> int
  pr --> security
  quality["quality<br/>format · lint · types<br/>architecture rules"] --> build
  unit["unit + component<br/>Vitest · coverage gate"] --> build
  int["integration<br/>Vitest + Testcontainers"] --> build
  build["build<br/>web · api images"] --> e2e["e2e<br/>Playwright · axe · chat recovery"]
  build --> lh["Lighthouse CI<br/>(web changes)"]
  security["security<br/>npm audit · gitleaks · Trivy"]
  ai["AI evaluation<br/>recorded responses"]
  pr --> ai
```

- Jobs run in parallel where they do not depend on each other; `npm ci` uses the npm cache keyed by the lock file.
- The same container images built in `build` are used by `e2e` and, after merge, deployed (build once, deploy many). What was tested is what ships: on `main`, the images job keeps its arm64 images as the `release-images-<sha>` artifact, and the deploy pushes those to ECR. Until 10 December 2026 the deploy built its own; the runtime upgrades its OS packages as it builds, so what ran could differ from what CI had scanned and tested.
- `main` requires every job to pass. A final **CI result** job depends on all the others and fails if any did not succeed, so branch protection requires that one check and never needs updating when jobs are added.
- Actions are pinned to full commit SHAs, and Dependabot proposes weekly updates for npm packages and actions.

**What runs today.** [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs quality, unit (with the 90% coverage gate on `domain/` folders), integration, security, and **images**. The images job runs once per platform on a native runner (`linux/amd64`, and `linux/arm64` because the AWS host is ARM): it builds the production images, scans them with Trivy, starts the production-like stack (section 1.4) and runs every Playwright test against it over HTTPS, the smoke tests included. Trivy fails the job on any fixable vulnerability of high or critical severity, and on any secret found in an image; a vulnerability without a fix cannot be acted on, so it is left to Dependabot and the next scan. Those browser tests include the axe checks of every page (WCAG 2.2 AA). On amd64 the job then measures the public event page against its budget (`npm run lighthouse`, [engineering standards, section 9](05-engineering-standards.md)) and keeps the reports as the `lighthouse` artifact. Each browser test starts from fresh rate-limit windows (`e2e/fixtures.ts`): all the suite's traffic reaches the API from one address. The other jobs in the diagram join with the milestones that introduce what they check: AI evaluation in M8, OpenAPI drift with the first generated document.

**Dependency audit.** CI fails on any known vulnerability of moderate severity or above in **production** dependencies. Development tools (linters, test runners, build tools) never reach users and run only on our own inputs, so their advisories are reviewed when Dependabot proposes an update rather than blocking every pull request.

An advisory with no fixed release yet, and reviewed as not reachable by users' input, may be allowed in `audit-allowlist.json`. Each entry gives the advisory, its package, the severity it was reviewed at, the reason, the review date and an expiry date at most 30 days after it. `scripts/audit.mjs` fails CI on any advisory not listed, on an entry that breaks these rules, on an entry past its expiry date or reported at a higher severity (review it again), and on an entry the audit no longer reports (remove it).

When a fixed release exists but a dependency's version range shuts it out, `overrides` in the root `package.json` pins the fixed release for that dependency alone, and is removed once the dependency's own range allows it. Today: `ws` under `engine.io-client` (GHSA-37g9-w4hg-h9qr), whose `~8.21.0` excludes the fixed 8.23; and `mysql2` under `prisma` (GHSA-f763-mv98-7rv9), which pins 3.24.4 exactly. GoLiveBoard's database is PostgreSQL, so nothing here connects through `mysql2`.

## 4. Continuous delivery

**What exists today** (milestone 10, before the account; nothing has run against AWS yet):

- [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) runs after CI passes on a push to `main`, or by hand. It builds nothing: it downloads the arm64 images CI scanned and tested for that commit (the `release-images-<sha>` artifact of its green CI run on `main`, kept 14 days), checks they are arm64, pushes them to ECR (immutable tags; a commit already there is not pushed again), and uploads the release's `docker-compose.yml` and `Caddyfile` (`infra/deploy/`) to the releases bucket.
- [`scripts/deploy/release.sh`](../scripts/deploy/release.sh) then runs the sequence below through the SSM document. First it asks the host which release runs, and lists the migrations this release adds that are risky (`scripts/deploy/risky-migrations-since.mjs`, with the rules of `npm run check:migrations`: dropping, renaming, changing a type, updating or deleting rows). If there is one, or if it cannot tell, it takes an RDS snapshot named `<instance>-pre-<sha>-<UTC time>` and waits until it is available; if the snapshot fails, nothing is migrated. It keeps the newest three such snapshots. Run the workflow by hand with **force_snapshot** to rehearse it. It deploys the previous release again when the release does not become healthy, when the public URL is not ready, or when the smoke tests fail, and fails the run. The release it goes back to is the **last known good** one: once a release passes the smoke tests, the host records it (`/opt/goliveboard/last-good`, beside `current`, which points at the release that runs, healthy but not necessarily verified). Until the host has recorded one, it is the release that ran before. So after a release and its rollback have both failed, the next failed release does not go back to the unverified one. The rollback counts only once that release is ready **and passes the smoke tests** (this checkout's, without the drill's forced failure: they check what every release must do); otherwise it tries once more after 20 seconds, then logs `ROLLBACK FAILED` with an error annotation on the run, and the uptime alarm (section 7) emails if the site is down. A failed migration deploys nothing.
- On the host, [`infra/deploy/host-deploy.sh.tftpl`](../infra/deploy/host-deploy.sh.tftpl) renders `.env` from Parameter Store (root only) and starts the release with `docker compose up --wait`. It points `current` at the release only once it is healthy.
- **Smoke tests:** [`e2e/deployed.spec.ts`](../e2e/deployed.spec.ts) checks readiness, HTTPS with the security headers, the redirect from HTTP, TRACE refused, and the demo sign-in.
- **Rehearsing a rollback:** run the workflow by hand with **break_smoke_test**; the smoke tests fail on purpose and the previous release comes back.
- **Tests, without AWS:** both scripts are tested against fakes of `aws`, `docker` and `curl` (`scripts/deploy-release.test.mjs`, `scripts/host-deploy.test.mjs`). Every step's order and every rollback path is checked by a mutation.
- **Once, by hand:** the GitHub environment `demo` (limited to `main`) holds the variables the workflow reads, from Terraform's outputs ([infra/terraform/README.md](../infra/terraform/README.md)).

```mermaid
sequenceDiagram
  autonumber
  participant GH as GitHub Actions
  participant AWS as AWS (OIDC role)
  participant ECR as ECR
  participant SSM as SSM Run Command
  participant EC2 as EC2 host
  participant RDS as RDS
  GH->>AWS: assume deploy role with OIDC token (no stored keys)
  GH->>ECR: push web, api images tagged with the commit SHA (arm64)
  GH->>SSM: run "migrate" on the host
  SSM->>EC2: start one-off api container: prisma migrate deploy
  EC2->>RDS: apply pending migrations
  GH->>SSM: run "deploy <sha>"
  SSM->>EC2: render .env from Parameter Store · compose pull · up -d
  GH->>EC2: wait for /api/v1/health/ready
  GH->>EC2: Playwright smoke test against the public URL
  alt smoke test fails
    GH->>SSM: run "deploy <previous sha>"
  end
```

- **Immutable images**: tagged with the commit SHA, never `latest`. Rollback means deploying the previous SHA.

**How far back a release can be deployed again.** Each piece a deploy needs is kept on its own schedule:

| What                          | Kept                                                                                                | So                                                                                                                                                                       |
| ----------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Images in ECR                 | The last 20 per repository; only deploys push (build once), so the last 20 deployed commits         | Any of them deploys again with nothing rebuilt                                                                                                                           |
| CI's tested images (artifact) | 14 days, for every green push to `main`                                                             | A commit not in ECR still deploys within 14 days; after that, re-run its CI run first (it rebuilds and retests). The deploy never builds                                 |
| Release files (S3)            | 180 days                                                                                            | No limit in practice: every deploy uploads its commit's `docker-compose.yml` and `Caddyfile` again                                                                       |
| On the host                   | The running release's images, `current`, `last-good`, and every release's two files (a few KB each) | Other images go after each deploy and come back from ECR; the files are too small to clean                                                                               |
| The database                  | Point-in-time recovery for 7 days; the newest three pre-migration snapshots                         | Code goes back freely only as far as the schema allows: expand-and-contract keeps the previous release working, not one older than a migration that dropped what it read |
| Which release ran when        | GitHub's deployment history of the `demo` environment, and each Deploy run's log                    | Nothing on the host to keep                                                                                                                                              |

So the safe targets for a rollback by hand are `last_good=` (`Action=current`) and the releases before it that are still in ECR.

- **Migrations before code**, using the expand-and-contract pattern: a migration must work with both the old and the new application version, so a rollback never needs a down-migration. CI enforces the risky part (`npm run check:migrations`, in `npm run check`): a new migration that drops a table or column, renames, changes a column's type, or updates, deletes or empties rows fails unless it carries a line `-- risk-reviewed: <why the running release and the data are safe>`. Migrations written before 10 December 2026 (up to `20261208220000_email_delivery`) are applied everywhere and are not judged.
- **Manual approval** is required for the GitHub `demo` environment only when infrastructure changes are applied.

## 5. AWS infrastructure (Terraform)

```text
infra/terraform/
├── bootstrap/          state bucket, GitHub OIDC provider (applied once)
├── modules/
│   ├── network/        VPC, public subnet for the host, private subnets for RDS
│   ├── database/       RDS PostgreSQL 18, parameter group, backups
│   ├── compute/        EC2 host, instance profile, security group, user data
│   ├── storage/        S3 bucket for assets and exports
│   ├── email/          SES domain identity, DKIM, configuration set
│   ├── registry/       ECR repositories and lifecycle policies
│   ├── github-oidc/    deploy and plan roles trusted by this repository only
│   ├── dns/            Route 53 records
│   ├── budgets/        AWS Budgets alerts
│   └── uptime/         uptime check every minute, alarm and email
└── environments/demo/  wiring and variables for the demo environment
```

| Resource       | Configuration                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Why                                                                                 |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| EC2 host       | ARM (Graviton), Amazon Linux 2023, Docker Compose; no SSH key — access through SSM Session Manager. Docker restarts a container that exits; a watchdog (`modules/compute/watchdog.sh`, every 30 s, `journalctl -t goliveboard-watchdog`) restarts one that hangs, the API only when its liveness fails too, at most three times an hour, never during a deploy Every container has memory, CPU and process limits (adding up to 1.6 of the host's 2 GiB) and rotated logs, so neither a runaway container nor its logs can take the host down. | Lowest cost that meets NFR-4; no open SSH port                                      |
| RDS PostgreSQL | Single-AZ, encrypted, 7-day point-in-time recovery, private subnets only                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Managed backups and patching; the database is never reachable from the internet     |
| Valkey         | Container on the host                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Holds only reconstructible data (queues, counters); ElastiCache is the upgrade path |
| S3             | Private, Block Public Access on, encryption, lifecycle rules for exports                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Holding slates are served through short-lived presigned URLs                        |
| SES            | Domain identity with DKIM and a configuration set for bounces; the set publishes each email's outcome (delivery, delay, bounce, complaint, rejection) to the SNS topic `<set>-events`, which posts it to the site's `/api/v1/email-events` (FR-AD-7). The site finds the topic by that name in its own account (STS), so no setting must reach it first: deploy the site, then apply, and Terraform waits while the site confirms the subscription                                                                                             | Deliverability and bounce handling                                                  |
| ECR            | Scan on push, keep the last 20 images                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Supply-chain visibility and cost control                                            |
| IAM            | Instance role: pull images, read parameters, use its own bucket, send email. Deploy role: push images, send SSM commands. Plan role: read-only.                                                                                                                                                                                                                                                                                                                                                                                                | Least privilege; GitHub OIDC trust limited to this repository and branch            |
| Budgets        | Alerts at 50%, 80% and 100% of the monthly budget, and on the forecast; daily emails about cost anomalies of $5 or more; past twice the budget (configurable), AWS Budgets stops the host and the database by itself ([runbook](runbooks/cost-emergency.md))                                                                                                                                                                                                                                                                                   | No surprises; a bill with a brake                                                   |

Terraform state lives in an encrypted, versioned S3 bucket with S3-native state locking.

**What exists today** (milestone 10, before the account): the whole of `infra/terraform` ([its README](../infra/terraform/README.md): the order of the first apply, and what stays manual). It is checked without an AWS account on every CI run by `scripts/infra-check.sh`: `fmt`, `validate`, `terraform test` with mocked providers (who may assume the GitHub roles, IMDSv2, a private encrypted database requiring TLS, buckets that cannot be public, immutable tags, secrets as SecureString, the deploy document's parameter checks; each checked by a mutation), tflint with the AWS ruleset, and checkov, whose skipped checks carry their reasons in the code. **Planned, with the account:** pull requests that touch `infra/` get a `terraform plan` comment from the plan role; `apply` runs only after merge and approval.

The documented upgrade path when traffic grows: move web, api and worker to **ECS Fargate** behind an **Application Load Balancer**, and Valkey to **ElastiCache**. The application needs no code changes for this ([ADR-0010](adr/0010-aws-deployment.md)).

## 6. Configuration and secrets

- Each process validates its configuration at startup (Zod) and exits with a list of problems if anything is wrong.
- **Locally**: `.env` (git-ignored), created from `.env.example`.
- **On AWS**: secrets are `SecureString` parameters in Systems Manager Parameter Store, encrypted with KMS. The deploy command renders them into an env file readable only by the service user. Nothing secret is baked into images.
- **Rotation**: JWT signing keys support a current and a previous key so rotation does not sign everyone out; webhook secrets rotate per endpoint; database credentials rotate through RDS.
- **AI triage** (`AI_PROVIDER`): `none` by default (suggestions unavailable, Q&A unaffected); `anthropic` with `ANTHROPIC_API_KEY` and `AI_TRIAGE_MODEL` (default `claude-opus-5-5`); `offline` groups identical questions without a model, for development and the production-like stack. The evaluation suite's recorded answers are made with `npm run eval:record -w @goliveboard/api`, which calls the real model and costs money (about $0.03 for the six cases): run it after a change to the prompt, the cases or the model, and before a release; CI fails while a recording no longer matches.
- **Webhook encryption key** (`WEBHOOK_ENCRYPTION_KEY`, 32 bytes in base64: `openssl rand -base64 32`) encrypts the endpoints' signing secrets. Without it the API refuses to create endpoints and the worker records each delivery as failed. To rotate it, set the new key and move the old one to `WEBHOOK_ENCRYPTION_KEY_PREVIOUS` on the API and the worker. Every 10 minutes the worker seals secrets still under the old key again with the new one; the secrets stay the same, so receivers notice nothing. Once no `webhook_endpoints.secret_key_id` names the old key, remove it.

## 7. Observability

| Signal  | Tool                                                               | What we look at                                                                                                         |
| ------- | ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Logs    | pino → OpenTelemetry Collector → Grafana Cloud                     | Errors by route, slow requests, job failures                                                                            |
| Traces  | OpenTelemetry SDK (web server, api, worker) → Grafana Cloud        | One request across services and jobs; slow database queries                                                             |
| Metrics | OpenTelemetry metrics                                              | Request rate, errors and duration per route; queue depth and job age; open real-time connections; stream-check failures |
| Errors  | Sentry (browser, web server, api, worker)                          | New and regressed errors per release                                                                                    |
| Uptime  | External check on `/api/v1/health/ready` and the public event page | Availability                                                                                                            |

**Uptime in AWS** (since 10 December 2026, `infra/terraform/modules/uptime`): a Lambda function requests `https://<site>/api/v1/health/ready` every minute and fails unless it answers `200` within 10 seconds (a redirect or a `503` fails). When three minutes in a row fail, or the check does not run at all, the CloudWatch alarm `goliveboard-demo-site-down` emails the alert address, and emails again when the site is back. Before it, nothing in AWS noticed an outage: Grafana Cloud and Sentry are not configured there yet. It runs in eu-west-2 because the organisation's policy allows no other region; that rules out Route 53 health checks, whose metrics exist in us-east-1 only, and means an outage of the whole region would silence the check too. It costs well under a dollar a month. To rehearse the email without touching the site: `aws cloudwatch set-alarm-state --alarm-name goliveboard-demo-site-down --state-value ALARM --state-reason rehearsal`; the next evaluation sets it back to OK, which emails too.

**What runs today.** Structured logs (pino, JSON) and Sentry error reporting in every process ([architecture, section 7.9](02-architecture.md#79-observability)), configured by `SENTRY_DSN`, `SENTRY_ENVIRONMENT` (default: `NODE_ENV`) and `SENTRY_RELEASE` (the commit SHA the images are tagged with). Traces (milestone 9): the API and the worker start the OpenTelemetry SDK before anything else (`node --import ./dist/telemetry.js`) and send spans over OTLP/HTTP to `OTEL_EXPORTER_OTLP_ENDPOINT`; tracing is off when it is unset. HTTP, Express routes, PostgreSQL and Valkey are traced automatically, outgoing calls and queries only inside a request or job. Spans leave without query strings or visitor addresses, Valkey commands without their arguments and queries without their values; every log line carries the `trace_id` and `span_id` it was written in. Logs are written to standard output (`docker compose logs`), and each line also leaves as an OpenTelemetry log record to the same endpoint (`@opentelemetry/instrumentation-pino`), as pino wrote it, after its redaction. It reaches Loki in `otel-lgtm` locally, and Grafana Cloud in AWS. A record's `trace_id` is structured metadata in Loki, so a trace leads to its log lines: `{service_name="goliveboard-api"} | trace_id="…"`. Grafana Cloud needs only `OTEL_EXPORTER_OTLP_ENDPOINT` and `OTEL_EXPORTER_OTLP_HEADERS` (its token), added by hand in Parameter Store. One trace follows a request across processes: the browser's API calls start it with a W3C `traceparent` header (no browser SDK, so the public page's script budget is untouched); the web server traces its own pages and its fetches to the API (its Sentry SDK leaves OpenTelemetry alone); an outbox message stores the trace it was written in, and the relay queues its job in that trace, which the worker continues (`bullmq-otel`). Business operations have spans of their own: `triage.run`, `webhook.send` and `stream.check`, carrying IDs and outcomes, never personal data. Metrics go to the same endpoint every 15 seconds (`OTEL_METRIC_EXPORT_INTERVAL`): `http.server.request.duration` per route and status from the HTTP instrumentation (rate, errors and duration), `goliveboard.queue.jobs` and `goliveboard.queue.oldest_job_age` per queue, `goliveboard.outbox.oldest_message_age`, `goliveboard.realtime.connections` per API instance, `goliveboard.stream.checks` by outcome and `goliveboard.webhook.attempts` per endpoint and outcome. From visitors' browsers (`web-vitals`, sent with `sendBeacon` to `POST /api/v1/browser-telemetry`, by route template only): `goliveboard.web.vital_duration` (LCP and INP, in ms), `goliveboard.web.layout_shift` (CLS) and `goliveboard.web.realtime_failures` (real-time connections never made, or lost, which the API cannot see). The endpoint is public, so a sender (an address, or an IPv6 /64) counts once per metric and route, and once per failure reason, in 30 minutes: one script can neither page nor hold a 75th percentile. The price: everyone behind one address (an office proxy, a carrier's NAT) counts as one sender, so a failure confined to one network does not page. The dashboard shows them at the 75th percentile, as NFR-3 states its targets: Lighthouse is the lab measurement, these are the field. The production-like stack points the DSN at `sentry.invalid`, a name that never resolves, so nothing leaves the machine; its smoke test intercepts what the browser sends there. Locally and in the production-like stack, traces and metrics go to `grafana/otel-lgtm` (Grafana with Tempo, Prometheus and Loki behind an OpenTelemetry Collector), standing in for Grafana Cloud until milestone 10. Its Grafana loads the **GoLiveBoard overview** dashboard and the seven alerts below from `infra/observability/grafana/` (provisioned, not edited by hand), and sends alert emails to Mailpit. Each alert names its runbook (section 9). The readiness alert reads an `httpcheck` the collector runs against `/api/v1/health/ready` every 15 seconds (`infra/observability/otelcol-readiness.yaml`), as the external uptime check will in AWS. The stack's browser tests check that the rules evaluate, that every dashboard query runs, and that a click in the browser yields one trace spanning the API and the worker.

**Service level objectives** for the demo environment:

| Objective                                     | Target                                                         |
| --------------------------------------------- | -------------------------------------------------------------- |
| Availability of the public event page and API | 99.5% per month                                                |
| Chat delivery latency                         | 95% under 1 second                                             |
| Stream outage visible in the operations room  | Within 60 seconds (90 when the stream stops but still answers) |

**Alerts** (email): the public event page's LCP above 2.5 s at the 75th percentile of real visits (30 minutes, at least 20 visits, for 10 minutes), more than 10 real-time connections failed or lost in browsers in 10 minutes, 5xx rate above 2% for 5 minutes, readiness check failing for 2 minutes, oldest queued job or outbox message older than 5 minutes, the worker sending no metrics for over 5 minutes (it alone reports the queues, so a worker that is down makes the previous alert see nothing; as the stack starts it is pending until the worker's first metrics, and fires only if they take more than about a minute and a half), webhook deliveries failing for one endpoint more than 10 times in an hour. The stack's browser tests check that each rule evaluates, and that each fires past its threshold and not before it (Grafana's rule evaluation, with the query replaced by a constant).

## 8. Backups and recovery

| Item           | Approach                                                                                                                             | Targets                                                                 |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Database       | RDS automated backups with point-in-time recovery (7 days); the deploy's own snapshot before each risky migration, newest three kept | Recovery point within 5 minutes; recovery time under 1 hour             |
| Object storage | S3 versioning on the asset bucket                                                                                                    | Undo accidental deletes for 30 days                                     |
| Valkey         | Not backed up                                                                                                                        | Queues are rebuilt from the outbox; counters and presence are ephemeral |
| Infrastructure | Terraform state, versioned                                                                                                           | Rebuild from code                                                       |

Restores are rehearsed once before the public demo, following the runbook.

## 9. Runbooks

Each runbook lives in `docs/runbooks/` ([index](runbooks/README.md)) and follows the same shape: **symptoms → checks → actions → verification**, with a section for the local stack and one for AWS. Each was rehearsed on the local stack in milestone 9, and the rehearsal is logged at its end.

| Runbook                                                                 | When                                    |
| ----------------------------------------------------------------------- | --------------------------------------- |
| [Deploy and roll back](runbooks/deploy-and-roll-back.md)                | Every release; failed smoke test        |
| [Restore the database to a point in time](runbooks/restore-database.md) | Data loss or corruption                 |
| [Rotate a secret](runbooks/rotate-a-secret.md)                          | Suspected leak; scheduled rotation      |
| [Webhook endpoint failing](runbooks/webhook-endpoint-failing.md)        | Delivery alert                          |
| [Stream check reports false outages](runbooks/stream-false-outages.md)  | Incidents opened while the stream plays |
| [Demo reset failed](runbooks/demo-reset-failed.md)                      | Demo workspace not reset by 06:00       |

## 10. Demo mode

The demo environment runs with `DEMO_MODE=true`:

- **One-click sign-in** to the demo workspace as a Manager, with a banner explaining that data resets nightly.
- **Emails are captured, not sent**: messages to demo attendees appear in an in-app **demo inbox**, so a visitor can complete registration and verification without a real mailbox.
- **Webhooks** are not part of the demo: they are managed by Owners, and visitors are the demo's Manager, so the Integrations screen is not offered to them (and the API refuses them). This keeps the demo from sending requests to addresses visitors choose.
- **AI triage** has a daily budget: 30 runs or $1, whichever comes first, per UK calendar day; when it is spent, the panel says so and Q&A carries on normally. Real workspaces have none unless `TRIAGE_DAILY_BUDGET_USD` is set.
- **Nightly reset** at 03:00 UK time restores the seed data; real workspaces are never touched.
- **Going live now**: a ready demo event's card reads **Ready to try going live**, with **Go live now** as its one button (confirmed, and saying that other visitors share the demo) and no time to come back, so a visitor can try the operations room and the watch page at once rather than in three days (the first-use report and its recheck, December 2026). Outside the demo, a ready event's card still gives the time to return.
- **A test stream**: visitors cannot enter a stream URL (stream checks fetch whatever address is entered), except the deployment's own public test stream (`DEMO_STREAM_URL`, compared exactly): Launch Control offers it as one button, so a demo event can become Ready and go live. Every other workspace is offered the same stream as "Try a test stream" while it has none of its own, labelled as a sample video wherever it is in use, and confirmed before going live with it (FR-ST-1).
- **Sign-up by invitation**: anyone can try the demo workspace, but creating a workspace of one's own needs an invite code (`SIGN_UP_CODE_REQUIRED`, on by default in AWS). The platform admin (`PLATFORM_ADMIN_EMAIL`) makes and withdraws codes in the app; the database keeps their digests only ([runbook](runbooks/issue-an-invite-code.md), FR-ADM-1). Codes still in the old `SIGN_UP_CODES` parameter are imported as the API starts.

**What runs today** (milestone 4):

- `POST /auth/demo` signs a visitor in as the demo workspace's Manager ("Demo Visitor"); the sign-in page shows **Try the demo** when the web server runs with `DEMO_MODE=true`, and every page in the demo workspace carries the banner. The first sign-in creates the workspace, so a new environment needs no manual step.
- The seed (`apps/api/src/demo/domain/demo-seed.ts`) is dated from the moment it is written: an event being prepared with blockers left to clear, a draft, one that ran last week and an archived one. None is READY or LIVE, because those promise a recent stream check. The one that ran last week (from 09:00 in New York, whenever the seed runs) has a whole run (`demo-activity.ts`): 180 registrations, of whom 150 confirmed and 128 watched (with a lunch dip), chat, questions (most answered), a closed poll, a three-minute stream outage and its status changes in the audit trail, so its report and operations room show what GoLiveBoard records. Its attendance minutes (about 28,000) are made by one `generate_series` statement, so the reset stays quick.
- The worker resets the workspace with a BullMQ job scheduler at `0 3 * * *` in `Europe/London`, so it follows British Summer Time. The reset deletes everything in the demo workspace (events with everything they own, invitations, audit entries, outbox messages, stored idempotent responses and the files of holding slates), restores its three people and their roles, and writes the seed again; visitors stay signed in. When a reset commits, the workspace is exactly the seed: it waits for edits and event creates in progress and then deletes their result (creates take the demo workspace's lock, which the reset holds throughout), and a create that arrives while it runs waits for it and commits after it, so that event stays until the next night. Upload links handed out before a reset work for a few more minutes, so the reset also records the deleted events' storage prefixes in `pending_file_purges`, in its own transaction: once every such link has expired, the worker's sweep (every 5 minutes, demo mode or not) deletes those files again and then the record; while storage is down the record stays, and every later sweep tries again. With demo mode off, the worker removes the schedule. `npm run db:seed` runs the same reset at once.
- **A new seed shows at once.** The seed has a version (`DEMO_SEED_VERSION` in `demo-seed.ts`), raised whenever it changes what a visitor sees, and the demo workspace records the version it was seeded from (`workspaces.demo_seed_version`). Each worker that starts in demo mode queues one `demo-seed-refresh` job per version (a fixed job ID, so several workers queue one), which resets the workspace if its seed is older, under the demo lock, so it happens once. The deploy's smoke tests then check that the demo's event from last week has a report with an audience (`e2e/deployed.spec.ts`), waiting up to a minute for that reset.
- **Visitors can start the demo again.** The demo guide's "Start the demo again" asks first (the demo is shared, so the reset is everyone's), then calls `POST /demo/reset`, for the demo workspace only (elsewhere `404`), at most 3 an hour from one address and 12 an hour in all. The request only records it, with an outbox message (`demo.reset_requested`); the worker runs the same reset as the nightly one, with the queue's retries, so a slow moment no longer fails the visitor's request (in the request, a reset under load once hit the 10-second query timeout). It skips a request if a reset finished after it, so visitors asking together start the demo again once, and nothing done after it is undone by a job waiting behind it; `workspaces.demo_reset_at` records when each reset finished, by the database's clock. Until `GET /demo/reset` shows a reset at or after the request, the guide says "Starting the demo again"; then it clears the guide's ticks in that browser and opens the events. After a minute it says the reset is taking longer than usual.
- **The guide follows the demo's event.** Its steps lead to the seeded event while it is being prepared, once it is ready and while it is live. Once it has ended, the steps that need it (the checklist, registering, sorting the questions) are not offered, and the guide says that starting the demo again brings them back, rather than leading to the events list (the first-use recheck, December 2026).
- Anyone can be the demo's Manager, so what a visitor can make it do is bounded: at most 40 events, 50 holding slates (each up to 5 MB) and 200 attendees beyond the seed's until the next reset (`403 DEMO_RESTRICTED` after that), 300 changes an hour from one address and 3,000 from everyone together (`429` after that, and `503` while Valkey cannot count them, rather than no limit; reading goes on), no stream URL of their own, only the demo test stream (stream checks fetch whatever address is entered, every 30 seconds, so the demo could be pointed at any public site), and at most 1,000 live demo sessions (a sign-in ends the oldest beyond that, and any that have expired).
- The demo people's addresses are under `demo.goliveboard.invalid`. The reserved `.invalid` top-level domain cannot receive email, so request schemas refuse it (nobody can register, invite or reset the password of a demo account), and the mailer never sends to it: the demo sends no real email and earns no bounce. Their passwords are hashes of random secrets nobody knows.
- **The demo inbox**: in the demo workspace no attendee mail is sent. Registering sets a random `__Host-goliveboard_demo_inbox` key in the browser, and each message is stored with the hash of the key of the browser that registered: `GET /public/demo-inbox` shows that browser its own mail only, so a visitor can register with any address, verify and join, and nobody receives mail they did not ask for. The demo holds at most 200 attendees until the next reset; a registration beyond that is answered like any other (`202`) and does nothing. Each attendee keeps their newest 10 demo inbox messages, one unused link and 5 sessions, so registering one address again and again, from any number of places, grows nothing.
- The past events (the conference that ran last week and the archived webinar) have reports from the moment they are seeded, with no audience: open one and choose **Report**.
- AI triage spend is kept in `triage_spend`, per workspace and UK day, apart from the runs, so the nightly reset gives nothing back. Each start counts its rate limit first (so a slow Valkey holds up one event, not the workspace), then locks the day's row, checks the limit against what was spent plus what running runs reserve plus its own worst cost, and reserves that; the reservation becomes the real cost when the run ends (`TRIAGE_BUDGET_SPENT` once spent).
