# A real live stream on the live site, 7 December 2026

Every earlier test of the stream used a recording, a fake, or a stream on a laptop checked from that same laptop. This run put a real live stream through the deployed site, https://goliveboard.zhanru.dev, from end to end: an encoder on a laptop, checked from AWS, watched on a phone, cut in the middle, brought back, and stopped after the event. It was run three times, and found two bugs: one in the report (fixed in #81), and one in the attendee's player on the phone (fixed in #83 and #84).

## How

- **The stream:** ffmpeg on a laptop encoding a test pattern with a clock and a tone (720p, 30 fps, H.264 at 1.5 Mb/s, AAC), as live HLS: 2-second segments, the last six in the playlist. A small web server shared it, and a Cloudflare quick tunnel gave it a public HTTPS address, as a streaming provider would. The site only knows that address (ADR-0009: video stays with the customer's provider).
- **The organiser:** a test account of its own, made with a one-use invite code, its mail going to the SES mailbox simulator. It set the event up through the API (the same calls the pages make): public, the stream's address, a holding slate, no checklist (waived), ready, live. A script followed it in a browser, took the screenshots below, and cut the encoder.
- **The viewer:** the site's owner on their own phone (Android, Chrome): registered on the public page, confirmed through the email that SES delivered, then watched, chatted and asked a question.
- **Three runs:**
  - the first from 17:53;
  - the second from 18:37, with the watch page kept in front through the outage, to see what the phone shows;
  - the third from 20:18, after the first player fix (#83), with the sound on and without a reload.
- **Times** are UK time, which in December is UTC.

## Timeline of the first run

| Time     | What happened                                                                                                                                                               |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17:51    | Event set up and ready. The stream's first check, from the AWS host in London to the laptop, passed at once                                                                 |
| 17:53:19 | Live. From here a check every 30 s, all passing, 60–175 ms each                                                                                                             |
| 18:05    | The phone counts as a viewer. Two chat messages and a question from the phone reach the operations room                                                                     |
| 18:06:31 | **Encoder cut** (`kill -9`, so its playlist simply stops changing, as when an encoder crashes)                                                                              |
| 18:07:43 | **Incident opened**, 72 s after the cut: "Stream down since 18:07"; the stream tile says "its playlist has not changed for 30 s"; the room's player says it is reconnecting |
| 18:08:03 | Encoder started again                                                                                                                                                       |
| 18:08:43 | **Incident resolved**, 40 s later                                                                                                                                           |
| 18:12:26 | Completed, early (the event was scheduled until 19:06): Launch Control's "Complete event early", through the API                                                            |
| 18:12:57 | The report: "Your stream is still live at your streaming provider", as it was                                                                                               |
| 18:12:58 | Encoder stopped                                                                                                                                                             |
| 18:13:27 | The report, 29 s later, without a reload: "The stream has stopped at your streaming provider"                                                                               |

**The second run** (18:37–18:45) gave the same picture: the encoder cut at 18:39:42, an incident at 18:40:43 (61 s); started again at 18:41:14, resolved at 18:42:13 (60 s); completed early, and the report saw the stream stop 29 s after it did. The phone counted as a viewer throughout, outage included.

**The third run** (20:18–20:28), the same again: cut at 20:23:35, an incident at 20:24:43 (69 s); started again at 20:25:07, resolved at 20:25:43 (37 s); the report saw the stream stop 29 s after it did.

**Why about a minute.** A frozen playlist counts as down once it has not changed for 30 s, and an incident opens after two failed checks in a row and closes after two good ones (FR-ST-2), so that one bad check pages nobody. With checks 30 s apart, an incident opens 60–90 s after a freeze and closes 30–60 s after the stream is back, depending on where the checks fall: in the first run the checks at 18:07:13 and 18:07:43 saw the freeze, and those at 18:08:13 and 18:08:43 the stream back. These are the designed figures, now measured on the live site.

## What it looked like

The operations room, live, with the phone watching (chat blurred: it carries the viewer's name):

![The operations room while live: stream reachable, one viewer of three expected](images/2026-12-07-1-live.png)

The encoder cut: the incident, the stream tile, and the room's player reconnecting:

![The operations room with the stream down since 18:07](images/2026-12-07-2-stream-down.png)

The encoder back: reachable again, no open incident:

![The operations room after recovery](images/2026-12-07-3-recovered.png)

The report after completing early, while the encoder still ran, then 29 s after it stopped:

![The report: the stream is still live at the provider](images/2026-12-07-4-report-still-live.png)

![The report: the stream has stopped at the provider](images/2026-12-07-5-report-stopped.png)

## Results

| Area                        | Checked                                                                                                                       | Result                         |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Stream check (FR-ST-1, 2)   | A live HLS stream on the internet, reached from AWS through the SSRF guard, every 30 s                                        | Pass                           |
| Outage (FR-ST-2)            | Cut: an incident in 61–72 s, shown in the operations room without a reload; back: resolved in 37–60 s                         | Pass                           |
| Attendee (FR-AD-3, FR-RN)   | A real phone: registration, the confirmation email through SES, the watch page playing, chat and a question reaching the room | Pass                           |
| The phone through an outage | The player comes back by itself once the stream does                                                                          | **Failed, then fixed** (below) |
| Audience                    | The phone counted while it watched; registered 2, confirmed 2, attended 1                                                     | Pass                           |
| After the event (FR-ST-4)   | The report says the stream is still live at the provider, then that it has stopped, 29 s after it did                         | Pass                           |
| Report of an early end      | The audience chart and average                                                                                                | **Failed, then fixed** (below) |

## Bug 1: an early end counted as empty minutes

**Symptom.** The report of the event, completed at 18:12 when it was scheduled until 19:06, drew the audience until 19:06 and gave an **average of 0**: three minutes with one viewer, over 62 minutes. The chart's summary also said "peak 1 viewers".

**Cause.** The report's minutes ran over the scheduled window, widened only to minutes someone watched. After completion nobody can watch (a heartbeat needs the event live), so the rest of the schedule became zeros.

**Fix (#81).** The series ends at the minute the event completed when that is before its scheduled end; an overrun still keeps every minute watched. An integration test completes an event early and checks the series and the average; mutations of the rule fail it. The summary now says "1 viewer". Reports are stored once, at completion, so this run's report keeps its old figures.

## Bug 2: on the phone, the picture stuttered, went black, and was reloaded

**Symptom.** In the second run the owner kept the watch page in front. Soon after the cut the picture began to stutter, with "The broadcast has paused. Reconnecting…" in small type under it; then it went black, and after under half a minute of black they reloaded the page, which brought the stream back.

**Reproduced** on the local stack, with no reload, in Chromium. Chromium plays HLS itself, as Android Chrome does (`canPlayType` answers "maybe"), so it takes the player's own-HLS path, not hls.js. The outage was the same 92 seconds, sampled every 2 s:

- **The stutter:** each reconnection during the outage loaded the frozen playlist and replayed its last 6 seconds, then stalled again, about every 20 s.
- **The black:** 5 s after the encoder came back, a reconnection failed with `MEDIA_ERR_SRC_NOT_SUPPORTED` (its new playlist had only just started). The picture stayed black until the next attempt, 10 s later.
- **Coming back on its own:** the stream played again 15 s after the encoder did, and the message went 10 s after that. So the player does recover, but nothing told the attendee to wait, and what they saw looked broken. They reloaded just before it came back.

**Fix, part 1 (#83).** While the player reconnects, a cover lies over the picture: the event's holding slate, or black, with "The broadcast has paused. Reconnecting…" on it. The picture carries on underneath, so the replays and the black are hidden. The cover lifts once the stream has played for 10 s, because a replay of a few old seconds is not the stream back. Run again on the rebuilt stack, the cover was up for the whole outage and lifted 27 s after the encoder came back. The component tests cover it, with mutations.

![The player during the outage, after the fix: the holding slate and the message](images/2026-12-07-6-paused-cover.png)

**The third run, on the phone, with #83 live.** The cover went up, and once the encoder came back the player **reconnected by itself**. Two things were still wrong:

- The sound came and went under the cover. The owner had turned it on, and the cover hid the replayed seconds but not their sound.
- The owner waited about a minute during the outage, then reloaded. The outage lasted 92 s, so there was nothing to reconnect to yet, and nothing said that waiting was all it took. A reloaded page starts its video muted (the browser's autoplay rules), so the sound was off afterwards.

**Fix, part 2 (#84).** The picture is muted while it is covered, and the attendee's own setting comes back when the cover lifts. The cover now says "The broadcast has paused. Reconnecting by itself: no need to reload."

## Follow-ups

- Once #84 is live: an outage on the phone with the sound on, to hear the cover stay quiet.
- After a reload the sound is off, by the browser's rules: done in #87, a "Turn the sound on" button on a muted live picture.
- The cover lifts 10 s after the picture moves again. A sooner sign that the stream is really back was looked at and left: Chromium's own player gives a live HLS stream no seekable range. A buffer that grows is no proof either, because a player that loads a frozen playlist's segments one by one also grows its buffer while it replays them. The 10 s rule stays.
