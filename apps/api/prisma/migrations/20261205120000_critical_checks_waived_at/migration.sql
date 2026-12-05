-- When the team confirmed an event needs no critical checks (readiness
-- rule version 2, docs/03 section 3). Nullable and unread by the previous
-- release: safe to roll back past.
ALTER TABLE "events" ADD COLUMN "critical_checks_waived_at" TIMESTAMPTZ(3);
