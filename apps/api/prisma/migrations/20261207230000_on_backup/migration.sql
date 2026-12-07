-- FR-ST-5: since when attendees watch the backup stream. Expand only.
ALTER TABLE "events" ADD COLUMN "on_backup_since" TIMESTAMPTZ(3);
