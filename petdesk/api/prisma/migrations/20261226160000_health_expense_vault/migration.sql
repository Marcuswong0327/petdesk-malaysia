-- CreateTable
CREATE TABLE "pet_health_records" (
    "id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "record_type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "provider_name" TEXT,
    "reference_no" TEXT,
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "note" TEXT,
    "attachment_object_key" TEXT,
    "attachment_url" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pet_health_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pet_expenses" (
    "id" TEXT NOT NULL,
    "pet_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "spent_at" TIMESTAMP(3) NOT NULL,
    "vendor_name" TEXT,
    "note" TEXT,
    "receipt_object_key" TEXT,
    "receipt_url" TEXT,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pet_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pet_health_records_pet_id_recorded_at_id_idx" ON "pet_health_records"("pet_id", "recorded_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "pet_health_records_user_id_recorded_at_idx" ON "pet_health_records"("user_id", "recorded_at" DESC);

-- CreateIndex
CREATE INDEX "pet_expenses_pet_id_spent_at_id_idx" ON "pet_expenses"("pet_id", "spent_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "pet_expenses_user_id_spent_at_idx" ON "pet_expenses"("user_id", "spent_at" DESC);

-- AddForeignKey
ALTER TABLE "pet_health_records" ADD CONSTRAINT "pet_health_records_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_health_records" ADD CONSTRAINT "pet_health_records_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_expenses" ADD CONSTRAINT "pet_expenses_pet_id_fkey" FOREIGN KEY ("pet_id") REFERENCES "pets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pet_expenses" ADD CONSTRAINT "pet_expenses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
