-- AlterTable: user rewards points balance and Malaysia-timezone streak counters
ALTER TABLE "users"
ADD COLUMN "points_balance" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "current_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "longest_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "last_streak_date" TEXT;

-- CreateTable: append-only idempotent points ledger
CREATE TABLE "point_ledger" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "delta" INTEGER NOT NULL,
    "type" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "point_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable: historical push token sightings for shared-device soft fraud flags
CREATE TABLE "push_device_sightings" (
    "id" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "platform" TEXT NOT NULL DEFAULT 'web',
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_device_sightings_pkey" PRIMARY KEY ("id")
);

-- CreateTable: rewards catalog items (Shopee MY pet gifts & Touch 'n Go e-Voucher)
CREATE TABLE "reward_items" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'UNIVERSAL',
    "image_url" TEXT,
    "points_cost" INTEGER NOT NULL,
    "monthly_cap" INTEGER NOT NULL DEFAULT 5,
    "stock_remaining" INTEGER NOT NULL DEFAULT 5,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "shopee_reference_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable: reward redemption records linked to WhatsApp manual fulfillment
CREATE TABLE "reward_redemptions" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reward_item_id" TEXT NOT NULL,
    "points_spent" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "tracking_number" TEXT,
    "admin_note" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_redemptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "point_ledger_idempotency_key_key" ON "point_ledger"("idempotency_key");
CREATE INDEX "point_ledger_user_id_created_at_id_idx" ON "point_ledger"("user_id", "created_at" DESC, "id" DESC);

CREATE UNIQUE INDEX "push_device_sightings_token_user_id_key" ON "push_device_sightings"("token", "user_id");
CREATE INDEX "push_device_sightings_token_idx" ON "push_device_sightings"("token");
CREATE INDEX "push_device_sightings_user_id_idx" ON "push_device_sightings"("user_id");

CREATE UNIQUE INDEX "reward_items_slug_key" ON "reward_items"("slug");
CREATE INDEX "reward_items_is_active_sort_order_idx" ON "reward_items"("is_active", "sort_order");

CREATE UNIQUE INDEX "reward_redemptions_code_key" ON "reward_redemptions"("code");
CREATE INDEX "reward_redemptions_user_id_created_at_id_idx" ON "reward_redemptions"("user_id", "created_at" DESC, "id" DESC);
CREATE INDEX "reward_redemptions_status_created_at_id_idx" ON "reward_redemptions"("status", "created_at" DESC, "id" DESC);

-- AddForeignKey
ALTER TABLE "point_ledger"
ADD CONSTRAINT "point_ledger_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "push_device_sightings"
ADD CONSTRAINT "push_device_sightings_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reward_redemptions"
ADD CONSTRAINT "reward_redemptions_user_id_fkey"
FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "reward_redemptions"
ADD CONSTRAINT "reward_redemptions_reward_item_id_fkey"
FOREIGN KEY ("reward_item_id") REFERENCES "reward_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Backfill historical push device sightings from currently registered push_devices
INSERT INTO "push_device_sightings" ("id", "token", "user_id", "platform", "first_seen_at", "last_seen_at")
SELECT
    'pds_' || md5("token" || ':' || "user_id"),
    "token",
    "user_id",
    "platform",
    "created_at",
    "last_seen_at"
FROM "push_devices"
ON CONFLICT ("token", "user_id") DO NOTHING;

-- Seed 6 starter Shopee MY pet gifts & RM 15 Touch 'n Go e-Voucher idempotently
INSERT INTO "reward_items" (
    "id", "slug", "title", "description", "category", "points_cost", "monthly_cap", "stock_remaining", "is_active", "sort_order"
) VALUES
    (
        'rwd_ciao_churu_4pack',
        'ciao-churu-4pack',
        'Ciao Churu Cat Treats (4-Pack)',
        'Japan''s favourite creamy lickable cat puree sticks — delivered straight from Shopee Malaysia.',
        'CAT',
        700,
        8,
        8,
        true,
        1
    ),
    (
        'rwd_dog_dental_chews',
        'dog-dental-chews',
        'Dog Dental Chew Sticks (90-100g)',
        'Tasty daily dental chew pack to keep your pup''s teeth clean and breath fresh — shipped via Shopee Malaysia.',
        'DOG',
        800,
        6,
        6,
        true,
        2
    ),
    (
        'rwd_catnip_feather_toy',
        'catnip-feather-toy',
        'Interactive Catnip Feather Toy',
        'Lightweight teaser wand / catnip play toy to keep indoor cats active and happy — shipped via Shopee Malaysia.',
        'CAT',
        800,
        6,
        6,
        true,
        3
    ),
    (
        'rwd_pet_grooming_brush',
        'pet-grooming-brush',
        'Pet Grooming Brush or Cute Bandana',
        'Choice of a gentle deshedding grooming brush or adorable pet bandana (for dogs & cats) — shipped via Shopee Malaysia.',
        'UNIVERSAL',
        900,
        5,
        5,
        true,
        4
    ),
    (
        'rwd_poop_bag_box',
        'poop-bag-box',
        'Poop Bag Value Box + Dispenser (120+ pcs)',
        'Extra-thick leak-proof biodegradable waste bags with clip-on walk dispenser — shipped via Shopee Malaysia.',
        'DOG',
        1000,
        5,
        5,
        true,
        5
    ),
    (
        'rwd_rm15_tng_evoucher',
        'rm15-tng-evoucher',
        'RM 15 Touch ''n Go e-Voucher',
        'Instant RM 15 Touch ''n Go eWallet reload PIN sent via WhatsApp — ideal for any pet parent nationwide (incl. Sabah & Sarawak).',
        'UNIVERSAL',
        1000,
        5,
        5,
        true,
        6
    )
ON CONFLICT ("slug") DO NOTHING;
