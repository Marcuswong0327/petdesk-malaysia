-- CreateTable
CREATE TABLE "gallery_photos" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "month_key" TEXT NOT NULL,
    "taken_at" TIMESTAMP(3) NOT NULL,
    "object_key" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "caption" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gallery_photos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "gallery_photos_user_id_pet_id_taken_at_id_idx" ON "gallery_photos"("user_id", "pet_id", "taken_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "gallery_photos_user_id_pet_id_month_key_idx" ON "gallery_photos"("user_id", "pet_id", "month_key");

-- AddForeignKey
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_photos_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gallery_photos" ADD CONSTRAINT "gallery_photos_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
