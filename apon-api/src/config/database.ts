import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

declare global {
  var __aponPrisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  globalThis.__aponPrisma ??
  new PrismaClient({
    log: env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  });

if (env.NODE_ENV !== 'production') {
  globalThis.__aponPrisma = prisma;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}
