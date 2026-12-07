import { z } from "zod";

import { Email, Password, PersonName, Role } from "./auth.js";

/** How long attendee personal data may be kept after an event (UK GDPR). */
export const RETENTION_DAYS_MIN = 30;
export const RETENTION_DAYS_MAX = 730;

export const Workspace = z.object({
  id: z.uuid(),
  name: z.string(),
  retentionDays: z.int(),
  /** Whether attendee.registered webhooks carry name and address. */
  webhooksIncludePersonalData: z.boolean(),
});
export type Workspace = z.infer<typeof Workspace>;

export const UpdateWorkspaceRequest = z
  .object({
    name: z.string().trim().min(1).max(100),
    retentionDays: z.int().min(RETENTION_DAYS_MIN).max(RETENTION_DAYS_MAX),
    webhooksIncludePersonalData: z.boolean(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    error: "Change at least one field",
  });
export type UpdateWorkspaceRequest = z.infer<typeof UpdateWorkspaceRequest>;

export const Member = z.object({
  membershipId: z.uuid(),
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: Role,
  joinedAt: z.iso.datetime(),
});
export type Member = z.infer<typeof Member>;

export const UpdateMemberRequest = z.object({ role: Role });
export type UpdateMemberRequest = z.infer<typeof UpdateMemberRequest>;

export const Invitation = z.object({
  id: z.uuid(),
  email: z.string(),
  role: Role,
  expiresAt: z.iso.datetime(),
  createdAt: z.iso.datetime(),
});
export type Invitation = z.infer<typeof Invitation>;

export const CreateInvitationRequest = z.object({ email: Email, role: Role });
export type CreateInvitationRequest = z.infer<typeof CreateInvitationRequest>;

/** The token from an invitation link, sent in a body so it never appears in a URL log. */
export const InvitationTokenRequest = z.object({
  token: z.string().min(1).max(200),
});
export type InvitationTokenRequest = z.infer<typeof InvitationTokenRequest>;

/** What the accept page shows before the invitee confirms. */
export const InvitationPreview = z.object({
  workspaceName: z.string(),
  email: z.string(),
  role: Role,
  /** Whether the invitee must choose a name and password. */
  accountExists: z.boolean(),
});
export type InvitationPreview = z.infer<typeof InvitationPreview>;

/** Name and password are required only when the invitee has no account yet. */
export const AcceptInvitationRequest = InvitationTokenRequest.extend({
  name: PersonName.optional(),
  password: Password.optional(),
});
export type AcceptInvitationRequest = z.infer<typeof AcceptInvitationRequest>;

export const SwitchWorkspaceRequest = z.object({ workspaceId: z.uuid() });
export type SwitchWorkspaceRequest = z.infer<typeof SwitchWorkspaceRequest>;

export const PasswordResetRequest = z.object({ email: Email });
export type PasswordResetRequest = z.infer<typeof PasswordResetRequest>;

export const PasswordResetConfirmRequest = z.object({
  token: z.string().min(1).max(200),
  password: Password,
});
export type PasswordResetConfirmRequest = z.infer<
  typeof PasswordResetConfirmRequest
>;

/**
 * `PUT /me/password` (FR-AUTH-6): a new password, with the current one.
 * The current one is only compared, so any length is accepted here.
 */
export const ChangePasswordRequest = z.object({
  currentPassword: z
    .string()
    .min(1, { error: "Enter your current password" })
    .max(1_000),
  newPassword: Password,
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequest>;

/**
 * `POST /me/two-step/setup` (FR-AUTH-7): the secret for an authenticator
 * app, as a QR code (an image's data URL) and as text to type in. Nothing
 * changes at sign-in until it is confirmed.
 */
export const TwoStepSetup = z.object({
  qrCode: z.string(),
  /** The secret in base 32, in groups of four, for typing in. */
  secret: z.string(),
});
export type TwoStepSetup = z.infer<typeof TwoStepSetup>;

/** Confirming or turning off: the password, and a code from the app. */
export const TwoStepRequest = z.object({
  password: z.string().min(1, { error: "Enter your password" }).max(1_000),
  code: z
    .string()
    .trim()
    .min(1, { error: "Enter the code from your app" })
    .max(32),
});
export type TwoStepRequest = z.infer<typeof TwoStepRequest>;

/** `200` of `POST /me/two-step/confirm`: the recovery codes, this once. */
export const TwoStepEnabled = z.object({
  recoveryCodes: z.array(z.string()).length(10),
});
export type TwoStepEnabled = z.infer<typeof TwoStepEnabled>;
