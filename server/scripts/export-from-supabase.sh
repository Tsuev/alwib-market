#!/usr/bin/env bash
# Dumps the legacy Supabase data into /var/lib/alwib-api/supabase-export.json and
# copies the storage bucket to /var/lib/alwib-api/uploads.
# Run on ru-vpn-hub (needs sudo), then feed the JSON to migrate-from-supabase.js.
set -euo pipefail

DB_CONTAINER=${DB_CONTAINER:-supabase-db}
OUT_DIR=${OUT_DIR:-/var/lib/alwib-api}
STORAGE_DIR=${STORAGE_DIR:-/opt/supabase/docker/volumes/storage/stub/stub/Alwib-store}
UPLOADS_DIR=${UPLOADS_DIR:-/var/lib/alwib-api/uploads}

sudo mkdir -p "$OUT_DIR" "$UPLOADS_DIR"

echo "[export] dumping database to $OUT_DIR/supabase-export.json"
sudo docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -tA -c "
select json_build_object(
  'users', (select coalesce(json_agg(t), '[]'::json) from (
    select id, email, encrypted_password, email_confirmed_at, created_at, last_sign_in_at
    from auth.users
  ) t),
  'stores', (select coalesce(json_agg(t), '[]'::json) from (
    select id, user_id, name, slug, description, logo_url, banner_url, theme, whatsapp, telegram,
           plan, subscription_status, subscription_started_at, subscription_expires_at, views, created_at
    from public.stores
  ) t),
  'products', (select coalesce(json_agg(t), '[]'::json) from (
    select id, store_id, name, description, tags, image_url, image_urls, price, discount, sale_price, views, created_at
    from public.products
  ) t),
  'store_tags', (select coalesce(json_agg(t), '[]'::json) from (
    select id, store_id, name, normalized_name, created_at from public.store_tags
  ) t),
  'store_subscriptions_private', (select coalesce(json_agg(t), '[]'::json) from (
    select * from public.store_subscriptions_private
  ) t),
  'subscription_payments', (select coalesce(json_agg(t), '[]'::json) from (
    select * from public.subscription_payments
  ) t)
);
" | sudo tee "$OUT_DIR/supabase-export.json" >/dev/null

sudo chmod 600 "$OUT_DIR/supabase-export.json"

echo "[export] copying storage bucket to $UPLOADS_DIR"
if [ -d "$STORAGE_DIR" ]; then
  # S3 file backend stores every object as <key>/<version-uuid>, so flatten
  # <userId>/<fileName>/<version> into <uploads>/<userId>/<fileName>.
  sudo find "$STORAGE_DIR" -mindepth 3 -maxdepth 3 -type f -print0 |
    while IFS= read -r -d '' object; do
      rel=${object#"$STORAGE_DIR"/}
      version=${rel##*/}
      key=${rel%/*}
      user=${key%%/*}
      name=${key#*/}
      sudo mkdir -p "$UPLOADS_DIR/$user"
      sudo cp -a "$object" "$UPLOADS_DIR/$user/$name"
    done
else
  echo "[export] storage dir $STORAGE_DIR not found, skipping files" >&2
fi

echo "[export] files: $(sudo find "$UPLOADS_DIR" -type f | wc -l)"
echo "[export] done"
