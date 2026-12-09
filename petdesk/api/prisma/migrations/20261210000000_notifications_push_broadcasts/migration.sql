-- AlterTable: user notification preferences & activity tracking
ALTER TABLE "users"
ADD COLUMN "notify_likes" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notify_replies" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notify_follows" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notify_reminders" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "notify_promotions" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "last_active_at" TIMESTAMP(3);

-- AlterTable: idempotent reminder notification tracking
ALTER TABLE "reminders"
ADD COLUMN "notified_at" TIMESTAMP(3);

-- CreateTable: broadcast_campaigns
CREATE TABLE "broadcast_campaigns" (
    "id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'NEWS',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "target_url" TEXT NOT NULL DEFAULT '/feed',
    "image_url" TEXT,
    "audience" TEXT NOT NULL DEFAULT 'ALL_OPTED_IN',
    "recipient_count" INTEGER NOT NULL DEFAULT 0,
    "push_attempted_count" INTEGER NOT NULL DEFAULT 0,
    "push_sent_count" INTEGER NOT NULL DEFAULT 0,
    "push_failed_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "broadcast_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable: notifications
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "broadcast_id" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "target_url" TEXT NOT NULL DEFAULT '/feed',
    "image_url" TEXT,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable: push_devices
CREATE TABLE "push_devices" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "user_agent" TEXT,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "users_notify_promotions_last_active_at_idx" ON "users"("notify_promotions", "last_active_at");

CREATE INDEX "reminders_due_unnotified_idx"
    ON "reminders"("due_at")
    WHERE "completed_at" IS NULL AND "deleted_at" IS NULL AND "notified_at" IS NULL;

CREATE INDEX "broadcast_campaigns_created_at_id_idx" ON "broadcast_campaigns"("created_at" DESC, "id" DESC);

CREATE INDEX "notifications_user_id_created_at_id_idx" ON "notifications"("user_id", "created_at" DESC, "id" DESC);
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");
CREATE INDEX "notifications_broadcast_id_idx" ON "notifications"("broadcast_id");

CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");
CREATE INDEX "push_devices_user_id_idx" ON "push_devices"("user_id");

-- AddForeignKey
ALTER TABLE "broadcast_campaigns" ADD CONSTRAINT "broadcast_campaigns_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "broadcast_campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
