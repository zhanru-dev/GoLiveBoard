import { z } from "zod";

import { Email, PersonName } from "./auth.js";

/**
 * Platform administration (FR-ADM-1): invite codes for sign-up. Only the
 * platform admin, named in the deployment's configuration, may use these
 * routes; to anyone else they do not exist (`404`).
 */

/** Who a code was given to: short, lower case, unique. */
export const SignUpCodeLabel = z
  .string()
  .trim()
  .regex(/^[a-z0-9][a-z0-9-]{0,39}$/, {
    error:
      "Use lower-case letters, digits and hyphens, up to 40, starting with a letter or digit",
  });

/** `POST /admin/sign-up-codes`. */
export const CreateSignUpCodeRequest = z.object({
  label: SignUpCodeLabel,
  /** How many sign-ups it allows; null for no limit. */
  maxUses: z.int().min(1).max(1_000).nullable(),
  /** How many days it works for; null for no end. */
  validDays: z.int().min(1).max(365).nullable(),
});
export type CreateSignUpCodeRequest = z.infer<typeof CreateSignUpCodeRequest>;

export const SignUpCodeStatus = z.enum([
  "ACTIVE",
  "USED_UP",
  "EXPIRED",
  "WITHDRAWN",
]);
export type SignUpCodeStatus = z.infer<typeof SignUpCodeStatus>;

/** A code as the admin sees it: never the code itself. */
export const SignUpCodeView = z.object({
  id: z.uuid(),
  label: z.string(),
  maxUses: z.int().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  withdrawnAt: z.iso.datetime().nullable(),
  /** Brought in from the deployment's old SIGN_UP_CODES parameter. */
  imported: z.boolean(),
  /** For an approved request: only this address may use it (FR-ADM-2). */
  email: z.string().nullable(),
  status: SignUpCodeStatus,
  /** Who signed up with it, oldest first. */
  uses: z.array(
    z.object({
      name: z.string(),
      email: z.string(),
      usedAt: z.iso.datetime(),
    }),
  ),
});
export type SignUpCodeView = z.infer<typeof SignUpCodeView>;

/** `GET /admin/sign-up-codes`: the newest first. */
export const SignUpCodeList = z.object({
  /** Whether sign-up needs a code on this deployment. */
  required: z.boolean(),
  items: z.array(SignUpCodeView),
});
export type SignUpCodeList = z.infer<typeof SignUpCodeList>;

/** `201` of `POST /admin/sign-up-codes`: the code, this once only. */
export const CreatedSignUpCode = z.object({
  code: z.string(),
  signUpCode: SignUpCodeView,
});
export type CreatedSignUpCode = z.infer<typeof CreatedSignUpCode>;

/**
 * `POST /auth/invite-requests` (FR-ADM-2): asking for an invite code.
 * `website` is a field people do not see: a form that fills it is a robot,
 * answered like anyone and ignored.
 */
export const InviteRequestInput = z.object({
  name: PersonName,
  email: Email,
  reason: z
    .string()
    .trim()
    .max(500, { error: "Use at most 500 characters" })
    .default(""),
  website: z.string().max(200).default(""),
});
export type InviteRequestInput = z.infer<typeof InviteRequestInput>;

export const InviteRequestStatus = z.enum(["PENDING", "APPROVED", "DECLINED"]);
export type InviteRequestStatus = z.infer<typeof InviteRequestStatus>;

export const InviteRequestView = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
  reason: z.string(),
  status: InviteRequestStatus,
  createdAt: z.iso.datetime(),
  decidedAt: z.iso.datetime().nullable(),
});
export type InviteRequestView = z.infer<typeof InviteRequestView>;

/** `GET /admin/invite-requests`: waiting ones first, oldest first; then answered ones, newest first. */
export const InviteRequestList = z.object({
  items: z.array(InviteRequestView),
});
export type InviteRequestList = z.infer<typeof InviteRequestList>;
