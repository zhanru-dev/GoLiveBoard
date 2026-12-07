import { Prisma } from "../generated/prisma/client.js";

/** Prisma's code for a unique constraint the write would break. */
const UNIQUE_VIOLATION = "P2002";

/** The write broke a unique constraint: the row already exists. */
export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION
  );
}
