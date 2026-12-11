-- AlterTable: referral attribution & PWA/push behavioral telemetry
ALTER TABLE "users"
ADD COLUMN "referral_code" TEXT,
ADD COLUMN "referred_by_id" TEXT,
ADD COLUMN "referred_at" TIMESTAMP(3),
ADD COLUMN "pwa_installed_at" TIMESTAMP(3),
ADD COLUMN "push_enabled_at" TIMESTAMP(3),
ADD COLUMN "push_permission" TEXT,
ADD COLUMN "last_client_env" TEXT;

-- CreateSequence: atomic sequential 3+ digit suffix starting at 100
CREATE SEQUENCE IF NOT EXISTS "referral_code_seq" START WITH 100 INCREMENT BY 1;

-- CreateIndex
CREATE UNIQUE INDEX "users_referral_code_key" ON "users"("referral_code");
CREATE INDEX "users_referred_by_id_created_at_idx" ON "users"("referred_by_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "users"
ADD CONSTRAINT "users_referred_by_id_fkey"
FOREIGN KEY ("referred_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
