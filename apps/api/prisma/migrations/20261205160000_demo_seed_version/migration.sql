-- The demo seed's version the demo workspace was last seeded from, so a
-- deploy with a newer seed resets the demo once (docs/06, section 10).
-- Nullable and unread by the previous release: safe to roll back past.
ALTER TABLE "workspaces" ADD COLUMN "demo_seed_version" INTEGER;
