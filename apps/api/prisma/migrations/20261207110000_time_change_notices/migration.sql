-- An email telling one attendee that their event's time changed (FR-EV-5):
-- written for every confirmed attendee in the transaction that changed the
-- time, when the person changing it asked for attendees to be told. The
-- reminders job sends it, and settles it, sent or no longer to be sent.
-- A new table, unread by the previous release: safe to roll back past.
CREATE TABLE "time_change_notices" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "attendee_id" UUID NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "settled_at" TIMESTAMPTZ(3),

    CONSTRAINT "time_change_notices_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "time_change_notices_attendee_id_idx" ON "time_change_notices"("attendee_id");

-- The job reads only the notices still to send, oldest first.
CREATE INDEX "time_change_notices_open_idx" ON "time_change_notices"("created_at", "id") WHERE ("settled_at" IS NULL);

ALTER TABLE "time_change_notices" ADD CONSTRAINT "time_change_notices_attendee_id_fkey" FOREIGN KEY ("attendee_id") REFERENCES "attendees"("id") ON DELETE CASCADE ON UPDATE CASCADE;
