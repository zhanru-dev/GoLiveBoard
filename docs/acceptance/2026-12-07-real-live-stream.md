# A real live stream on the live site, 7 December 2026

Every earlier test of the stream used a recording, a fake, or a stream on a laptop checked from that same laptop. This run put a real live stream through the deployed site, https://goliveboard.zhanru.dev, from end to end: an encoder on a laptop, checked from AWS, watched on a phone, cut in the middle, brought back, and stopped after the event. It found one bug, in the report, fixed in #81.

## How

- **The stream:** ffmpeg on a laptop encoding a test pattern with a clock and a tone (720p, 30 fps, H.264 at 1.5 Mb/s, AAC), as live HLS: 2-second segments, the last six in the playlist. A small web server shared it, and a Cloudflare quick tunnel gave it a public HTTPS address, as a streaming provider would. The site only knows that address (ADR-0009: video stays with the customer's provider).
- **The organiser:** a test account of its own, made with a one-use invite code, its mail going to the SES mailbox simulator. It set the event up through the API (the same calls the pages make): public, the stream's address, a holding slate, no checklist (waived), ready, live. A script followed it in a browser, took the screenshots below, and cut the encoder.
- **The viewer:** the site's owner on their own phone: registered on the public page, confirmed through the email that SES delivered, then watched, chatted and asked a question.
- **Times** are UK time, which in December is UTC.

## Timeline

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

**Why 72 s and 40 s.** A frozen playlist counts as down once it has not changed for 30 s, and an incident opens after two failed checks in a row and closes after two good ones (FR-ST-2), so that one bad check pages nobody. With checks 30 s apart, the first check to see the freeze was at 18:07:13 and the second at 18:07:43; after the restart, the checks at 18:08:13 and 18:08:43 passed. These are the designed figures, now measured on the live site.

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

| Area                      | Checked                                                                                                                       | Result                         |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| Stream check (FR-ST-1, 2) | A live HLS stream on the internet, reached from AWS through the SSRF guard, every 30 s                                        | Pass                           |
| Outage (FR-ST-2)          | Cut: an incident in 72 s, shown in the operations room without a reload; back: resolved in 40 s                               | Pass                           |
| Attendee (FR-AD-3, FR-RN) | A real phone: registration, the confirmation email through SES, the watch page playing, chat and a question reaching the room | Pass                           |
| Audience                  | The phone counted while it watched; registered 2, confirmed 2, attended 1                                                     | Pass                           |
| After the event (FR-ST-4) | The report says the stream is still live at the provider, then that it has stopped, 29 s after it did                         | Pass                           |
| Report of an early end    | The audience chart and average                                                                                                | **Failed, then fixed** (below) |

**Not observed:** what the phone showed during the outage. It stopped counting as a viewer during the 18:08 minute and did not count again before the end. A watch page counts only while it is open and in front, so the page was put away or closed then; whether its player had come back by itself is not known from this run. The player's own recovery (a frozen or ended playlist, then the stream back, without a reload) is covered by its component tests and was checked in Chromium on the local stack on 6 December.

## The bug: an early end counted as empty minutes

**Symptom.** The report of the event, completed at 18:12 when it was scheduled until 19:06, drew the audience until 19:06 and gave an **average of 0**: three minutes with one viewer, over 62 minutes. The chart's summary also said "peak 1 viewers".

**Cause.** The report's minutes ran over the scheduled window, widened only to minutes someone watched. After completion nobody can watch (a heartbeat needs the event live), so the rest of the schedule became zeros.

**Fix (#81).** The series ends at the minute the event completed when that is before its scheduled end; an overrun still keeps every minute watched. An integration test completes an event early and checks the series and the average; mutations of the rule fail it. The summary now says "1 viewer". Reports are stored once, at completion, so this run's report keeps its old figures.

## Follow-ups

- Watch the outage on a phone, with the page kept in front, and note what the player shows and how long it takes to come back.
