-- CreateTable
CREATE TABLE "vet_share_links" (
    "id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "label" TEXT,
    "range_days" INTEGER NOT NULL DEFAULT 30,
    "include_photos" BOOLEAN NOT NULL DEFAULT true,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "last_viewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vet_share_links_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "vet_share_links_token_key" ON "vet_share_links"("token");

-- CreateIndex
CREATE INDEX "vet_share_links_pet_id_created_at_idx" ON "vet_share_links"("pet_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "vet_share_links_expires_at_idx" ON "vet_share_links"("expires_at");

-- AddForeignKey
ALTER TABLE "vet_share_links" ADD CONSTRAINT "vet_share_links_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vet_share_links" ADD CONSTRAINT "vet_share_links_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
