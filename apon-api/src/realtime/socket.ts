import crypto from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { ACCESS_TOKEN_COOKIE } from '../utils/cookies.js';
import { verifyAccessToken } from '../utils/jwt.js';

let io: SocketIOServer | null = null;

function parseCookieHeader(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      result[part.slice(0, idx).trim()] = decodeURIComponent(
        part.slice(idx + 1).trim(),
      );
    }
  }
  return result;
}

export function initializeSocketServer(httpServer: HttpServer): SocketIOServer {
  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  io = new SocketIOServer(httpServer, {
    cors: {
      origin: allowedOrigins,
      credentials: true,
    },
    path: '/socket.io',
  });

  io.use((socket, next) => {
    const cookies = parseCookieHeader(socket.handshake.headers.cookie);
    const authToken =
      cookies[ACCESS_TOKEN_COOKIE] ??
      (typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : undefined);

    if (!authToken) {
      next(new Error('Authentication required'));
      return;
    }

    try {
      const payload = verifyAccessToken(authToken);
      if (payload.type !== 'access') {
        next(new Error('Invalid token type'));
        return;
      }
      socket.data.user = {
        userId: payload.userId,
        role: payload.role,
        branchId: payload.branchId,
        allowedBranchIds: payload.allowedBranchIds ?? [],
      };
      next();
    } catch {
      next(new Error('Invalid or expired session'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user as
      | {
          userId: string;
          role: string;
          branchId: string | null;
          allowedBranchIds: string[];
        }
      | undefined;

    if (user?.role === 'PATIENT') {
      void socket.join(`patient:${user.userId}`);
    } else if (user?.branchId) {
      void socket.join(`branch:${user.branchId}`);
    }

    socket.on('join:branch', (branchId: unknown) => {
      if (typeof branchId !== 'string' || !user) return;
      if (user.role === 'PATIENT') return;

      const allowed =
        user.role === 'SUPER_ADMIN' ||
        user.allowedBranchIds.includes(branchId) ||
        user.branchId === branchId;

      if (allowed) {
        void socket.join(`branch:${branchId}`);
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug({ socketId: socket.id, reason }, 'Socket client disconnected');
    });
  });

  return io;
}

export function emitBranchQueueEvent(
  branchId: string,
  payload: {
    action: string;
    queueEntryId: string;
    patientUserId?: string | null;
  },
): void {
  if (!io) return;

  const eventPayload = {
    eventId: crypto.randomUUID(),
    branchId,
    action: payload.action,
    queueEntryId: payload.queueEntryId,
    occurredAt: new Date().toISOString(),
  };

  io.to(`branch:${branchId}`).emit('queue:updated', eventPayload);
  if (payload.patientUserId) {
    io.to(`patient:${payload.patientUserId}`).emit('queue:updated', eventPayload);
  }
}

export function getSocketServer(): SocketIOServer | null {
  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  await new Promise<void>((resolve) => {
    io?.close(() => resolve());
  });
  io = null;
}
