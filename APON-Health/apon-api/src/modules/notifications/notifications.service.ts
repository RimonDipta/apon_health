import type {
  NotificationCategory,
  NotificationChannel,
} from '@prisma/client';
import { prisma } from '../../config/database.js';
import { logger } from '../../config/logger.js';

export interface DispatchNotificationInput {
  recipientUserId: string;
  branchId?: string | null;
  category: NotificationCategory;
  title: string;
  message: string;
  resourceType?: string;
  resourceId?: string;
  channel?: NotificationChannel;
}

/**
 * Persists an internal notification and simulates external delivery in development.
 * Never throws so notification failures cannot corrupt clinical/financial transactions.
 */
export async function dispatchNotification(
  input: DispatchNotificationInput,
): Promise<void> {
  try {
    const channel = input.channel ?? 'IN_APP';
    await prisma.notification.create({
      data: {
        recipientUserId: input.recipientUserId,
        branchId: input.branchId ?? null,
        category: input.category,
        title: input.title,
        message: input.message,
        resourceType: input.resourceType ?? null,
        resourceId: input.resourceId ?? null,
        channel,
        deliveryStatus: 'SENT',
      },
    });

    if (channel === 'EMAIL_SIMULATED' || channel === 'SMS_SIMULATED') {
      logger.info(
        {
          simulated: true,
          channel,
          category: input.category,
          recipientUserId: input.recipientUserId,
        },
        `Simulated ${channel} notification dispatched`,
      );
    }
  } catch (error) {
    logger.error(
      { category: input.category, err: error },
      'Notification dispatch failed without affecting primary transaction',
    );
  }
}

export async function listUserNotifications(
  userId: string,
  unreadOnly = false,
) {
  const [items, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: {
        recipientUserId: userId,
        ...(unreadOnly ? { isRead: false } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.notification.count({
      where: { recipientUserId: userId, isRead: false },
    }),
  ]);

  return { items, unreadCount };
}

export async function markNotificationRead(userId: string, id: string) {
  return prisma.notification.updateMany({
    where: { id, recipientUserId: userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string) {
  return prisma.notification.updateMany({
    where: { recipientUserId: userId, isRead: false },
    data: { isRead: true, readAt: new Date() },
  });
}
