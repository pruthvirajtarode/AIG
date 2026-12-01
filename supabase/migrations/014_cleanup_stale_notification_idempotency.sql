-- ============================================================
-- AIGMS — Migration 014: Clean up pre-launch stale notification
-- idempotency keys from deleted test orders (before 2026-11-26)
-- so newly created orders reusing ORD-10007+ always dispatch
-- WhatsApp & Email notifications cleanly.
-- ============================================================

DELETE FROM public.aigms_notifications
  WHERE created_at < '2026-11-26T00:00:00Z';
