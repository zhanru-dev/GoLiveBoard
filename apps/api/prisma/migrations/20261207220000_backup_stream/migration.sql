-- FR-ST-5: a backup stream, checked like the main one. Expand only: the
-- running release keeps inserting MAIN checks, one per slot, as before.
CREATE TYPE "stream_role" AS ENUM ('MAIN', 'BACKUP');

ALTER TABLE "events" ADD COLUMN "backup_stream_url" TEXT;

ALTER TABLE "stream_checks" ADD COLUMN "role" "stream_role" NOT NULL DEFAULT 'MAIN';

-- One check per slot and stream: the new index first, so a slot is never
-- left without one.
CREATE UNIQUE INDEX "stream_checks_event_id_slot_role_key" ON "stream_checks"("event_id", "slot", "role");
DROP INDEX "stream_checks_event_id_slot_key";
