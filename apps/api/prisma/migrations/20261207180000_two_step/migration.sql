-- Two-step verification (FR-AUTH-7): an authenticator app's secret, sealed
-- with a key derived from JWT_SECRET, and one-time recovery codes (their
-- digests). Nullable columns and a new table, unread by the previous
-- release: safe to roll back past, though accounts that turned it on would
-- then sign in with their password alone.
ALTER TABLE "users" ADD COLUMN "totp_secret" BYTEA,
ADD COLUMN "totp_key_id" TEXT,
ADD COLUMN "totp_enabled_at" TIMESTAMPTZ(3),
ADD COLUMN "totp_last_step" BIGINT,
ADD CONSTRAINT "users_totp_check" CHECK (("totp_secret" IS NULL) = ("totp_key_id" IS NULL) AND ("totp_enabled_at" IS NULL OR "totp_secret" IS NOT NULL));

CREATE TABLE "recovery_codes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "user_id" UUID NOT NULL,
    "digest" BYTEA NOT NULL,
    "used_at" TIMESTAMPTZ(3),

    CONSTRAINT "recovery_codes_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "recovery_codes_user_id_idx" ON "recovery_codes"("user_id");

ALTER TABLE "recovery_codes" ADD CONSTRAINT "recovery_codes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
