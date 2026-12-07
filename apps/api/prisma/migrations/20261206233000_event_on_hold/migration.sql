-- When the team put the holding slate up in place of a live event's stream
-- (FR-RN-9): attendees see the slate until it is taken down. Nullable and
-- unread by the previous release: safe to roll back past.
ALTER TABLE "events" ADD COLUMN "on_hold_since" TIMESTAMPTZ(3);
