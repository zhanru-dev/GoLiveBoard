/**
 * FR-RN-8 at the scale of NFR-4: 500 attendees connected to one live event
 * answer one open poll at the same moment, on one API instance.
 *
 * By default the 500 votes arrive over 10 seconds (VOTE_SPREAD_MS), as an
 * audience answers once the question is read; VOTE_SPREAD_MS=0 sends them
 * all at the same instant, a stress test. Announcements are coalesced to
 * one per poll every 500 ms. What this measures:
 *   - every vote is taken (200), none refused, the final count exact;
 *   - how long a vote takes;
 *   - how long after the last vote every connected page has the final
 *     count, and how many announcements each page received for 500 votes.
 *
 * Run by load/run.mjs (npm run load:polls) inside the stack's network,
 * straight to the API, each virtual attendee with an address of its own.
 */
import http from "k6/http";
import execution from "k6/execution";
import { SharedArray } from "k6/data";
import { Counter, Trend } from "k6/metrics";
import { WebSocket } from "k6/websockets";

const API = __ENV.API_URL ?? "http://api:4301";
const ORIGIN = __ENV.APP_ORIGIN ?? "https://goliveboard.localhost:3443";
const COOKIE = "__Host-goliveboard_attendee";
const session = new SharedArray("session", () => [
  JSON.parse(open("/load/out/session.json")),
])[0];
const ATTENDEES = session.tokens.length;
const { poll } = session;
/** Connections open over this many seconds, then everyone votes. */
const RAMP_S = Number(__ENV.RAMP_S ?? "30");
/** Votes spread over this many ms; 0: all at the same instant. */
const VOTE_SPREAD_MS = Number(__ENV.VOTE_SPREAD_MS ?? "10000");
/** How long a page waits for the final count after the last vote. */
const WAIT_FOR_FINAL_MS = 20_000;

const voteTime = new Trend("poll_vote_ms", true);
const finalSeen = new Trend("poll_final_seen_ms", true);
const announcements = new Trend("poll_announcements_per_page");
const voteFailures = new Counter("poll_vote_failed");
const finalMissed = new Counter("poll_final_missed");
const finalWrong = new Counter("poll_final_count_wrong");
const joinFailures = new Counter("realtime_join_failed");

export const options = {
  scenarios: {
    attendees: {
      executor: "per-vu-iterations",
      vus: ATTENDEES,
      iterations: 1,
      maxDuration: `${String(RAMP_S + 60 + VOTE_SPREAD_MS / 1000)}s`,
      exec: "attendee",
    },
    count: {
      executor: "shared-iterations",
      vus: 1,
      iterations: 1,
      startTime: `${String(RAMP_S + 35 + VOTE_SPREAD_MS / 1000)}s`,
      exec: "count",
    },
  },
  thresholds: {
    realtime_join_failed: ["count==0"],
    poll_vote_failed: ["count==0"],
    poll_final_count_wrong: ["count==0"],
    poll_final_missed: ["count==0"],
    // Spread over 10 s (the default), guards from the laptop run: a vote
    // under a second, and every page has the final count within 1.5 s of the
    // last vote (one coalescing window and delivery). The instant burst
    // passes the counts but not these: votes queue for the API's CPU
    // (docs/load-tests/2026-11-30-polls-local.md).
    poll_vote_ms: ["p(95)<1000"],
    poll_final_seen_ms: ["p(95)<1500"],
  },
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
};

const addressOf = (n) =>
  `10.${String(Math.floor(n / 65536) % 256)}.${String(Math.floor(n / 256) % 256)}.${String(n % 256)}`;

/** One attendee: connect, join, vote when everyone does, watch the count. */
export function attendee() {
  const n = execution.scenario.iterationInTest;
  const token = session.tokens[n];
  // The same instant for every attendee: from the scenario's own start.
  const votesStart = execution.scenario.startTime + RAMP_S * 1000 + 5_000;
  const voteAt = votesStart + Math.floor((n / ATTENDEES) * VOTE_SPREAD_MS);
  const lastVoteAt = votesStart + VOTE_SPREAD_MS;
  const connectDelay = Math.floor((n / ATTENDEES) * RAMP_S * 1000);
  let seen = 0;
  let finalAt = -1;

  setTimeout(() => {
    const socket = new WebSocket(
      `${API.replace(/^http/, "ws")}/realtime/?EIO=4&transport=websocket`,
      null,
      {
        headers: {
          Origin: ORIGIN,
          Cookie: `${COOKIE}=${token}`,
          "X-Forwarded-For": addressOf(n),
        },
      },
    );
    let joinId = -1;
    let ackId = 0;
    const emit = (event, payload) => {
      const id = ackId++;
      socket.send(`42${String(id)}${JSON.stringify([event, payload])}`);
      return id;
    };

    socket.onmessage = ({ data }) => {
      const frame = String(data);
      if (frame === "2") {
        socket.send("3");
        return;
      }
      if (frame.startsWith("0")) {
        socket.send("40");
        return;
      }
      if (frame.startsWith("40")) {
        joinId = emit("channel.join", {
          slug: session.slug,
          channel: "QUESTIONS",
          afterSequence: 0,
        });
        return;
      }
      if (frame.startsWith("44")) {
        joinFailures.add(1);
        socket.close();
        return;
      }
      const ack = /^43(\d+)(.*)$/s.exec(frame);
      if (ack !== null && Number(ack[1]) === joinId) {
        const [body] = JSON.parse(ack[2]);
        if (body.ok !== true) {
          console.error(
            `attendee ${String(n)} not joined: ${JSON.stringify(body)}`,
          );
          joinFailures.add(1);
          socket.close();
          return;
        }
        setTimeout(vote, Math.max(0, voteAt - Date.now()));
        setTimeout(
          () => {
            if (finalAt < 0) {
              finalMissed.add(1);
            }
            announcements.add(seen);
            socket.close();
          },
          Math.max(0, lastVoteAt + WAIT_FOR_FINAL_MS - Date.now()),
        );
        return;
      }
      if (frame.startsWith("42")) {
        const [event, payload] = JSON.parse(frame.slice(2));
        if (event !== "poll.updated" || payload.poll.id !== poll.id) {
          return;
        }
        seen += 1;
        if (finalAt < 0 && payload.poll.totalVotes >= ATTENDEES) {
          finalAt = Date.now();
          finalSeen.add(finalAt - lastVoteAt);
        }
      }
    };
    socket.onerror = (error) => {
      console.error(
        `attendee ${String(n)} socket error: ${String(error.error ?? error)}`,
      );
      joinFailures.add(1);
    };
  }, connectDelay);

  function vote() {
    const response = http.put(
      `${API}/api/v1/public/events/${session.slug}/polls/${poll.id}/vote`,
      JSON.stringify({ optionId: poll.optionIds[n % poll.optionIds.length] }),
      {
        headers: {
          "Content-Type": "application/json",
          Origin: ORIGIN,
          Cookie: `${COOKIE}=${token}`,
          "X-Forwarded-For": addressOf(n),
        },
        tags: { name: "vote" },
      },
    );
    voteTime.add(response.timings.duration);
    if (response.status !== 200) {
      voteFailures.add(1);
      console.error(
        `attendee ${String(n)} vote: ${String(response.status)} ${response.body}`,
      );
    }
  }
}

/** After the votes: the count the API holds is exactly one per attendee. */
export function count() {
  const response = http.get(
    `${API}/api/v1/public/events/${session.slug}/polls`,
    {
      headers: {
        Origin: ORIGIN,
        Cookie: `${COOKIE}=${session.tokens[0]}`,
        "X-Forwarded-For": addressOf(0),
      },
    },
  );
  const held = response.json().items.find((item) => item.id === poll.id);
  const sum = held.options.reduce((total, option) => total + option.votes, 0);
  console.log(
    `final count: ${String(held.totalVotes)} (options sum ${String(sum)}) of ${String(ATTENDEES)}`,
  );
  if (held.totalVotes !== ATTENDEES || sum !== ATTENDEES) {
    finalWrong.add(1);
  }
}
