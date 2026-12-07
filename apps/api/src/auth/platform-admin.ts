import type { AppConfig } from "../config/app-config.js";

/**
 * Whether an address is the deployment's platform admin (FR-ADM-1): the
 * one named in PLATFORM_ADMIN_EMAIL, compared without regard to case.
 */
export function isPlatformAdmin(
  config: Pick<AppConfig, "platformAdmin">,
  email: string,
): boolean {
  const admin = config.platformAdmin.email;
  return admin !== undefined && email.toLowerCase() === admin;
}
