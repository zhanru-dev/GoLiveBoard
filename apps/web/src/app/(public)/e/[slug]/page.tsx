import type { AttendeeMe, PublicEvent } from "@goliveboard/contracts";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarDays, Info } from "lucide-react";
import { cache } from "react";

import { AttendeePanel } from "@/features/public/attendee-panel";
import { EventTime } from "@/features/public/event-time";
import { PrivacyNotice } from "@/features/public/privacy-notice";
import { RegistrationForm } from "@/features/public/registration-form";
import { getAttendeeMe, getPublicEvent } from "@/lib/server-api";
import { formatInZone } from "@/lib/time";

interface Props {
  readonly params: Promise<{ slug: string }>;
}

/** One request per render, shared by the metadata and the page. */
const loadEvent = cache(getPublicEvent);

/** Link previews (FR-AD-1): title, description and time, in Open Graph. */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const event = await loadEvent(slug);
  if (event === null) {
    return { title: "Event not found" };
  }
  const when = formatInZone(event.startsAt, event.timeZone);
  const description =
    event.description === "" ? `Online event, ${when}.` : event.description;
  return {
    title: event.title,
    description,
    alternates: { canonical: `/e/${event.slug}` },
    openGraph: {
      type: "website",
      title: event.title,
      description: `${when}. ${description}`,
      url: `/e/${event.slug}`,
      siteName: "GoLiveBoard",
    },
    twitter: { card: "summary", title: event.title, description },
  };
}

const STATUS_NOTE = {
  UPCOMING: null,
  LIVE: "Happening now.",
  ENDED: "This event has ended.",
  CANCELLED: "This event has been cancelled.",
} as const;

/** The design package's status pill, in the public words. */
const STATUS_PILL = {
  UPCOMING: { label: "Upcoming", tone: "bg-canvas text-muted-foreground" },
  LIVE: { label: "Live", tone: "bg-danger-soft text-danger" },
  ENDED: { label: "Ended", tone: "bg-success-soft text-success" },
  CANCELLED: { label: "Cancelled", tone: "bg-danger-soft text-danger" },
} as const;

/** The public event page (FR-AD-1), rendered on the server. */
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const event = await loadEvent(slug);
  if (event === null) {
    notFound();
  }
  const me = await getAttendeeMe(slug);
  const note = STATUS_NOTE[event.status];
  const pill = STATUS_PILL[event.status];
  return (
    // The event on the left, registration beside it (the design package's
    // public page); one column on a phone, the event first.
    <div
      data-split=""
      className="grid items-start gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]"
    >
      <div className="grid min-w-0 gap-5 border-t-[3px] border-primary pt-6">
        <header className="grid gap-4">
          <p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[5px] px-2 py-[3px] text-[11px] font-bold ${pill.tone}`}
            >
              <span
                aria-hidden="true"
                className="size-1.5 rounded-full bg-current"
              />
              {pill.label}
            </span>
          </p>
          <h1 className="text-[3.25rem] leading-[1.05] font-[750] tracking-[-0.04em] break-words max-sm:text-[2.25rem]">
            {event.title}
          </h1>
          <div className="flex items-start gap-2 font-[650] [&_p]:text-foreground">
            <CalendarDays
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <EventTime
              startsAt={event.startsAt}
              endsAt={event.endsAt}
              eventTimeZone={event.timeZone}
            />
          </div>
          {note === null ? null : <p className="font-[650]">{note}</p>}
        </header>
        {event.description === "" ? null : (
          <p className="text-lg leading-relaxed whitespace-pre-wrap text-muted-foreground">
            {event.description}
          </p>
        )}
        <div className="flex items-start gap-3 rounded-[6px] border border-l-[3px] border-l-primary bg-card px-4 py-[13px] text-sm">
          <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <div className="grid gap-1">
            <p className="font-[650]">Online event</p>
            <p>
              You watch it in your browser once you have registered and
              confirmed your email address.
            </p>
          </div>
        </div>
      </div>
      <div className="grid min-w-0 gap-4 rounded-lg border bg-card p-6 max-[560px]:p-4">
        <Admission slug={slug} event={event} me={me} />
      </div>
    </div>
  );
}

/** The signed-in attendee's panel, the registration form, or neither. */
function Admission({
  slug,
  event,
  me,
}: Readonly<{ slug: string; event: PublicEvent; me: AttendeeMe | null }>) {
  if (me !== null) {
    return <AttendeePanel slug={slug} me={me} />;
  }
  const { registration } = event;
  if (!registration.open || registration.privacyNoticeVersion === null) {
    return <p>Registration is closed.</p>;
  }
  return (
    <section aria-labelledby="register-heading" className="grid gap-4">
      <h2 id="register-heading" className="type-h2">
        Register for this event
      </h2>
      {registration.mode === "PUBLIC" ? (
        <p className="text-sm text-muted-foreground">
          Registration is open to everyone.
        </p>
      ) : null}
      {registration.mode === "INVITE_ONLY" ? (
        <p className="text-sm text-muted-foreground">
          This event is by invitation: register with the address you were
          invited at.
        </p>
      ) : null}
      {registration.mode === "EMAIL_DOMAIN" ? (
        // Plain to see: an address elsewhere gets nothing, and is told
        // nothing (the owner's check of the demo, 15 December 2026).
        <p className="rounded-[6px] border border-l-4 border-l-primary bg-card px-3 py-2.5 text-sm">
          Open to addresses at{" "}
          <strong className="font-[650]">
            {registration.allowedDomains.join(", ")}
          </strong>
          .
        </p>
      ) : null}
      <PrivacyNotice
        version={registration.privacyNoticeVersion}
        retentionDays={registration.retentionDays}
      />
      <RegistrationForm
        slug={slug}
        privacyNoticeVersion={registration.privacyNoticeVersion}
        demoMode={process.env.DEMO_MODE === "true"}
        allowedDomains={
          registration.mode === "EMAIL_DOMAIN"
            ? registration.allowedDomains
            : undefined
        }
      />
    </section>
  );
}
