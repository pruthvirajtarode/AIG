-- ============================================================
-- AIGMS — Migration 013: Add delivery_address & animal photo_url
-- Ensures Supabase flat tables match AppOrder.delivery_address
-- (Australia to Singapore delivery address) and AppAnimal.photo_url
-- (Indonesia live farm animal photo on completion).
-- ============================================================

ALTER TABLE IF EXISTS public.aigms_orders
  ADD COLUMN IF NOT EXISTS delivery_address TEXT;

ALTER TABLE IF EXISTS public.aigms_animals
  ADD COLUMN IF NOT EXISTS photo_url TEXT;

-- Clean up any orphaned child records whose parent order failed to upsert
DELETE FROM public.aigms_payments
  WHERE order_ref = 'ORD-10006'
    AND NOT EXISTS (SELECT 1 FROM public.aigms_orders WHERE order_ref = 'ORD-10006');

DELETE FROM public.aigms_certificates
  WHERE order_ref = 'ORD-10006'
    AND NOT EXISTS (SELECT 1 FROM public.aigms_orders WHERE order_ref = 'ORD-10006');

-- Reload PostgREST schema cache so new columns are immediately queryable
NOTIFY pgrst, 'reload schema';
