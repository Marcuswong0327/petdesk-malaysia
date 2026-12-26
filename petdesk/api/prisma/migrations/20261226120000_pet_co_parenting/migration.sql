-- CreateTable
CREATE TABLE "pet_members" (
    "id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'CAREGIVER',
    "invited_by_id" TEXT,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pet_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pet_invites" (
    "id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "accepted_by_id" TEXT,
    "accepted_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pet_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "pet_members_pet_id_user_id_key" ON "pet_members"("pet_id", "user_id");

-- CreateIndex
CREATE INDEX "pet_members_user_id_joined_at_idx" ON "pet_members"("user_id", "joined_at" DESC);

-- CreateIndex
CREATE INDEX "pet_members_pet_id_joined_at_idx" ON "pet_members"("pet_id", "joined_at" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "pet_invites_code_key" ON "pet_invites"("code");

-- CreateIndex
CREATE INDEX "pet_invites_pet_id_created_at_idx" ON "pet_invites"("pet_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "pet_invites_expires_at_idx" ON "pet_invites"("expires_at");

-- CreateIndex
CREATE INDEX "care_logs_pet_id_logged_at_idx" ON "care_logs"("pet_id", "logged_at" DESC);

-- CreateIndex
CREATE INDEX "reminders_pet_id_due_at_idx" ON "reminders"("pet_id", "due_at" ASC);

-- CreateIndex
CREATE INDEX "gallery_photos_pet_id_taken_at_id_idx" ON "gallery_photos"("pet_id", "taken_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "gallery_photos_pet_id_month_key_idx" ON "gallery_photos"("pet_id", "month_key");

-- AddForeignKey
ALTER TABLE "pet_members" ADD CONSTRAINT "pet_members_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_members" ADD CONSTRAINT "pet_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_members" ADD CONSTRAINT "pet_members_invited_by_id_fkey" FOREIGN KEY ("invited_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_invites" ADD CONSTRAINT "pet_invites_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_invites" ADD CONSTRAINT "pet_invites_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_invites" ADD CONSTRAINT "pet_invites_accepted_by_id_fkey" FOREIGN KEY ("accepted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
