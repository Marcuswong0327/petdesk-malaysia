-- Populate default product photos for the 5 physical Shopee MY starter reward items
UPDATE "reward_items"
SET "image_url" = '/rewards/ciao-churu-4pack.jpg', "updated_at" = NOW()
WHERE "slug" = 'ciao-churu-4pack' AND "image_url" IS NULL;

UPDATE "reward_items"
SET "image_url" = '/rewards/dog-dental-chews.jpg', "updated_at" = NOW()
WHERE "slug" = 'dog-dental-chews' AND "image_url" IS NULL;

UPDATE "reward_items"
SET "image_url" = '/rewards/catnip-feather-toy.jpg', "updated_at" = NOW()
WHERE "slug" = 'catnip-feather-toy' AND "image_url" IS NULL;

UPDATE "reward_items"
SET "image_url" = '/rewards/pet-grooming-brush.jpg', "updated_at" = NOW()
WHERE "slug" = 'pet-grooming-brush' AND "image_url" IS NULL;

UPDATE "reward_items"
SET "image_url" = '/rewards/poop-bag-box.jpg', "updated_at" = NOW()
WHERE "slug" = 'poop-bag-box' AND "image_url" IS NULL;
