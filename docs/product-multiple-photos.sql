-- Run this in Supabase SQL Editor before deploying the frontend.
-- The existing image_url stays as the main-photo compatibility field.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS image_urls text[] NOT NULL DEFAULT ARRAY[]::text[];

UPDATE public.products
SET image_urls = ARRAY[image_url]
WHERE cardinality(image_urls) = 0
  AND image_url IS NOT NULL;

ALTER TABLE public.products
  DROP CONSTRAINT IF EXISTS products_image_urls_max_3;

ALTER TABLE public.products
  ADD CONSTRAINT products_image_urls_max_3
  CHECK (cardinality(image_urls) <= 3);
