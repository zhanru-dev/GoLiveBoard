-- When the demo workspace last finished starting again, by the database's
-- clock: a visitor's request to start it again is done once this is at or
-- after the request (docs/06, section 10). Nullable and unread by the
-- previous release: safe to roll back past.
ALTER TABLE "workspaces" ADD COLUMN "demo_reset_at" TIMESTAMPTZ(3);
