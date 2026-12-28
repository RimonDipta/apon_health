-- CreateEnum
CREATE TYPE "ScheduleExceptionType" AS ENUM ('UNAVAILABLE', 'HOLIDAY', 'TEMPORARY_HOURS');

-- CreateEnum
CREATE TYPE "NotificationCategory" AS ENUM ('APPOINTMENT', 'QUEUE', 'DIAGNOSTIC', 'BILLING', 'SYSTEM');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL_SIMULATED', 'SMS_SIMULATED');

-- CreateEnum
CREATE TYPE "NotificationDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AppointmentStatus" ADD VALUE 'REQUESTED';
ALTER TYPE "AppointmentStatus" ADD VALUE 'WAITING';
ALTER TYPE "AppointmentStatus" ADD VALUE 'RESCHEDULED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DiagnosticOrderStatus" ADD VALUE 'RELEASED';
ALTER TYPE "DiagnosticOrderStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "doctor_branch_schedules" ADD COLUMN     "break_end_time" VARCHAR(5),
ADD COLUMN     "break_start_time" VARCHAR(5);

-- AlterTable
ALTER TABLE "appointments" ADD COLUMN     "requires_attention" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "rescheduled_from_id" UUID;

-- AlterTable
ALTER TABLE "diagnostic_order_items" ADD COLUMN     "rejection_reason" VARCHAR(320),
ADD COLUMN     "released_at" TIMESTAMPTZ(6),
ADD COLUMN     "released_by_user_id" UUID,
ADD COLUMN     "report_file_key" VARCHAR(320),
ADD COLUMN     "report_file_name" VARCHAR(200),
ADD COLUMN     "report_file_size" INTEGER,
ADD COLUMN     "report_mime_type" VARCHAR(100);

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "currency" VARCHAR(8) NOT NULL DEFAULT 'BDT';

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "idempotency_key" VARCHAR(120);

-- CreateTable
CREATE TABLE "doctor_schedule_exceptions" (
    "id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "branch_id" UUID,
    "exception_type" "ScheduleExceptionType" NOT NULL,
    "starts_at" TIMESTAMPTZ(6) NOT NULL,
    "ends_at" TIMESTAMPTZ(6) NOT NULL,
    "reason" VARCHAR(320) NOT NULL,
    "created_by_user_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_schedule_exceptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_status_history" (
    "id" UUID NOT NULL,
    "appointment_id" UUID NOT NULL,
    "from_status" "AppointmentStatus",
    "to_status" "AppointmentStatus" NOT NULL,
    "changed_by_user_id" UUID,
    "reason" VARCHAR(320),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_user_id" UUID NOT NULL,
    "branch_id" UUID,
    "category" "NotificationCategory" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "resource_type" VARCHAR(80),
    "resource_id" VARCHAR(80),
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "delivery_status" "NotificationDeliveryStatus" NOT NULL DEFAULT 'SENT',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "doctor_schedule_exceptions_doctor_id_starts_at_ends_at_idx" ON "doctor_schedule_exceptions"("doctor_id", "starts_at", "ends_at");

-- CreateIndex
CREATE INDEX "doctor_schedule_exceptions_branch_id_starts_at_idx" ON "doctor_schedule_exceptions"("branch_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointment_status_history_appointment_id_created_at_idx" ON "appointment_status_history"("appointment_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_recipient_user_id_is_read_created_at_idx" ON "notifications"("recipient_user_id", "is_read", "created_at");

-- CreateIndex
CREATE INDEX "notifications_branch_id_created_at_idx" ON "notifications"("branch_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payments_idempotency_key_key" ON "payments"("idempotency_key");

-- AddForeignKey
ALTER TABLE "doctor_schedule_exceptions" ADD CONSTRAINT "doctor_schedule_exceptions_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "doctors"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_schedule_exceptions" ADD CONSTRAINT "doctor_schedule_exceptions_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_status_history" ADD CONSTRAINT "appointment_status_history_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_user_id_fkey" FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_branch_id_fkey" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Update doctor appointment overlap exclusion constraint to also ignore RESCHEDULED records
ALTER TABLE "appointments" DROP CONSTRAINT IF EXISTS "appointments_no_doctor_overlap";
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_doctor_overlap"
  EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED'));

-- Schedule exception time range check
ALTER TABLE "doctor_schedule_exceptions"
  ADD CONSTRAINT "doctor_schedule_exceptions_valid_range"
  CHECK ("ends_at" > "starts_at");
