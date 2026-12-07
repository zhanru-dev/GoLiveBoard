import type { MailMessage } from "../mail/mailer.js";

/** A name as one line: nothing in it can start another header. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** FR-ADM-2: to the platform admin, when someone asks for a code. */
export function inviteRequestedEmail(
  to: string,
  request: {
    readonly name: string;
    readonly email: string;
    readonly reason: string;
  },
  appOrigin: string,
): MailMessage {
  return {
    to,
    subject: `Invite code request: ${oneLine(request.name)}`,
    text: [
      `${oneLine(request.name)} <${request.email}> asked for an invite code to GoLiveBoard.`,
      ...(request.reason === ""
        ? []
        : ["", "What they will use it for:", request.reason]),
      "",
      "Approve or decline it here:",
      `${appOrigin}/admin/invites`,
    ].join("\n"),
  };
}

/** FR-ADM-2: to the applicant, with the code made for them. */
export function inviteApprovedEmail(
  to: string,
  name: string,
  code: string,
  expiresAt: Date,
  appOrigin: string,
): MailMessage {
  const until = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeZone: "Europe/London",
  }).format(expiresAt);
  return {
    to,
    subject: "Your GoLiveBoard invite code",
    text: [
      `Hi ${oneLine(name)},`,
      "",
      "Your request for an invite code to GoLiveBoard was approved. Your code:",
      code,
      "",
      `It works once, for this email address, until ${until}. Create your workspace here:`,
      `${appOrigin}/sign-up`,
    ].join("\n"),
  };
}
