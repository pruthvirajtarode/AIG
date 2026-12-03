import React from 'react';
import type { CertificateStatus } from '@/lib/database.types';
import { selectCertificateTemplate, type CertificateTemplateType } from '@/lib/orderRules';
import { ANIMAL_IMAGES } from '@/lib/animalImages';

// Shared Qurban / Aqiqah certificate artwork. Used by BOTH the admin and participant portals
// so participants see the exact client-supplied certificate template:
// - 'breeding_programme' (cert-sample-1.png): Indonesia Breeding Programme ONLY (framed animal photo inset)
// - 'standard' (cert-sample-2.png): All other 11 programmes including Indonesia - Goat (XL) (gold rosette seal + bottom star border)

export interface CertificateSettings {
  year: string; // e.g. "2026/1447H"
  signatoryName: string;
  customBreedingBg: string | null;
  customStandardBg: string | null;
  customSignatureUrl: string | null;
  templatePreference?: 'auto' | 'breeding_programme' | 'standard';
}

export const CERTIFICATE_SETTINGS_STORAGE_KEY = 'aigms_certificate_settings';

export const DEFAULT_CERTIFICATE_SETTINGS: CertificateSettings = {
  year: '2026/1447H',
  signatoryName: 'UST KHIDR MUHAMMAD',
  customBreedingBg: null,
  customStandardBg: null,
  customSignatureUrl: null,
  templatePreference: 'auto',
};

export function getCertificateSettings(): CertificateSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(CERTIFICATE_SETTINGS_STORAGE_KEY);
      if (raw) {
        return { ...DEFAULT_CERTIFICATE_SETTINGS, ...JSON.parse(raw) };
      }
    }
  } catch {}
  return DEFAULT_CERTIFICATE_SETTINGS;
}

export function saveCertificateSettings(settings: Partial<CertificateSettings>): CertificateSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const current = getCertificateSettings();
      const updated = { ...current, ...settings };
      window.localStorage.setItem(CERTIFICATE_SETTINGS_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event('aigms_certificate_settings_updated'));
      return updated;
    }
  } catch {}
  return DEFAULT_CERTIFICATE_SETTINGS;
}

export function resetCertificateSettings(): CertificateSettings {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(CERTIFICATE_SETTINGS_STORAGE_KEY);
      window.dispatchEvent(new Event('aigms_certificate_settings_updated'));
    }
  } catch {}
  return DEFAULT_CERTIFICATE_SETTINGS;
}

export type Certificate = {
  id: string;
  certificate_ref: string;
  order_ref: string;
  participant_name: string;
  qurban_name_holder?: string;
  programme_name: string;
  programme_id?: string;
  country: string;
  animal_ref: string;
  animal_type: string;
  animal_label: string;
  qurban_date: string;
  status: CertificateStatus;
  generated_at: string | null;
  sent_at: string | null;
  verification_code: string;
  year: string;
  template_type?: CertificateTemplateType;
  service_type?: 'qurban' | 'aqiqah' | 'nazar';
  animal_photo_url?: string | null;
};

// ── Gold Rosette Ribbon Seal (cert-sample-2.png) ───────────
function GoldRosetteSeal() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }} data-testid="certificate-gold-rosette-seal">
      <img
        src="/gold-rosette-seal.png"
        alt="Official Gold Rosette Seal"
        style={{
          width: 'clamp(34px, 6.2vw, 72px)',
          height: 'auto',
          display: 'block',
          filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.6))',
        }}
      />
    </div>
  );
}

// ── Ustaz Signature Block (both templates) ─────────────────────
function UstazSignatureBlock({
  signatoryName = 'UST KHIDR MUHAMMAD',
  signatureUrl = null,
}: {
  signatoryName?: string;
  signatureUrl?: string | null;
} = {}) {
  return (
    <div style={{ textAlign: 'center', flexShrink: 0, minWidth: 'clamp(90px, 16vw, 175px)' }} data-testid="certificate-signature-block">
      <img
        src={signatureUrl || '/signature-ust-khidr.png'}
        alt={signatoryName}
        style={{
          width: 'clamp(85px, 14vw, 155px)',
          height: 'auto',
          display: 'block',
          margin: '0 auto 2px',
          filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.5))',
        }}
      />
      <div style={{ fontSize: 'clamp(6.8px, 0.9vw, 11.5px)', color: '#ffffff', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>
        {signatoryName}
      </div>
    </div>
  );
}

// ── Al Ihsan Logo ──────────────────────────────────────────────
function LogoText() {
  return (
    <div style={{ textAlign: 'center', flexShrink: 0 }}>
      <img
        src="/logo-aig-gold.png"
        alt="Al Ihsan Group"
        style={{
          width: 'clamp(36px, 6.8vw, 76px)',
          height: 'auto',
          display: 'block',
          margin: '0 auto',
          filter: 'drop-shadow(0 2px 8px rgba(0,0,0,0.5))',
        }}
      />
    </div>
  );
}

export function formatCertificateSerialNo(certificateRef: string, year = '2026'): string {
  const shortYear = year.slice(-2) || '26';
  const digits = certificateRef.replace(/\D/g, '').slice(-4).padStart(4, '0');
  if (certificateRef.startsWith('AIG-')) return certificateRef;
  if (certificateRef.startsWith('CERT-')) {
    return `AIG-Q${shortYear}Y-${digits}`;
  }
  return certificateRef.replace('CERT-', 'AIG-Q');
}

// ── Certificate Design ─────────────────────────────────────────
export function CertificateDesign({
  cert,
  previewSettings,
}: {
  cert: Certificate;
  previewSettings?: Partial<CertificateSettings>;
}) {
  const [persistedSettings, setPersistedSettings] = React.useState<CertificateSettings>(() => getCertificateSettings());

  React.useEffect(() => {
    const handler = () => setPersistedSettings(getCertificateSettings());
    if (typeof window !== 'undefined') {
      window.addEventListener('aigms_certificate_settings_updated', handler);
      return () => window.removeEventListener('aigms_certificate_settings_updated', handler);
    }
  }, []);

  const settings: CertificateSettings = {
    ...persistedSettings,
    ...(previewSettings || {}),
  };

  let templateType: CertificateTemplateType =
    cert.template_type ?? selectCertificateTemplate(cert.programme_name, cert.programme_id);
  if (settings.templatePreference === 'breeding_programme') templateType = 'breeding_programme';
  else if (settings.templatePreference === 'standard') templateType = 'standard';

  const isBreedingTemplate = templateType === 'breeding_programme';
  const isAqiqah = cert.service_type === 'aqiqah';
  const holderName = (cert.qurban_name_holder || cert.participant_name || '').trim() || cert.participant_name;
  const serialNo = formatCertificateSerialNo(cert.certificate_ref, cert.year);
  const animalPhotoUrl =
    cert.animal_photo_url ||
    (isBreedingTemplate ? '/cert-breeding-photo.png' : null) ||
    ANIMAL_IMAGES[cert.animal_type?.toLowerCase?.() ?? 'goat'] ||
    ANIMAL_IMAGES.goat;

  const customBg = isBreedingTemplate ? settings.customBreedingBg : settings.customStandardBg;
  const activeBgImage = customBg || (isBreedingTemplate ? '/cert-bg-breeding.png' : '/cert-bg-standard.png');
  const yearDisplay = settings.year
    ? (settings.year.includes('1447H') || settings.year.includes('H') ? settings.year : `${settings.year}/1447H`)
    : (cert.year.includes('1447H') ? cert.year : `${cert.year}/1447H`);

  return (
    <div
      id="certificate-print-area"
      data-template-type={templateType}
      data-service-type={cert.service_type ?? 'qurban'}
      data-certificate-ref={cert.certificate_ref}
      data-verification-code={cert.verification_code}
      style={{
        background: '#000000',
        width: '100%',
        aspectRatio: '1.414 / 1', // A4 landscape ratio (matches official 2000x1414 client artwork 1:1)
        position: 'relative',
        overflow: 'hidden',
        fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif",
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        boxSizing: 'border-box',
        padding: '0',
      }}
    >
      {/* ── Official 1:1 Client Artwork Background (or Custom Studio Upload) ── */}
      <img
        src={activeBgImage}
        alt={isBreedingTemplate ? 'Al Ihsan Group Indonesia Certificate Artwork' : 'Al Ihsan Group Official Certificate Artwork'}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          pointerEvents: 'none',
          zIndex: 0,
        }}
      />

      {/* Semantic marker for Standard template bottom star border (baked 1:1 into cert-bg-standard.png) */}
      {!isBreedingTemplate && (
        <div
          data-testid="certificate-standard-bottom-border"
          aria-hidden="true"
          style={{ position: 'absolute', bottom: 0, left: 0, width: '100%', height: '10%', pointerEvents: 'none', zIndex: 1 }}
        />
      )}

      {/* ── Certificate body (fluid responsive scaling for phones → A4 print) ── */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          textAlign: 'center',
          width: '100%',
          padding: isBreedingTemplate
            ? 'clamp(14px, 6.2%, 62px) clamp(12px, 4.5%, 44px) clamp(8px, 2.5%, 22px)'
            : 'clamp(14px, 6.2%, 62px) clamp(12px, 5.5%, 54px) clamp(22px, 9.5%, 90px)',
          boxSizing: 'border-box',
        }}
      >

        {/* QURBAN / AQIQAH CERTIFICATE heading */}
        <div style={{
          fontFamily: "'Cormorant Garamond', 'Georgia', serif",
          fontSize: 'clamp(14px, 3.8vw, 42px)',
          fontWeight: 700,
          color: '#ffffff',
          letterSpacing: '0.12em',
          lineHeight: 1.1,
          textTransform: 'uppercase',
          textShadow: '0 2px 8px rgba(0,0,0,0.5)',
          marginBottom: '0.35em',
        }}>
          {isAqiqah ? 'AQIQAH' : 'QURBAN'}<br />CERTIFICATE
        </div>

        {/* Description */}
        <div style={{
          fontSize: 'clamp(7px, 1.1vw, 13px)',
          color: 'rgba(255,255,255,0.85)',
          maxWidth: 500,
          margin: '0 auto 0.55em',
          lineHeight: 1.5,
          fontWeight: 400,
        }}>
          This is to certify that Al Ihsan Group SG has faithfully fulfilled the amanah<br />
          entrusted to them in performing the {isAqiqah ? 'Aqiqah' : 'Qurban'} ritual for
        </div>

        {/* Qurban Name Holder / Participant name — gold cursive */}
        <div style={{
          fontFamily: "'Alex Brush', 'Great Vibes', 'Cormorant Garamond', cursive, serif",
          fontSize: 'clamp(20px, 5.2vw, 56px)',
          fontWeight: 400,
          color: '#e8be21',
          textShadow: '0 2px 14px rgba(232,190,33,0.35)',
          margin: '0.04em 0 0.18em',
          lineHeight: 1.25,
          letterSpacing: '0.02em',
        }}>
          {holderName}
        </div>

        {/* Details row */}
        <div style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 'clamp(10px, 3.2vw, 44px)',
          fontSize: 'clamp(7.5px, 1.15vw, 13.5px)',
          fontWeight: 700,
          color: '#ffffff',
          letterSpacing: '0.08em',
          marginBottom: '0.45em',
          flexWrap: 'wrap',
        }}>
          <span>LOCATION : {cert.country.toUpperCase()}</span>
          <span>LIVESTOCK : {cert.animal_label.toUpperCase()}</span>
          <span>YEAR : {yearDisplay}</span>
        </div>

        {/* Du'a */}
        <div style={{
          fontSize: 'clamp(6.8px, 0.98vw, 12px)',
          color: 'rgba(255,255,255,0.85)',
          marginBottom: '0.85em',
          fontStyle: 'normal',
          lineHeight: 1.55,
        }}>
          May Allah swt accept this Ibadah and reward us the best in this life and hereafter.<br />
          Ameen ya Rabb
        </div>

        {/* ── Footer Layout: Template-Specific ── */}
        {isBreedingTemplate ? (
          /* Template 1 (cert-sample-1.png): Indonesia Breeding Programme ONLY
             Left: Framed Animal Photo + Serial No | Center: Al Ihsan Logo | Right: Ustaz Signature */
          <div
            data-testid="certificate-breeding-footer"
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
              maxWidth: 740,
              margin: '0 auto',
              padding: '0 6px',
              gap: '10px',
            }}
          >
            {/* Framed Animal Photo Inset + Serial No */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 'clamp(8px, 1.6vw, 18px)', textAlign: 'left' }}>
              <div
                data-testid="certificate-breeding-photo-inset"
                style={{
                  width: 'clamp(66px, 14vw, 165px)',
                  height: 'clamp(52px, 11vw, 130px)',
                  border: '2.5px solid #d4a832',
                  borderRadius: 10,
                  overflow: 'hidden',
                  boxShadow: '0 4px 14px rgba(0,0,0,0.65)',
                  background: '#1a1a1a',
                  flexShrink: 0,
                }}
              >
                <img
                  src={animalPhotoUrl}
                  alt={`${cert.animal_label} — ${holderName}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
              </div>
              <div style={{ paddingBottom: 2 }}>
                <div style={{ fontSize: 'clamp(6.5px, 0.88vw, 11px)', color: '#ffffff', fontWeight: 700, letterSpacing: '0.06em' }}>
                  SERIAL NO:
                </div>
                <div style={{ fontSize: 'clamp(7.5px, 1.05vw, 13px)', fontWeight: 700, color: '#ffffff', fontFamily: 'monospace', letterSpacing: '0.04em' }}>
                  {serialNo}
                </div>
              </div>
            </div>

            {/* Center Logo */}
            <LogoText />

            {/* Right Signature */}
            <UstazSignatureBlock signatoryName={settings.signatoryName} signatureUrl={settings.customSignatureUrl} />
          </div>
        ) : (
          /* Template 2 (cert-sample-2.png): Standard Programme (All other 11 programmes incl. Indonesia Goat XL)
             4-column bottom row: Serial No | Al Ihsan Logo | Gold Rosette Ribbon Seal | Ustaz Signature */
          <div
            data-testid="certificate-standard-footer"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              maxWidth: 700,
              margin: '0 auto',
              padding: '0 6px',
              gap: '10px',
            }}
          >
            {/* Serial No */}
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontSize: 'clamp(6.5px, 0.88vw, 11px)', color: '#ffffff', fontWeight: 700, letterSpacing: '0.06em' }}>
                SERIAL NO:
              </div>
              <div style={{ fontSize: 'clamp(7.5px, 1.05vw, 13px)', fontWeight: 700, color: '#ffffff', fontFamily: 'monospace', letterSpacing: '0.05em' }}>
                {serialNo}
              </div>
            </div>

            {/* Al Ihsan Logo */}
            <LogoText />

            {/* Gold Rosette Ribbon Seal */}
            <GoldRosetteSeal />

            {/* Ustaz Signature */}
            <UstazSignatureBlock signatoryName={settings.signatoryName} signatureUrl={settings.customSignatureUrl} />
          </div>
        )}
      </div>
    </div>
  );
}

/** Opens the rendered certificate (#certificate-print-area) in a print window so it can be printed / saved as PDF. */
export function printCertificate(cert: Pick<Certificate, 'participant_name' | 'qurban_name_holder'>): boolean {
  const el = document.getElementById('certificate-print-area');
  if (!el) return false;
  const displayHolder = (cert.qurban_name_holder || cert.participant_name || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"/><title>Certificate - ${displayHolder}</title><link rel="preconnect" href="https://fonts.googleapis.com"/><link href="https://fonts.googleapis.com/css2?family=Alex+Brush&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600&family=Great+Vibes&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet"/><style>*{margin:0;padding:0;box-sizing:border-box;}body{background:#000000;}#certificate-print-area{width:297mm!important;height:210mm!important;}@page{size:A4 landscape;margin:0;}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style></head><body>${el.outerHTML}<script>window.onload=function(){window.print();window.close();}</script></body></html>`;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.write(html);
  w.document.close();
  return true;
}
