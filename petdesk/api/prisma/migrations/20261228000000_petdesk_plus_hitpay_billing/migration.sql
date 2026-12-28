-- AlterTable
ALTER TABLE "users"
ADD COLUMN "plan_interval" TEXT,
ADD COLUMN "plan_expires_at" TIMESTAMP(3),
ADD COLUMN "plan_expiry_reminder_sent_for" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "users_plan_plan_expires_at_idx" ON "users"("plan", "plan_expires_at");

-- CreateTable
CREATE TABLE "subscription_orders" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "plan_code" TEXT NOT NULL DEFAULT 'PLUS',
    "interval" TEXT NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'MYR',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL DEFAULT 'HITPAY',
    "allowed_methods" TEXT[],
    "payment_method" TEXT,
    "hitpay_request_id" TEXT,
    "hitpay_payment_id" TEXT,
    "checkout_url" TEXT,
    "period_start_at" TIMESTAMP(3),
    "period_end_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "subscription_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "subscription_orders_hitpay_request_id_key" ON "subscription_orders"("hitpay_request_id");

-- CreateIndex
CREATE INDEX "subscription_orders_user_id_created_at_idx" ON "subscription_orders"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "subscription_orders_status_created_at_idx" ON "subscription_orders"("status", "created_at" DESC);

-- AddForeignKey
ALTER TABLE "subscription_orders" ADD CONSTRAINT "subscription_orders_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
