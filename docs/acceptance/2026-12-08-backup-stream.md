# A backup stream, with two real encoders, 8 December 2026

The live test of 7 December ([record](2026-12-07-real-live-stream.md)) showed that when the encoder stops, attendees see nothing until it comes back. The backup stream (FR-ST-5, [design](../design/backup-stream.md); #88, #92, #93) is the answer: a second stream of the same broadcast, checked beside the main one, to which GoLiveBoard moves attendees by itself when the main one goes down. This run checked it from end to end with two real encoders: the main one cut like a crash, attendees moved to the backup without a reload, the main one back, attendees moved back by hand, and both stopped after the event.

It was run three times:

- **on the local stack**, where a headless attendee could be admitted through the stack's mail catcher, to see the attendee's page change stream;
- **on the live site**, https://goliveboard.zhanru.dev, where the operations room's picture, which plays what attendees are given, stood in for an attendee;
- **on the live site again at 11:39**, after two changes the first runs led to: attendees are moved at the main stream's first failed check rather than at its incident (#96), and the report says when they watched the backup (#97).

All passed. They found one problem, not in the backup stream itself: the deploy of its second and third parts failed because the host's disk was full of old images (fixed in #94, below).

## How

- **The streams:** two ffmpeg encoders on a laptop, each a live HLS stream (720p, 30 fps, H.264 at 1.5 Mb/s, AAC; 2-second segments, six in the playlist), each with its own test pattern and tone, so a picture tells which one plays: the main one a clock on colour bars, the backup a moving pattern. One web server and a Cloudflare quick tunnel gave both a public HTTPS address, `/live.m3u8` and `/backup/live.m3u8`.
- **The organiser:** the test account of the earlier runs on the live site, and a new one on the local stack. A script set the event up through the API (public, both streams' addresses, a holding slate, no checklist, ready), went live, followed the operations room in a browser, cut and restarted the encoders, and clicked "Back to the main stream".
- **The attendee (local stack only):** a headless Chromium, registered and admitted through the confirmation email, on the watch page. Which stream it played was read from the playlist and segment requests it made, and whether its picture moved from the video's position.
- **The cut:** `kill -9` of the main encoder, so its playlist simply stops changing, as when an encoder crashes.
- **Times** are UK time, which in December is UTC.

## Timeline on the live site

| Time     | What happened                                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 01:01    | Event set up and ready. Both streams' first checks, from the AWS host to the laptop, passed                                                                                                                                                      |
| 01:05:40 | Live. The room's picture plays the main stream                                                                                                                                                                                                   |
| 01:06:12 | **Main encoder cut**                                                                                                                                                                                                                             |
| 01:07:13 | **Incident opened and attendees moved to the backup, in the same step**, 61 s after the cut. The room says "Attendees are watching the backup stream, moved automatically when the main stream went down at 01:07"; its picture plays the backup |
| 01:07:45 | Main encoder started again                                                                                                                                                                                                                       |
| 01:08:43 | **Incident resolved**, 58 s later. Attendees stay on the backup, as decided: moving back is the team's call. The room no longer says the main stream is down, and "Back to the main stream" becomes its main button                              |
| 01:09:21 | **"Back to the main stream" clicked.** The room's state changed within a second, and its picture played the main stream within 6 s                                                                                                               |
| 01:09:51 | Completed, early                                                                                                                                                                                                                                 |
| 01:10:22 | The report: "Your stream is still live at your streaming provider" and "Your backup stream is still live at your streaming provider", as they were                                                                                               |
| 01:10:23 | Main encoder stopped; 29 s later the report said "The stream has stopped", while the backup was still live                                                                                                                                       |
| 01:10:53 | Backup encoder stopped; 29 s later: "The backup stream has stopped"                                                                                                                                                                              |

The timeline in the operations room had every step, with how each move was made: `INCIDENT_OPENED` and `BACKUP_STARTED` (automatic) at 01:07:13, `INCIDENT_RESOLVED` at 01:08:43, `BACKUP_ENDED` (by hand) at 01:09:21. The audit trail has the automatic move as the system's, and the move back as the person's who clicked.

**On the local stack** (23:49–23:55 on 7 December) the same, with the attendee's page: the main encoder cut at 23:49:44; incident and move at 23:51:06 (82 s); the attendee's page asked for the backup's playlist within 5 s of the move, without a reload, and its picture kept moving; the main encoder back at 23:51:32, the incident resolved at 23:52:06 with the attendee still on the backup; "Back to the main stream" at 23:52:43, and the attendee's page played the main stream again within 6 s. The report then followed both streams as on the live site.

**Why a minute or so, in these two runs.** Attendees were moved when the main stream's incident opened: two failed checks in a row, 30 s apart, of a playlist that has not changed for 30 s (FR-ST-2). That is 60–90 s after a freeze, depending on where the checks fall: 61 s on the live site, 82 s locally. The second check only made attendees wait another 30 s on a frozen picture, so since #96 they are moved at the first failed check (the third run, below); the incident, which pages people, still waits for the second.

## The third run: moved at the first failed check

On the live site at 11:39, with #96 and #97 deployed, the same script:

| Time     | What happened                                                                                                                                         |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 11:39:09 | Live                                                                                                                                                  |
| 11:39:41 | **Main encoder cut**                                                                                                                                  |
| 11:40:13 | **Attendees moved to the backup**, 32 s after the cut, at the first failed check, with no incident open yet; the room's picture plays the backup      |
| 11:40:43 | Main encoder started again; the incident opened at the second failed check, 30 s after the move                                                       |
| 11:41:43 | Incident resolved; attendees stay on the backup                                                                                                       |
| 11:42:19 | "Back to the main stream" clicked; the room's picture on the main stream within 6 s                                                                   |
| 11:42:49 | Completed, early. The report: "Attendees watched the backup stream from 11:40 to 11:42 (moved automatically)" above "Stream down from 11:40 to 11:41" |
| 11:43:21 | Main encoder stopped, then the backup's: the report saw each stop 29 s after it did                                                                   |

Attendees were on the backup in half the time: 32 s against 61 s. The report now says what the outage meant for them:

![The report: attendees watched the backup stream, moved automatically, beside the incident](images/2026-12-08-6-report-backup-period.png)

## What it looked like

The attendee's page before the cut (the main stream's clock) and after the move (the backup's pattern), on the local stack:

![The watch page playing the main stream](images/2026-12-08-1-attendee-main.png)

![The watch page playing the backup stream, after the move, without a reload](images/2026-12-08-2-attendee-backup.png)

The operations room on the live site, as the move happened:

![The operations room: the main stream down, attendees moved automatically to the backup, whose picture it shows](images/2026-12-08-3-ops-moved.png)

Once the main stream was back, attendees still on the backup, and "Back to the main stream" offered:

![The operations room with both streams reachable and attendees still on the backup](images/2026-12-08-4-ops-main-back.png)

The report, once both encoders had been stopped:

![The report: the stream has stopped, and so has the backup stream](images/2026-12-08-5-report-both-stopped.png)

## What it found

**The deploy of the second and third parts failed** (#94). Pulling the new release's API image on the host stopped with `no space left on device`: the deploy script removed only images more than a week old, and a day of deploys had filled the 30 GB disk with newer ones. Nothing changed for users (the script migrates first, and stopped there; the running release stayed). The script now removes every image no container uses before it pulls a release, and once the release is healthy. Installed with `terraform apply` (the plan changed only the deploy document) and deployed again; the runbook says what to do if it happens again ([runbook](../runbooks/deploy-and-roll-back.md)).

## Not checked

- **A real attendee on the live site.** Nobody watched on a phone this time: the operations room's picture showed which stream attendees were given, and the attendee's page was checked on the local stack. A phone would add how the move looks and sounds there.
- **Two providers.** Both streams came from one laptop through one tunnel. A real backup runs on another encoder, often another provider; GoLiveBoard treats it as just another URL, so nothing here depends on that.
