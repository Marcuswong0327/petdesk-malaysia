-- CreateTable: app_feedback
CREATE TABLE "app_feedback" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'IDEA',
    "message" TEXT NOT NULL,
    "screenshot_object_key" TEXT,
    "screenshot_url" TEXT,
    "page_path" TEXT,
    "locale" TEXT,
    "client_env" TEXT,
    "status" TEXT NOT NULL DEFAULT 'UNREAD',
    "read_at" TIMESTAMP(3),
    "archived_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_feedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "app_feedback_created_at_id_idx" ON "app_feedback"("created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "app_feedback_status_created_at_id_idx" ON "app_feedback"("status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "app_feedback_category_status_created_at_id_idx" ON "app_feedback"("category", "status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "app_feedback_user_id_created_at_idx" ON "app_feedback"("user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "app_feedback" ADD CONSTRAINT "app_feedback_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
