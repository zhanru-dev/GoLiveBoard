-- What each stream check found the media playlist to be, and where it
-- stood, so the next check can tell a live stream that stopped or ended
-- from one that plays. Nullable and unread by the previous release: safe
-- to roll back past (the type stays, unused).
CREATE TYPE "stream_playlist" AS ENUM ('LIVE', 'ENDED', 'RECORDING');

ALTER TABLE "stream_checks"
  ADD COLUMN "playlist" "stream_playlist",
  ADD COLUMN "position" TEXT;
