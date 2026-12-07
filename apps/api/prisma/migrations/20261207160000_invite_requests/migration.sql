-- Requests for an invite code from the sign-up page (FR-ADM-2). An
-- approved one becomes a code bound to the applicant's address. New table
-- and a nullable column, unread by the previous release: safe to roll back
-- past.
ALTER TABLE "sign_up_codes" ADD COLUMN "email" CITEXT;

CREATE TYPE "invite_request_status" AS ENUM ('PENDING', 'APPROVED', 'DECLINED');

CREATE TABLE "invite_requests" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "name" TEXT NOT NULL,
    "email" CITEXT NOT NULL,
    "reason" TEXT NOT NULL DEFAULT '',
    "status" "invite_request_status" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "decided_at" TIMESTAMPTZ(3),
    "code_id" UUID,

    CONSTRAINT "invite_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invite_requests_decided_check" CHECK (("status" = 'PENDING') = ("decided_at" IS NULL))
);

CREATE INDEX "invite_requests_status_created_at_idx" ON "invite_requests"("status", "created_at");

-- One request waiting per address: asking again changes nothing.
CREATE UNIQUE INDEX "invite_requests_pending_email_key" ON "invite_requests"("email") WHERE ("status" = 'PENDING'::invite_request_status);

ALTER TABLE "invite_requests" ADD CONSTRAINT "invite_requests_code_id_fkey" FOREIGN KEY ("code_id") REFERENCES "sign_up_codes"("id") ON DELETE SET NULL ON UPDATE CASCADE;
