-- When staff last asked for a stream check, so Launch Control can say a
-- check is under way until one lands (docs/03, section 3.1). Nullable and
-- unread by the previous release: safe to roll back past.
ALTER TABLE "events" ADD COLUMN "stream_check_requested_at" TIMESTAMPTZ(3);
