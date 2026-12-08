-- FR-AD-7: what became of the latest email to each attendee. Expand only.
CREATE TYPE "email_delivery_status" AS ENUM ('SENT', 'DELIVERED', 'DELAYED', 'BOUNCED', 'COMPLAINED', 'NOT_SENT');
CREATE TYPE "email_bounce_reason" AS ENUM ('NO_SUCH_ADDRESS', 'SUPPRESSED', 'MAILBOX_FULL', 'REJECTED_AS_UNWANTED', 'TOO_LARGE', 'UNSUBSCRIBED', 'REFUSED');
ALTER TABLE "attendees"
  ADD COLUMN "email_status" "email_delivery_status",
  ADD COLUMN "email_status_at" TIMESTAMPTZ(3),
  ADD COLUMN "email_bounce_reason" "email_bounce_reason";
