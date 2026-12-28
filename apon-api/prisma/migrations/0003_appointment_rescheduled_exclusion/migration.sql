-- Update doctor appointment overlap exclusion constraint to also ignore RESCHEDULED records
-- (Must run in a separate migration transaction after RESCHEDULED enum value is committed)
ALTER TABLE "appointments" DROP CONSTRAINT IF EXISTS "appointments_no_doctor_overlap";
ALTER TABLE "appointments"
  ADD CONSTRAINT "appointments_no_doctor_overlap"
  EXCLUDE USING gist (
    "doctor_id" WITH =,
    tstzrange("starts_at", "ends_at", '[)') WITH &&
  )
  WHERE ("status" NOT IN ('CANCELLED', 'NO_SHOW', 'RESCHEDULED'));
