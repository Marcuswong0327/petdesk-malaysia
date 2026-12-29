-- CreateTable
CREATE TABLE "plus_payment_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "interval" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "receipt_object_key" TEXT NOT NULL,
    "receipt_url" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "admin_note" TEXT,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "plus_payment_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "plus_payment_requests_status_created_at_id_idx" ON "plus_payment_requests"("status", "created_at" DESC, "id" DESC);

-- CreateIndex
CREATE INDEX "plus_payment_requests_user_id_created_at_idx" ON "plus_payment_requests"("user_id", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "plus_payment_requests" ADD CONSTRAINT "plus_payment_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
