# A backup stream (FR-ST-5)

**Status:** decided 7 December 2026 with the owner; built in three pull requests (#88, #92, #93), and run with two real encoders on 8 December ([record](../acceptance/2026-12-08-backup-stream.md)).

## Why

The live test of 7 December (`docs/acceptance/2026-12-07-real-live-stream.md`) cut the encoder three times. Each time attendees saw nothing for about two minutes: the incident opened within a minute, and the picture came back only with the encoder. Broadcasters guard against this with a second, independent stream of the same broadcast. GoLiveBoard cannot start one (it controls no provider, ADR-0009), but it can watch one and move attendees to it.

## What it costs

Nothing for GoLiveBoard: video never passes through it, and checking a second URL every 30 seconds is a few requests a minute. The customer pays their provider for the second stream while it runs. Testing uses a laptop encoder and a free tunnel.

## Decisions (the owner, 7 December)

| Question                                    | Decision                                                                                                                                                                                                        | Why                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Move attendees to the backup automatically? | **Yes**, at the main stream's first failed check, if the backup's latest check passed. First decided at the incident (two failed checks in a row); on 8 December, after the live run, at the first failed check | The point is that nobody has to be watching the operations room when it happens. A move only interrupts the picture briefly, and the backup is the same broadcast, so a needless move costs little; waiting for the incident cost attendees another 30 s of a frozen picture. The incident, which pages people, still waits for the second check |
| Move back to the main stream automatically? | **No**, by hand, once the main stream is reachable again                                                                                                                                                        | Each move interrupts the picture briefly; while the backup plays there is no hurry, and the team knows whether the main encoder is stable                                                                                                                                                                                                        |
| A backup that fails before going live       | **A warning, not a blocker**                                                                                                                                                                                    | The backup is an optional safety net; it must not stop an event going ready                                                                                                                                                                                                                                                                      |

## Design

1. **Settings and checks** (#88):
   - `events.backup_stream_url`, set with `PUT /events/:id/stream` (`backupUrl`), under the same rules as the main URL, and never the main URL itself.
   - Each check slot checks both streams. `stream_checks.role` says which, and each stream is judged against its own previous check (stopped or ended playlists, FR-ST-2).
   - Incidents and readiness follow the main stream only.
   - Launch Control has the second link, and its check history marks the backup's checks. The operations room shows a "Backup stream" tile beside "Stream", updated by `backup_stream.status`.
2. **Moving attendees** (#92):
   - `events.on_backup_since`: while set, the event is live and it has a backup, the watch page's stream URL is the backup's (`watchedStreamUrl`). The holding slate stays on top: on hold, the page has no stream at all.
   - The stream monitor sets it in the same transaction, under the event's lock, as it records a failed check of the main stream (30–60 s after a freeze, a check before the incident), if the event is live, attendees are not on the backup already, and the backup's latest check passed within the last 90 seconds (three check slots; an older one says nothing about now). It never moves them back.
   - Staff move them either way in one click from the operations room ("Move attendees to the backup" / "Back to the main stream"), with `PUT /events/:id/backup` (`{ onBackup }`, Managers and Owners, live events only, `BACKUP_STREAM_NOT_SET` without a backup). While attendees are on the backup, the room says so, how they got there and when, and whether the main stream is still down; its picture is the backup's.
   - Every move is audited (`event.backup_started` / `event.backup_ended`, by a person or by the system with `automatic: true`) and is a moment in the timeline.
   - Attendees' pages hear it in real time (`event.status` carries `onBackup`) and reload the watch information for the other stream's address; the player changes stream under its reconnection cover.
   - Leaving the live state, or taking the backup away, ends the move.
3. **After the end and the record** (#93, and the [live run](../acceptance/2026-12-08-backup-stream.md)):
   - The report lists when attendees watched the backup, beside the incidents, and whether they were moved there automatically or by the team; so does its CSV (a fifth table). Taking the backup away while attendees watch it is a move back like the team's: in the timeline and the report, and told to their pages.
   - Both streams are checked for 30 minutes after the end, as before; `GET /events/:id/stream/after-end` judges each on its own checks (`backup`), and the report says, for each, whether it still runs at its provider, with where to stop it, or that it has stopped. Completing the event says beforehand that both encoders keep sending until they are stopped, each with its link.
   - A live run with two encoders: the main one cut, attendees moved to the backup, and back by hand.

## Not done

- **No failover to a third stream.**
- **No switching on picture quality:** only on the checks, which see whether the stream plays, not how well.
- **The player does not watch both streams itself.** Its own reconnection is unchanged; the move comes from the server, so every attendee moves at once, and the operations room shows it.
