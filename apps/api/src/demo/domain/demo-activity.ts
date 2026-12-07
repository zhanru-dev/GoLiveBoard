/**
 * What happened at the demo's completed event: who registered and watched,
 * what they said and asked, a poll, a short stream outage and the event's
 * status changes. Without it the event's report, operations room and audit
 * trail showed zeros, so a visitor could not see what GoLiveBoard records
 * (independent review, December 2026).
 *
 * Deterministic: the same event length gives the same activity. Times are
 * minutes from the event's start; people are indexes into `attendees`.
 */

/** How many attendees the seed registers; the demo's limit leaves room on top. */
export const DEMO_SEED_ATTENDEES = 180;

export interface DemoAttendee {
  readonly name: string;
  readonly email: string;
  readonly verified: boolean;
  /** When they watched: [from, to) in minutes; empty if they never came. */
  readonly watched: readonly (readonly [number, number])[];
}

export interface DemoChatMessage {
  readonly minute: number;
  /** An attendee, or the event's Manager. */
  readonly author: number | "manager";
  readonly body: string;
}

export interface DemoQuestion {
  readonly minute: number;
  readonly author: number;
  readonly body: string;
  /** Null for a question still open when the event ended. */
  readonly answer: { readonly minute: number; readonly text: string } | null;
  readonly voters: readonly number[];
}

export interface DemoPoll {
  readonly question: string;
  readonly openedMinute: number;
  readonly closedMinute: number;
  readonly options: readonly {
    readonly label: string;
    readonly voters: readonly number[];
  }[];
}

export interface DemoTransition {
  readonly from: string;
  readonly to: string;
  /** Minutes from the start; negative before it. */
  readonly minute: number;
}

export interface DemoActivity {
  readonly attendees: readonly DemoAttendee[];
  readonly chat: readonly DemoChatMessage[];
  readonly questions: readonly DemoQuestion[];
  readonly poll: DemoPoll;
  /** The stream was unreachable over [openedMinute, resolvedMinute). */
  readonly outage: {
    readonly openedMinute: number;
    readonly resolvedMinute: number;
  };
  readonly transitions: readonly DemoTransition[];
}

const FIRST = [
  "Amira",
  "Ben",
  "Chloe",
  "Dev",
  "Elena",
  "Femi",
  "Grace",
  "Hiro",
  "Isla",
  "Jonas",
  "Kemi",
  "Liam",
  "Maya",
  "Nikhil",
  "Olivia",
  "Pablo",
  "Quinn",
  "Rosa",
  "Sam",
  "Tara",
  "Umar",
  "Vera",
  "Wei",
  "Zara",
];
const LAST = [
  "Adeyemi",
  "Brennan",
  "Castro",
  "Dubois",
  "Evans",
  "Fischer",
  "Gupta",
  "Hughes",
];
const DOMAINS = [
  "acme.example",
  "globex.example",
  "initech.example",
  "hooli.example",
];

const OUTAGE = { openedMinute: 142, resolvedMinute: 145 } as const;

function attendee(index: number, minutes: number): DemoAttendee {
  const first = FIRST[index % FIRST.length] ?? "Alex";
  const last = LAST[Math.floor(index / FIRST.length) % LAST.length] ?? "Smith";
  const domain = DOMAINS[index % DOMAINS.length] ?? "example.com";
  const verified = index % 6 !== 5;
  const came = verified && index % 7 !== 3;
  return {
    name: `${first} ${last}`,
    email: `${first}.${last}.${String(index)}@${domain}`.toLowerCase(),
    verified,
    watched: came ? sessions(index, minutes) : [],
  };
}

/**
 * Most join in the first half hour and leave for lunch; two in three come
 * back for the afternoon. A quarter drop out during the outage and return,
 * and a fifth step away for a few minutes in the morning.
 */
function sessions(index: number, minutes: number): [number, number][] {
  const join = ((index * 7) % 25) + (index % 10 === 0 ? 30 : 0);
  const lunch = Math.min(150 + ((index * 13) % 60), minutes);
  const away = 60 + ((index * 17) % 68);
  const back = away + 6 + (index % 9);
  if (index % 5 === 2 && join < away && back < OUTAGE.openedMinute) {
    return withAfternoon(index, minutes, [
      [join, away],
      [back, lunch],
    ]);
  }
  const morning: [number, number][] =
    index % 4 === 0 &&
    join < OUTAGE.openedMinute &&
    lunch > OUTAGE.resolvedMinute
      ? [
          [join, OUTAGE.openedMinute],
          [OUTAGE.resolvedMinute + 1, lunch],
        ]
      : [[join, lunch]];
  return withAfternoon(index, minutes, morning);
}

/** Two in three come back after lunch. */
function withAfternoon(
  index: number,
  minutes: number,
  morning: [number, number][],
): [number, number][] {
  if (index % 3 === 0) {
    return morning;
  }
  const back = 240 + ((index * 5) % 20);
  const leave = Math.min(330 + ((index * 11) % 31), minutes);
  return back < leave ? [...morning, [back, leave]] : morning;
}

const CHAT: readonly (readonly [number, string])[] = [
  [3, "Morning from Leeds!"],
  [4, "Hello from Toronto, it's early here"],
  [5, "Sound and picture are great"],
  [6, "Excited for the keynote"],
  [8, "Hi all, first time joining one of these"],
  [12, "Love the new roadmap slide"],
  [21, "Will the slides be shared afterwards?"],
  [34, "That launch checklist is exactly what we need"],
  [47, "Great demo"],
  [58, "Is the integration available in the EU region?"],
  [76, "Coffee break, back in 10"],
  [96, "The workshop exercises are really practical"],
  [118, "Can we get the workshop files?"],
  [139, "This is the best session so far"],
  [143, "Stream froze for me"],
  [143, "Same here"],
  [146, "Back now, thanks"],
  [161, "Lunch time, see you all at four"],
  [242, "Back for the afternoon"],
  [251, "The panel is great"],
  [263, "How do other teams handle a dead stream mid-event?"],
  [281, "Very relatable customer story"],
  [305, "Thanks for the Q&A time"],
  [338, "Brilliant day, thank you"],
  [349, "See you next year!"],
];

const MANAGER_CHAT: readonly (readonly [number, string])[] = [
  [1, "Welcome, everyone! We start in a minute."],
  [143, "We know the stream dropped: it's back in a moment."],
  [238, "Welcome back: the panel starts now."],
  [352, "Thanks for joining! The recording follows by email."],
];

const QUESTIONS: readonly (readonly [number, string, string | null])[] = [
  [
    15,
    "Will the recording be available tomorrow?",
    "Yes: every registered attendee gets a link within 24 hours.",
  ],
  [
    29,
    "Does the new release support single sign-on?",
    "Not yet: it is on the roadmap for the spring.",
  ],
  [
    44,
    "How is pricing changing for existing customers?",
    "It isn't: existing plans keep their price for a year.",
  ],
  [
    61,
    "Can we import events from our current tool?",
    "Yes, from a CSV: the help centre has a template.",
  ],
  [
    88,
    "What does the readiness score actually measure?",
    "The evidence that matters for going live: access, stream, critical checks and the holding slate.",
  ],
  [
    104,
    "Is there an API for registrations?",
    "Yes: signed webhooks for every registration and status change.",
  ],
  [127, "Can attendees ask questions anonymously?", null],
  [
    171,
    "How many attendees can one event hold?",
    "Hundreds per event today; larger events are on the roadmap.",
  ],
  [
    248,
    "How do you moderate a busy Q&A?",
    "Questions can wait for approval, and AI groups duplicates for the moderator.",
  ],
  [
    266,
    "What happens if the stream fails while we're live?",
    "An incident opens within a minute, and attendees see the holding slate until it's back.",
  ],
  [284, "Can we brand the public event page?", null],
  [
    297,
    "Do reminders go out automatically?",
    "Yes: a day before and an hour before, to verified attendees.",
  ],
  [
    318,
    "Where do I find this report afterwards?",
    "Under the event's Report tab, with a CSV export.",
  ],
  [331, "Will there be a European edition?", null],
];

const POLL_OPTIONS: readonly (readonly [string, number])[] = [
  ["Keynote: the year ahead", 34],
  ["Workshop: automating launches", 27],
  ["Panel: running events at scale", 21],
  ["Customer stories", 14],
];

/**
 * The activity of an event `minutes` long. Authors and voters are attendees
 * who came; nobody votes twice in the same poll or on the same question.
 */
export function demoActivity(minutes: number): DemoActivity {
  const attendees = Array.from({ length: DEMO_SEED_ATTENDEES }, (_, index) =>
    attendee(index, minutes),
  );
  const came = attendees.flatMap((person, index) =>
    person.watched.length > 0 ? [index] : [],
  );
  const pick = (position: number) => came[position % came.length] ?? 0;
  const within = (minute: number) => minute >= 0 && minute < minutes;

  const chat: DemoChatMessage[] = [
    ...CHAT.map(([minute, body], position): DemoChatMessage => ({
      minute,
      author: pick(position * 5 + 1),
      body,
    })),
    ...MANAGER_CHAT.map(([minute, body]): DemoChatMessage => ({
      minute,
      author: "manager",
      body,
    })),
  ]
    .filter(({ minute }) => within(minute))
    .sort((a, b) => a.minute - b.minute);

  const questions = QUESTIONS.filter(([minute]) => within(minute)).map(
    ([minute, body, answer], position): DemoQuestion => ({
      minute,
      author: pick(position * 7 + 3),
      body,
      answer:
        answer === null
          ? null
          : { minute: Math.min(minute + 6, minutes - 1), text: answer },
      // Earlier questions gather more votes.
      voters: came.slice(position * 3, position * 3 + 24 - position),
    }),
  );

  let next = 0;
  const poll: DemoPoll = {
    question: "Which session was most useful?",
    openedMinute: 200,
    closedMinute: 215,
    options: POLL_OPTIONS.map(([label, votes]) => {
      const voters = came.slice(next, next + votes);
      next += votes;
      return { label, voters };
    }),
  };

  return {
    attendees,
    chat,
    questions,
    poll,
    outage: OUTAGE,
    transitions: [
      // On the day, so the operations room's timeline (times of day)
      // reads in order.
      { from: "DRAFT", to: "CONFIGURING", minute: -240 },
      { from: "CONFIGURING", to: "READY", minute: -45 },
      { from: "READY", to: "LIVE", minute: -2 },
      { from: "LIVE", to: "COMPLETED", minute: minutes },
    ],
  };
}
