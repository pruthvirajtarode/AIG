// Supabase Edge Function: website-order-sync
// Secure server-to-server webhook receiving payment-verified Qurban & Aqiqah orders
// from Al Ihsan Group's main website (alihsangroupsg.com / Ethertronix Solutions).
//
// Authentication (supports HMAC-SHA256 signature OR shared secret header):
//   Preferred:
//     X-AIG-Timestamp: <unix epoch seconds>
//     X-AIG-Signature: sha256=<HMAC_SHA256(secret, `${timestamp}.${rawBody}`)>
//   Also accepted (simple server-to-server mode):
//     X-AIG-Webhook-Secret: <WEBSITE_SYNC_WEBHOOK_SECRET>
//
// Environment Secrets (Supabase Edge Function Secrets):
//   WEBSITE_SYNC_WEBHOOK_SECRET   (required)
//   WEBSITE_PROGRAMME_UUID_MAP    (optional JSON map: { "<source_uuid>": "prog-au-sg-lamb", ... })

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-aig-webhook-secret, x-aig-signature, x-aig-timestamp',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface WebsiteQurbanEntry {
  qurban_name_holder: string;
  delivery_portion?: 'full' | 'one_third' | 'two_thirds' | 'nil' | null;
}

interface WebsiteOrderPayload {
  order_ref: string;
  source_order_id?: string;
  full_name: string;
  email: string;
  contact_number: string;
  programme: string;
  programme_uuid?: string | null;
  programme_country?: string | null;
  service_type?: 'qurban' | 'aqiqah' | 'nazar' | null;
  payment_method?: 'paynow' | 'cash' | 'installment' | 'credit_card' | 'bank_transfer';
  payment_status?: 'pending' | 'verified';
  payment_reference?: string | null;
  payment_verified_at?: string | null;
  delivery_portion?: 'full' | 'one_third' | 'two_thirds' | 'nil' | null;
  delivery_address?: string | null;
  quantity?: number;
  total_amount: number;
  currency?: string;
  notes?: string | null;
  qurban_entries?: WebsiteQurbanEntry[];
}

interface MappedProgramme {
  programme_id: string;
  programme_name: string;
  country: string;
  animal_type: 'lamb' | 'sheep' | 'cow' | 'goat';
  service_type: 'qurban' | 'aqiqah';
  unit_price_sgd: number;
  is_breeding: boolean;
}

function normaliseKey(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212\uFE58\uFE63\uFF0D]/g, '-')
    .replace(/\s*-\s*/g, ' - ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalisePhone(raw?: string | null): string {
  return (raw ?? '').replace(/\D+/g, '');
}

function normaliseName(raw?: string | null): string {
  return (raw ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function splitFullName(full: string): { first_name: string; last_name: string } {
  const cleaned = full.trim().replace(/\s+/g, ' ');
  const parts = cleaned.split(' ');
  return {
    first_name: parts[0] || cleaned,
    last_name: parts.slice(1).join(' '),
  };
}

function animalCodeForOrder(orderRef: string, index: number): string {
  const numMatch = orderRef.match(/(\d+)/);
  const base = numMatch ? numMatch[1] : orderRef.replace(/[^A-Z0-9]/gi, '').toUpperCase();
  return `ANM-${base}-${String(index + 1).padStart(2, '0')}`;
}

const CATALOG: Array<{ aliases: string[]; mapped: MappedProgramme }> = [
  { aliases: ['australia to singapore - lamb', 'prog-au-sg-lamb'], mapped: { programme_id: 'prog-au-sg-lamb', programme_name: 'Australia to Singapore - Lamb', country: 'Australia', animal_type: 'lamb', service_type: 'qurban', unit_price_sgd: 345, is_breeding: false } },
  { aliases: ['australia to singapore - sheep', 'prog-au-sg-sheep'], mapped: { programme_id: 'prog-au-sg-sheep', programme_name: 'Australia to Singapore - Sheep', country: 'Australia', animal_type: 'sheep', service_type: 'qurban', unit_price_sgd: 330, is_breeding: false } },
  { aliases: ['australia to singapore - cattle (1/7)', 'prog-au-sg-cattle'], mapped: { programme_id: 'prog-au-sg-cattle', programme_name: 'Australia to Singapore - Cattle (1/7)', country: 'Australia', animal_type: 'cow', service_type: 'qurban', unit_price_sgd: 330, is_breeding: false } },
  { aliases: ['australia to palestine - lamb', 'prog-au-ps-lamb'], mapped: { programme_id: 'prog-au-ps-lamb', programme_name: 'Australia to Palestine - Lamb', country: 'Palestine', animal_type: 'lamb', service_type: 'qurban', unit_price_sgd: 355, is_breeding: false } },
  { aliases: ['australia to palestine - sheep', 'prog-au-ps-sheep'], mapped: { programme_id: 'prog-au-ps-sheep', programme_name: 'Australia to Palestine - Sheep', country: 'Palestine', animal_type: 'sheep', service_type: 'qurban', unit_price_sgd: 335, is_breeding: false } },
  { aliases: ['australia to palestine - cattle (1/7)', 'prog-au-ps-cattle'], mapped: { programme_id: 'prog-au-ps-cattle', programme_name: 'Australia to Palestine - Cattle (1/7)', country: 'Palestine', animal_type: 'cow', service_type: 'qurban', unit_price_sgd: 330, is_breeding: false } },
  { aliases: ['yemen/tarim - goat (m)', 'yemen - goat (m)', 'prog-ye-goat-m'], mapped: { programme_id: 'prog-ye-goat-m', programme_name: 'Yemen/Tarim - Goat (M)', country: 'Yemen', animal_type: 'goat', service_type: 'qurban', unit_price_sgd: 265, is_breeding: false } },
  { aliases: ['yemen/tarim - goat (l)', 'yemen - goat (l)', 'prog-ye-goat-l'], mapped: { programme_id: 'prog-ye-goat-l', programme_name: 'Yemen/Tarim - Goat (L)', country: 'Yemen', animal_type: 'goat', service_type: 'qurban', unit_price_sgd: 300, is_breeding: false } },
  { aliases: ['indonesia - goat (xl)', 'prog-id-goat-xl'], mapped: { programme_id: 'prog-id-goat-xl', programme_name: 'Indonesia - Goat (XL)', country: 'Indonesia', animal_type: 'goat', service_type: 'qurban', unit_price_sgd: 290, is_breeding: false } },
  { aliases: ['indonesia - breeding programme', 'prog-id-breeding'], mapped: { programme_id: 'prog-id-breeding', programme_name: 'Indonesia - Breeding Programme', country: 'Indonesia', animal_type: 'goat', service_type: 'qurban', unit_price_sgd: 360, is_breeding: true } },
  { aliases: ['uganda - sheep', 'prog-ug-sheep'], mapped: { programme_id: 'prog-ug-sheep', programme_name: 'Uganda - Sheep', country: 'Uganda', animal_type: 'sheep', service_type: 'qurban', unit_price_sgd: 165, is_breeding: false } },
  { aliases: ['uganda - goat', 'prog-ug-goat'], mapped: { programme_id: 'prog-ug-goat', programme_name: 'Uganda - Goat', country: 'Uganda', animal_type: 'goat', service_type: 'qurban', unit_price_sgd: 165, is_breeding: false } },
  // Aqiqah programmes from alihsangroupsg.com
  { aliases: ['aqiqah sheep - australia to palestine', 'aqiqah-au-ps-sheep'], mapped: { programme_id: 'prog-au-ps-sheep', programme_name: 'Australia to Palestine - Sheep', country: 'Palestine', animal_type: 'sheep', service_type: 'aqiqah', unit_price_sgd: 335, is_breeding: false } },
  { aliases: ['aqiqah goat - yemen', 'aqiqah goat - yemen/tarim', 'aqiqah-ye-goat'], mapped: { programme_id: 'prog-ye-goat-m', programme_name: 'Yemen/Tarim - Goat (M)', country: 'Yemen', animal_type: 'goat', service_type: 'aqiqah', unit_price_sgd: 265, is_breeding: false } },
  { aliases: ['aqiqah goat - africa', 'aqiqah goat - uganda', 'aqiqah-ug-goat'], mapped: { programme_id: 'prog-ug-goat', programme_name: 'Uganda - Goat', country: 'Uganda', animal_type: 'goat', service_type: 'aqiqah', unit_price_sgd: 165, is_breeding: false } },
  { aliases: ['aqiqah goat - indonesia', 'aqiqah-id-goat'], mapped: { programme_id: 'prog-id-goat-xl', programme_name: 'Indonesia - Goat (XL)', country: 'Indonesia', animal_type: 'goat', service_type: 'aqiqah', unit_price_sgd: 200, is_breeding: false } },
  { aliases: ['aqiqah sheep - australia to singapore', 'aqiqah-au-sg-sheep'], mapped: { programme_id: 'prog-au-sg-sheep', programme_name: 'Australia to Singapore - Sheep', country: 'Australia', animal_type: 'sheep', service_type: 'aqiqah', unit_price_sgd: 330, is_breeding: false } },
];

function resolveProgramme(
  rawName: string,
  uuid?: string | null,
  explicitServiceType?: 'qurban' | 'aqiqah' | 'nazar' | null,
): MappedProgramme | null {
  let uuidMap: Record<string, string> = {};
  try {
    const rawMap = Deno.env.get('WEBSITE_PROGRAMME_UUID_MAP');
    if (rawMap) uuidMap = JSON.parse(rawMap);
  } catch {
    uuidMap = {};
  }
  const mappedCode = uuid ? uuidMap[uuid.trim().toLowerCase()] : undefined;
  const candidates = [mappedCode, rawName].filter(Boolean) as string[];
  for (const c of candidates) {
    const key = normaliseKey(c);
    for (const item of CATALOG) {
      if (item.aliases.some(alias => normaliseKey(alias) === key)) {
        return {
          ...item.mapped,
          service_type:
            explicitServiceType === 'aqiqah'
              ? 'aqiqah'
              : explicitServiceType === 'qurban' && !key.startsWith('aqiqah')
                ? 'qurban'
                : item.mapped.service_type,
        };
      }
    }
  }
  return null;
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function computeHmacSha256(secret: string, input: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(input));
  return 'sha256=' + Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function authenticateWebhook(req: Request, rawBody: string, secret: string): Promise<{ ok: boolean; error?: string }> {
  if (!secret) return { ok: false, error: 'Webhook secret not configured on server' };

  const providedSig = (req.headers.get('x-aig-signature') ?? '').trim();
  const providedTs = (req.headers.get('x-aig-timestamp') ?? '').trim();
  if (providedSig) {
    if (providedTs) {
      const tsNum = Number(providedTs);
      const nowSec = Math.floor(Date.now() / 1000);
      if (!Number.isFinite(tsNum) || Math.abs(nowSec - tsNum) > 300) {
        return { ok: false, error: 'Webhook timestamp expired or invalid (must be within 5 minutes)' };
      }
    }
    const signingInput = providedTs ? `${providedTs}.${rawBody}` : rawBody;
    const expectedSig = await computeHmacSha256(secret, signingInput);
    if (!constantTimeEqual(providedSig.toLowerCase(), expectedSig.toLowerCase())) {
      return { ok: false, error: 'Invalid HMAC-SHA256 signature' };
    }
    return { ok: true };
  }

  const providedSecret = (req.headers.get('x-aig-webhook-secret') ?? '').trim();
  if (providedSecret && constantTimeEqual(providedSecret, secret)) {
    return { ok: true };
  }

  return { ok: false, error: 'Missing or invalid webhook authentication header' };
}

function jsonResp(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

serve(async req => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResp({ ok: false, error: 'Method not allowed' }, 405);
  }

  const rawBody = await req.text();
  const expectedSecret = Deno.env.get('WEBSITE_SYNC_WEBHOOK_SECRET') ?? '';
  const auth = await authenticateWebhook(req, rawBody, expectedSecret);
  if (!auth.ok) {
    return jsonResp({ ok: false, error: auth.error ?? 'Unauthorized' }, 401);
  }

  let body: WebsiteOrderPayload;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResp({ ok: false, error: 'Invalid JSON payload' }, 400);
  }

  const orderRef = (body.order_ref ?? '').trim().toUpperCase();
  const fullName = (body.full_name ?? '').trim();
  const email = (body.email ?? '').trim().toLowerCase();
  const contactNumber = (body.contact_number ?? '').trim();
  const rawProgramme = (body.programme ?? '').trim();

  if (!orderRef || !fullName || !email || !contactNumber || !rawProgramme) {
    return jsonResp(
      {
        ok: false,
        error: 'Missing required fields: order_ref, full_name, email, contact_number, programme',
      },
      400,
    );
  }

  const mapped = resolveProgramme(rawProgramme, body.programme_uuid, body.service_type);
  const canonicalProgramme = mapped?.programme_name ?? rawProgramme;
  const canonicalProgId = mapped?.programme_id ?? null;
  const canonicalCountry = mapped?.country ?? (body.programme_country?.trim() || 'Singapore');
  const canonicalServiceType = mapped?.service_type ?? body.service_type ?? 'qurban';
  const canonicalAnimalType = mapped?.animal_type ?? 'sheep';

  const isAuSg = /australia\s+to\s+singapore/i.test(canonicalProgramme);
  const isAuPalLambSheep = /australia\s+to\s+palestine/i.test(canonicalProgramme) && /\b(lamb|sheep)\b/i.test(canonicalProgramme);

  const rawEntries: WebsiteQurbanEntry[] =
    Array.isArray(body.qurban_entries) && body.qurban_entries.length > 0
      ? body.qurban_entries
      : Array.from({ length: Math.max(1, Number(body.quantity ?? 1)) }, () => ({
          qurban_name_holder: fullName,
          delivery_portion: body.delivery_portion ?? null,
        }));

  const quantity = rawEntries.length;
  const normalizedPortions = rawEntries.map(e => {
    const p = (e.delivery_portion ?? body.delivery_portion ?? '').trim().toLowerCase();
    if (isAuSg) return (['full', 'one_third', 'two_thirds', 'nil'].includes(p) ? p : 'full');
    if (isAuPalLambSheep) return (['one_third', 'two_thirds', 'nil'].includes(p) ? p : 'nil');
    return null;
  });

  const needsSgAddress =
    (isAuSg && normalizedPortions.some(p => p !== 'nil')) ||
    (isAuPalLambSheep && normalizedPortions.some(p => p === 'one_third' || p === 'two_thirds'));

  if (needsSgAddress && !body.delivery_address?.trim()) {
    return jsonResp(
      {
        ok: false,
        error: 'delivery_address (Singapore) is required when SG delivery portion is selected.',
      },
      400,
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!supabaseUrl || !serviceKey) {
    return jsonResp({ ok: false, error: 'Supabase environment not configured' }, 500);
  }

  const admin = createClient(supabaseUrl, serviceKey);

  // Idempotency check by order_ref
  const { data: existingOrder } = await admin
    .from('aigms_orders')
    .select('id, order_ref, status')
    .eq('order_ref', orderRef)
    .maybeSingle();

  if (existingOrder) {
    return jsonResp(
      {
        ok: true,
        duplicate: true,
        order_id: existingOrder.id,
        order_ref: existingOrder.order_ref,
        status: existingOrder.status,
      },
      200,
    );
  }

  const now = new Date().toISOString();

  // Order-unique participant portal rule:
  // If email + phone match an existing participant with a DIFFERENT order name, do NOT auto-create a portal; log an exception.
  const { data: allParticipants } = await admin
    .from('aigms_participants')
    .select('id, first_name, last_name, email, phone');

  const normEmail = email;
  const normPhone = normalisePhone(contactNumber);
  const normOrderName = normaliseName(fullName);

  const exactPart = (allParticipants ?? []).find(p => {
    const pName = normaliseName(`${p.first_name ?? ''} ${p.last_name ?? ''}`);
    return (
      pName === normOrderName &&
      (p.email ?? '').trim().toLowerCase() === normEmail &&
      normalisePhone(p.phone) === normPhone
    );
  });

  const sharedContactDifferentName = !exactPart
    ? (allParticipants ?? []).find(p =>
        (p.email ?? '').trim().toLowerCase() === normEmail &&
        normalisePhone(p.phone) === normPhone,
      )
    : undefined;

  let participantId: string | null = exactPart?.id ?? sharedContactDifferentName?.id ?? null;
  let participantExceptionRaised = false;

  if (!exactPart && !sharedContactDifferentName) {
    const split = splitFullName(fullName);
    const newPartId = crypto.randomUUID();
    const partRef = `PRT-${new Date().getFullYear()}-${String((allParticipants?.length ?? 0) + 1).padStart(3, '0')}`;
    const { error: partErr } = await admin.from('aigms_participants').insert({
      id: newPartId,
      participant_ref: partRef,
      first_name: split.first_name,
      last_name: split.last_name,
      email,
      phone: contactNumber,
      country: 'Singapore',
      ic_number: '',
      orders_count: 1,
      total_spent: Number(body.total_amount ?? 0),
      is_active: true,
      portal_access: true,
      created_at: now,
    });
    if (!partErr) participantId = newPartId;
  } else if (sharedContactDifferentName) {
    participantExceptionRaised = true;
    const existingName = `${sharedContactDifferentName.first_name ?? ''} ${sharedContactDifferentName.last_name ?? ''}`.trim();
    await admin.from('aigms_exceptions').insert({
      id: crypto.randomUUID(),
      severity: 'high',
      status: 'open',
      category: 'Participant',
      title: `Participant review required for ${orderRef} (${fullName})`,
      description: `Website order ${orderRef} matches existing email (${email}) and contact (${contactNumber}) under "${existingName}", with order name "${fullName}". No new participant portal auto-created; admin review required.`,
      related_entity: 'order',
      related_entity_id: orderRef,
      created_at: now,
    });
  }

  // Triggered on admin payment confirmation -> defaults to 'verified' / 'animal_allocated'
  const isVerified = (body.payment_status ?? 'verified') === 'verified';
  const orderStatus = isVerified ? 'animal_allocated' : 'pending_payment';
  const orderId = crypto.randomUUID();
  const totalAmount = Number(body.total_amount ?? (mapped ? mapped.unit_price_sgd * quantity : 0));

  const extraNote = [
    body.notes?.trim(),
    body.source_order_id ? `Website ID: ${body.source_order_id}` : null,
    body.programme_uuid ? `Website Programme UUID: ${body.programme_uuid}` : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const { error: orderErr } = await admin.from('aigms_orders').insert({
    id: orderId,
    order_ref: orderRef,
    participant: fullName,
    participant_id: participantId,
    contact_number: contactNumber,
    email,
    programme: canonicalProgramme,
    programme_id: canonicalProgId,
    programme_country: canonicalCountry,
    service_type: canonicalServiceType,
    payment_method: body.payment_method ?? 'paynow',
    delivery_portion: normalizedPortions[0] ?? null,
    delivery_address: needsSgAddress ? (body.delivery_address?.trim() || null) : null,
    quantity,
    total_amount: totalAmount,
    currency: body.currency ?? 'SGD',
    status: orderStatus,
    notes: extraNote || null,
    created_at: now,
  });

  if (orderErr) {
    return jsonResp({ ok: false, error: orderErr.message }, 500);
  }

  // Create linked payment record
  const payRef = body.payment_reference?.trim() || `PAY-${orderRef}`;
  await admin.from('aigms_payments').insert({
    id: crypto.randomUUID(),
    payment_ref: payRef,
    order_ref: orderRef,
    participant: fullName,
    amount: totalAmount,
    currency: body.currency ?? 'SGD',
    method: body.payment_method ?? 'paynow',
    status: isVerified ? 'verified' : 'pending',
    submitted_at: now,
    verified_at: isVerified ? (body.payment_verified_at || now) : null,
    notes: 'Synced from alihsangroupsg.com',
    created_at: now,
  });

  // Allocate 1..N linked animals
  const animalCodes: string[] = [];
  const animalRows = rawEntries.map((entry, idx) => {
    const code = animalCodeForOrder(orderRef, idx);
    animalCodes.push(code);
    return {
      id: crypto.randomUUID(),
      animal_ref: code,
      animal_code: code,
      animal_type: canonicalAnimalType,
      breed: canonicalAnimalType.charAt(0).toUpperCase() + canonicalAnimalType.slice(1),
      gender: 'male',
      status: mapped?.is_breeding ? 'reserved' : 'allocated',
      current_weight_kg: 0,
      min_weight_kg: canonicalAnimalType === 'cow' ? 350 : 25,
      location: canonicalCountry,
      supplier: `${canonicalCountry} Farm Partner`,
      tag_number: code,
      order_ref: orderRef,
      qurban_name_holder: (entry.qurban_name_holder || fullName).trim(),
      programme: canonicalProgramme,
      service_type: canonicalServiceType,
      created_at: now,
    };
  });

  if (animalRows.length > 0) {
    await admin.from('aigms_animals').insert(animalRows);
  }

  // Audit log entry
  await admin.from('aigms_audit_logs').insert({
    id: crypto.randomUUID(),
    actor_email: 'webhook@alihsangroupsg.com',
    actor_role: 'operations_admin',
    action: 'order.synced_from_website',
    entity: 'order',
    entity_id: orderRef,
    description: `Order ${orderRef} (${canonicalProgramme} · ${canonicalServiceType}) synced from alihsangroupsg.com with ${quantity} animal(s).`,
    created_at: now,
  });

  return jsonResp(
    {
      ok: true,
      duplicate: false,
      order_id: orderId,
      order_ref: orderRef,
      status: orderStatus,
      mapped_programme: canonicalProgramme,
      mapped_programme_id: canonicalProgId,
      service_type: canonicalServiceType,
      animal_codes: animalCodes,
      participant_exception_flagged: participantExceptionRaised,
    },
    201,
  );
});
