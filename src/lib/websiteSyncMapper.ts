/**
 * websiteSyncMapper.ts
 *
 * Canonical mapping and validation rules for orders synced via webhook
 * from Al Ihsan Group's public website (alihsangroupsg.com) into AIGSuite.
 * Supports all 11 Qurban 1447H programmes, Indonesia Breeding Programme,
 * and all 5 Aqiqah programmes from Ethertronix's production database.
 */

export interface MappedWebsiteProgramme {
  programme_id: string;
  programme_name: string;
  country: string;
  animal_type: 'lamb' | 'sheep' | 'cow' | 'goat';
  service_type: 'qurban' | 'aqiqah';
  unit_price_sgd: number;
  animals_per_share: number;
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

export const WEBSITE_PROGRAMME_CATALOG: ReadonlyArray<{
  aliases: string[];
  mapped: MappedWebsiteProgramme;
}> = [
  // ── Qurban Programmes (11 + Breeding) ──
  {
    aliases: ['australia to singapore - lamb', 'prog-au-sg-lamb'],
    mapped: {
      programme_id: 'prog-au-sg-lamb',
      programme_name: 'Australia to Singapore - Lamb',
      country: 'Australia',
      animal_type: 'lamb',
      service_type: 'qurban',
      unit_price_sgd: 345,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['australia to singapore - sheep', 'prog-au-sg-sheep'],
    mapped: {
      programme_id: 'prog-au-sg-sheep',
      programme_name: 'Australia to Singapore - Sheep',
      country: 'Australia',
      animal_type: 'sheep',
      service_type: 'qurban',
      unit_price_sgd: 330,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['australia to singapore - cattle (1/7)', 'prog-au-sg-cattle'],
    mapped: {
      programme_id: 'prog-au-sg-cattle',
      programme_name: 'Australia to Singapore - Cattle (1/7)',
      country: 'Australia',
      animal_type: 'cow',
      service_type: 'qurban',
      unit_price_sgd: 330,
      animals_per_share: 7,
      is_breeding: false,
    },
  },
  {
    aliases: ['australia to palestine - lamb', 'prog-au-ps-lamb'],
    mapped: {
      programme_id: 'prog-au-ps-lamb',
      programme_name: 'Australia to Palestine - Lamb',
      country: 'Palestine',
      animal_type: 'lamb',
      service_type: 'qurban',
      unit_price_sgd: 355,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['australia to palestine - sheep', 'prog-au-ps-sheep'],
    mapped: {
      programme_id: 'prog-au-ps-sheep',
      programme_name: 'Australia to Palestine - Sheep',
      country: 'Palestine',
      animal_type: 'sheep',
      service_type: 'qurban',
      unit_price_sgd: 335,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['australia to palestine - cattle (1/7)', 'prog-au-ps-cattle'],
    mapped: {
      programme_id: 'prog-au-ps-cattle',
      programme_name: 'Australia to Palestine - Cattle (1/7)',
      country: 'Palestine',
      animal_type: 'cow',
      service_type: 'qurban',
      unit_price_sgd: 330,
      animals_per_share: 7,
      is_breeding: false,
    },
  },
  {
    aliases: ['yemen/tarim - goat (m)', 'yemen - goat (m)', 'prog-ye-goat-m'],
    mapped: {
      programme_id: 'prog-ye-goat-m',
      programme_name: 'Yemen/Tarim - Goat (M)',
      country: 'Yemen',
      animal_type: 'goat',
      service_type: 'qurban',
      unit_price_sgd: 265,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['yemen/tarim - goat (l)', 'yemen - goat (l)', 'prog-ye-goat-l'],
    mapped: {
      programme_id: 'prog-ye-goat-l',
      programme_name: 'Yemen/Tarim - Goat (L)',
      country: 'Yemen',
      animal_type: 'goat',
      service_type: 'qurban',
      unit_price_sgd: 300,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['indonesia - goat (xl)', 'prog-id-goat-xl'],
    mapped: {
      programme_id: 'prog-id-goat-xl',
      programme_name: 'Indonesia - Goat (XL)',
      country: 'Indonesia',
      animal_type: 'goat',
      service_type: 'qurban',
      unit_price_sgd: 290,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['indonesia - breeding programme', 'prog-id-breeding'],
    mapped: {
      programme_id: 'prog-id-breeding',
      programme_name: 'Indonesia - Breeding Programme',
      country: 'Indonesia',
      animal_type: 'goat',
      service_type: 'qurban',
      unit_price_sgd: 360,
      animals_per_share: 1,
      is_breeding: true,
    },
  },
  {
    aliases: ['uganda - sheep', 'prog-ug-sheep'],
    mapped: {
      programme_id: 'prog-ug-sheep',
      programme_name: 'Uganda - Sheep',
      country: 'Uganda',
      animal_type: 'sheep',
      service_type: 'qurban',
      unit_price_sgd: 165,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['uganda - goat', 'prog-ug-goat'],
    mapped: {
      programme_id: 'prog-ug-goat',
      programme_name: 'Uganda - Goat',
      country: 'Uganda',
      animal_type: 'goat',
      service_type: 'qurban',
      unit_price_sgd: 165,
      animals_per_share: 1,
      is_breeding: false,
    },
  },

  // ── Aqiqah Programmes (5 dedicated programmes from alihsangroupsg.com) ──
  {
    aliases: ['aqiqah sheep - australia to palestine', 'aqiqah-au-ps-sheep', 'prog-aqiqah-au-ps-sheep'],
    mapped: {
      programme_id: 'prog-aqiqah-au-ps-sheep',
      programme_name: 'Aqiqah Sheep - Australia to Palestine',
      country: 'Palestine',
      animal_type: 'sheep',
      service_type: 'aqiqah',
      unit_price_sgd: 335,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['aqiqah goat - yemen', 'aqiqah goat - yemen/tarim', 'aqiqah-ye-goat', 'prog-aqiqah-ye-goat'],
    mapped: {
      programme_id: 'prog-aqiqah-ye-goat',
      programme_name: 'Aqiqah Goat - Yemen',
      country: 'Yemen',
      animal_type: 'goat',
      service_type: 'aqiqah',
      unit_price_sgd: 265,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['aqiqah goat - africa', 'aqiqah goat - uganda', 'aqiqah-ug-goat', 'prog-aqiqah-ug-goat'],
    mapped: {
      programme_id: 'prog-aqiqah-ug-goat',
      programme_name: 'Aqiqah Goat - Africa',
      country: 'Uganda',
      animal_type: 'goat',
      service_type: 'aqiqah',
      unit_price_sgd: 165,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['aqiqah goat - indonesia', 'aqiqah-id-goat', 'prog-aqiqah-id-goat'],
    mapped: {
      programme_id: 'prog-aqiqah-id-goat',
      programme_name: 'Aqiqah Goat - Indonesia',
      country: 'Indonesia',
      animal_type: 'goat',
      service_type: 'aqiqah',
      unit_price_sgd: 200,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
  {
    aliases: ['aqiqah sheep - australia to singapore', 'aqiqah-au-sg-sheep', 'prog-aqiqah-au-sg-sheep'],
    mapped: {
      programme_id: 'prog-aqiqah-au-sg-sheep',
      programme_name: 'Aqiqah Sheep - Australia to Singapore',
      country: 'Australia',
      animal_type: 'sheep',
      service_type: 'aqiqah',
      unit_price_sgd: 330,
      animals_per_share: 1,
      is_breeding: false,
    },
  },
];

export const DEFAULT_WEBSITE_PROGRAMME_UUID_MAP: Readonly<Record<string, string>> = {
  // Qurban Programmes (11 from alihsangroupsg.com production DB)
  '86e0cc2a-27f3-458a-b1e7-2f22d4f310ea': 'prog-au-sg-lamb',
  'c1ed8902-08df-4a75-b69f-4e6ddfd40857': 'prog-au-sg-sheep',
  '577e4685-a69c-4591-bd41-67e648c05cd9': 'prog-au-sg-cattle',
  '6eca71cb-5f80-48eb-b023-fc1cef1c63d7': 'prog-au-ps-lamb',
  '248969e3-e91a-47ad-a881-c653e6fd4967': 'prog-au-ps-sheep',
  '7c298a85-f3d0-45b8-af48-7f5eea62ed6a': 'prog-au-ps-cattle',
  'bf93c3ca-ed50-41fe-9f11-c023ab830672': 'prog-ye-goat-m',
  'e31fb0a3-0bef-4f6e-b334-8c9ca1ffd916': 'prog-ye-goat-l',
  '5ebeb986-a134-4f31-b665-8df4a1ddc494': 'prog-id-goat-xl',
  '8faa6720-53a8-43ca-ab70-be24bb5c65d5': 'prog-id-breeding',
  '383c1524-fe35-4e3b-a98e-2139a7e296d5': 'prog-ug-sheep',
  'd19bf445-f8c1-4a18-91e1-22e5d4a85be8': 'prog-ug-goat',
  // Aqiqah Programmes (5 from alihsangroupsg.com production DB)
  'ee8444b4-47c7-4ab3-9107-eca6b0e09ff9': 'aqiqah-au-sg-sheep',
  '1cf3168b-dd85-4ff7-8bd7-706db3be4d12': 'aqiqah-au-ps-sheep',
  '52884e5e-711b-424e-b5e0-a68965a0aa0b': 'aqiqah-ye-goat',
  '00864c2a-14e4-4b7b-be91-64669cf76142': 'aqiqah-ug-goat',
  '049edb70-3b4f-492b-ba7f-052256fb8830': 'aqiqah-id-goat',
};

/**
 * Resolves a website programme name, slug, or permanent production UUID into the
 * canonical AIGSuite programme + service type.
 */
export function resolveWebsiteProgramme(
  programmeNameOrSlug: string,
  opts?: {
    programmeUuid?: string | null;
    uuidMap?: Record<string, string>;
    explicitServiceType?: 'qurban' | 'aqiqah' | 'nazar' | null;
  },
): MappedWebsiteProgramme | null {
  const mergedUuidMap: Record<string, string> = {
    ...DEFAULT_WEBSITE_PROGRAMME_UUID_MAP,
    ...(opts?.uuidMap ?? {}),
  };
  const uuidKey = (opts?.programmeUuid ?? '').trim().toLowerCase();
  const mappedCodeFromUuid = uuidKey ? mergedUuidMap[uuidKey] : undefined;

  const candidates = [mappedCodeFromUuid, programmeNameOrSlug].filter(Boolean) as string[];
  for (const candidate of candidates) {
    const key = normaliseKey(candidate);
    for (const entry of WEBSITE_PROGRAMME_CATALOG) {
      if (entry.aliases.some(alias => normaliseKey(alias) === key)) {
        return {
          ...entry.mapped,
          service_type:
            opts?.explicitServiceType === 'aqiqah'
              ? 'aqiqah'
              : opts?.explicitServiceType === 'qurban' && !key.startsWith('aqiqah')
                ? 'qurban'
                : entry.mapped.service_type,
        };
      }
    }
  }
  return null;
}

/**
 * Computes HMAC-SHA256 signature (`sha256=<hex>`) for website webhook authentication.
 */
export async function computeWebsiteWebhookSignature(
  rawBody: string,
  secret: string,
  timestamp?: string,
): Promise<string> {
  const signingInput = timestamp ? `${timestamp}.${rawBody}` : rawBody;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, enc.encode(signingInput));
  const hex = Array.from(new Uint8Array(sigBuf))
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
  return `sha256=${hex}`;
}

export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
