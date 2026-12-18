import { Prisma } from '../generated/prisma/client.js';

export function estErreurPrisma(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}
