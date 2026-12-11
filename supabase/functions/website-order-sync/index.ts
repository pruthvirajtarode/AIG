// Supabase Edge Function: website-order-sync
// Secure webhook endpoint to receive verified Qurban & Aqiqah orders from Al Ihsan Group's main website.
// Authenticate requests using the `X-AIG-Webhook-Secret` header matched against `WEBSITE_SYNC_WEBHOOK_SECRET`.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-aig-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface WebsiteQurbanEntry {
  qurban_name_holder: string;
  delivery_portion?: 'full' | 'one_third' | 'two_thirds' | 'nil' | null;
}

interface WebsiteOrderPayload {
  order_ref: string;
  full_name: string;
  email: string;
  contact_number: string;
  programme: string;
  programme_country?: string;
  service_type?: 'qurban' | 'aqiqah' | 'nazar';
  payment_method?: 'paynow' | 'cash' | 'installment' | 'credit_card' | 'bank_transfer';
  payment_status?: 'pending' | 'verified';
  delivery_portion?: 'full' | 'one_third' | 'two_thirds' | 'nil' | null;
  delivery_address?: string | null;
  quantity?: number;
  total_amount: number;
  currency?: string;
  notes?: string;
  qurban_entries?: WebsiteQurbanEntry[];
}

serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const expectedSecret = Deno.env.get('WEBSITE_SYNC_WEBHOOK_SECRET') ?? '';
  const providedSecret = req.headers.get('x-aig-webhook-secret') ?? '';
  if (!expectedSecret || providedSecret !== expectedSecret) {
    return new Response(JSON.stringify({ ok: false, error: 'Unauthorized webhook secret' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let body: WebsiteOrderPayload;
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON payload' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const orderRef = (body.order_ref ?? '').trim().toUpperCase();
  const fullName = (body.full_name ?? '').trim();
  const email = (body.email ?? '').trim().toLowerCase();
  const contactNumber = (body.contact_number ?? '').trim();
  const programme = (body.programme ?? '').trim();

  if (!orderRef || !fullName || !email || !contactNumber || !programme) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'Missing required fields: order_ref, full_name, email, contact_number, programme',
      }),
      { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
    return new Response(JSON.stringify({ ok: false, error: 'Supabase environment not configured' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const admin = createClient(supabaseUrl, serviceKey);

  // Idempotency check: skip duplicate creation if order_ref already synced
  const { data: existing } = await admin
    .from('aigms_orders')
    .select('id, order_ref, status')
    .eq('order_ref', orderRef)
    .maybeSingle();

  if (existing) {
    return new Response(
      JSON.stringify({ ok: true, duplicate: true, order_ref: existing.order_ref, status: existing.status }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }

  const quantity = Math.max(1, Number(body.quantity ?? body.qurban_entries?.length ?? 1));
  const initialStatus = body.payment_status === 'verified' ? 'payment_verified' : 'pending_payment';

  const { data: inserted, error: insertError } = await admin
    .from('aigms_orders')
    .insert({
      order_ref: orderRef,
      participant: fullName,
      email,
      contact_number: contactNumber,
      programme,
      programme_country: body.programme_country ?? null,
      service_type: body.service_type ?? 'qurban',
      payment_method: body.payment_method ?? 'paynow',
      delivery_portion: body.delivery_portion ?? null,
      delivery_address: body.delivery_address ?? null,
      quantity,
      total_amount: Number(body.total_amount ?? 0),
      currency: body.currency ?? 'SGD',
      notes: body.notes ?? null,
      status: initialStatus,
    })
    .select('id, order_ref, status')
    .single();

  if (insertError) {
    return new Response(JSON.stringify({ ok: false, error: insertError.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(
    JSON.stringify({ ok: true, duplicate: false, order_ref: inserted.order_ref, status: inserted.status }),
    { status: 201, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
  );
});
