-- Invite codes in the database (FR-WS-1), made in the platform admin's
-- page instead of a deployment parameter: digests only, with who used each
-- one and when. New tables, unread by the previous release: safe to roll
-- back past (that release reads SIGN_UP_CODES, which this one imports).
CREATE TABLE "sign_up_codes" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "label" TEXT NOT NULL,
    "digest" BYTEA NOT NULL,
    "max_uses" INTEGER,
    "expires_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL,
    "withdrawn_at" TIMESTAMPTZ(3),

    CONSTRAINT "sign_up_codes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sign_up_codes_max_uses_check" CHECK ("max_uses" IS NULL OR "max_uses" >= 1),
    CONSTRAINT "sign_up_codes_digest_check" CHECK (octet_length("digest") = 32)
);

CREATE TABLE "sign_up_code_uses" (
    "id" UUID NOT NULL DEFAULT uuidv7(),
    "code_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "used_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sign_up_code_uses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "sign_up_codes_label_key" ON "sign_up_codes"("label");

CREATE UNIQUE INDEX "sign_up_codes_digest_key" ON "sign_up_codes"("digest");

CREATE UNIQUE INDEX "sign_up_code_uses_user_id_key" ON "sign_up_code_uses"("user_id");

CREATE INDEX "sign_up_code_uses_code_id_idx" ON "sign_up_code_uses"("code_id");

ALTER TABLE "sign_up_codes" ADD CONSTRAINT "sign_up_codes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sign_up_code_uses" ADD CONSTRAINT "sign_up_code_uses_code_id_fkey" FOREIGN KEY ("code_id") REFERENCES "sign_up_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "sign_up_code_uses" ADD CONSTRAINT "sign_up_code_uses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
