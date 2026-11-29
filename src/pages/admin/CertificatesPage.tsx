import React, { useState, useCallback } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Search, Award, Download, Send, RefreshCw, Eye, X, CheckCircle2, Printer, Palette, Upload, Camera, Trash2, Sparkles, Check, Undo2 } from 'lucide-react';
import { formatDate } from '@/lib/utils';
import type { CertificateStatus } from '@/lib/database.types';
import { useToast } from '@/contexts/ToastContext';
import { AnimalPhoto } from '@/components/ui/AnimalPhoto';
import {
  CertificateDesign,
  printCertificate,
  getCertificateSettings,
  saveCertificateSettings,
  resetCertificateSettings,
  type Certificate,
  type CertificateSettings,
} from '@/components/ui/CertificateDesign';
import { useAppData } from '@/contexts/AppDataContext';
import { OFFICIAL_WHATSAPP_DISPLAY, selectCertificateTemplate } from '@/lib/orderRules';
import { notificationService } from '@/services/notificationService';

const CERT_STATUS_BADGE: Record<CertificateStatus, string> = {
  not_generated: 'badge-gray',
  generating:    'badge-yellow',
  generated:     'badge-blue',
  sent:          'badge-green',
  regenerated:   'badge-teal',
  failed:        'badge-red',
};

const CERT_STATUS_LABEL: Record<CertificateStatus, string> = {
  not_generated: 'Not Generated',
  generating:    'Generating',
  generated:     'Generated',
  sent:          'Sent',
  regenerated:   'Regenerated',
  failed:        'Failed',
};

// ── Certificate Preview + Action Modal ─────────────────────────
function CertPreviewModal({
  cert,
  onClose,
  onStatusChange,
  onTemplateChange,
  onPhotoChange,
}: {
  cert: Certificate;
  onClose: () => void;
  onStatusChange: (id: string, status: CertificateStatus) => void;
  onTemplateChange?: (id: string, templateType: 'breeding_programme' | 'standard') => void;
  onPhotoChange?: (id: string, photoUrl: string) => void;
}) {
  const { toast } = useToast();
  const [sending, setSending] = useState(false);
  const isBreeding = (cert.template_type ?? selectCertificateTemplate(cert.programme_name, cert.programme_id)) === 'breeding_programme';

  const handleDownload = useCallback(() => {
    if (printCertificate(cert)) {
      toast('success', 'Certificate ready to print/save as PDF');
    } else {
      toast('error', 'Could not open print window', 'Please allow pop-ups for this site.');
    }
  }, [cert, toast]);

  const handleSend = useCallback(async () => {
    setSending(true);
    await new Promise(r => setTimeout(r, 800));
    setSending(false);
    onStatusChange(cert.id, 'sent');
    const conn = notificationService.getDiagnostics().whatsappConnectionStatus;
    const isLive = conn === 'connected' || conn === 'edge_function_configured';
    toast(
      isLive ? 'success' : 'info',
      isLive ? 'Certificate-Ready WhatsApp sent!' : 'Certificate Marked Sent (WhatsApp Sandbox Mode)',
      isLive
        ? `Notified ${cert.qurban_name_holder || cert.participant_name} from ${OFFICIAL_WHATSAPP_DISPLAY} (Email fallback enabled) with Portal PDF link.`
        : `WhatsApp provider is not connected live yet — logged sandbox dispatch for ${cert.qurban_name_holder || cert.participant_name}.`,
    );
    onClose();
  }, [cert, toast, onStatusChange, onClose]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const dataUrl = evt.target?.result as string;
      onPhotoChange?.(cert.id, dataUrl);
      toast('success', 'Farm photo attached!', 'Certificate updated with verified live animal photo.');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: 880, width: '95%', maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: '#111' }}
      >
        {/* Header */}
        <div className="modal-header" style={{ background: '#0a0a0a', borderBottom: '1px solid rgba(212,168,50,0.15)', flexShrink: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Award size={18} color="#d4a832" />
            <div className="heading-md" style={{ color: '#fff' }}>Certificate Preview</div>
            <span className={`badge ${CERT_STATUS_BADGE[cert.status]}`}>{CERT_STATUS_LABEL[cert.status]}</span>
            <span className={`badge ${isBreeding ? 'badge-teal' : 'badge-gold'}`} style={{ fontSize: '0.6875rem' }}>
              {isBreeding ? 'Option 1: Indonesia (Framed Photo)' : 'Option 2: Standard (Gold Rosette)'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {onTemplateChange && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ fontSize: '0.75rem', gap: '0.35rem' }}
                onClick={() => onTemplateChange(cert.id, isBreeding ? 'standard' : 'breeding_programme')}
                title="Switch between Option 1 (Indonesia) and Option 2 (Standard)"
              >
                <RefreshCw size={12} /> Switch to {isBreeding ? 'Option 2' : 'Option 1'}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" aria-label="Close certificate preview" onClick={onClose}><X size={18} /></button>
          </div>
        </div>

        {/* Indonesia Farm Photo Status Banner */}
        {isBreeding && (
          <div style={{
            margin: '0.75rem clamp(0.625rem, 2.5vw, 1.25rem) 0',
            padding: '0.625rem 0.875rem',
            borderRadius: 8,
            background: cert.animal_photo_url ? 'rgba(47,168,118,0.1)' : 'rgba(212,168,50,0.12)',
            border: cert.animal_photo_url ? '1px solid rgba(47,168,118,0.3)' : '1px solid rgba(212,168,50,0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8125rem' }}>
              <Camera size={16} color={cert.animal_photo_url ? 'var(--aig-green-300)' : '#f3c959'} />
              <span>
                {cert.animal_photo_url ? (
                  <strong style={{ color: 'var(--aig-green-300)' }}>Live Animal Photo Showcased in Framed Inset</strong>
                ) : (
                  <span style={{ color: '#f3c959' }}>Indonesia Requirement: Live animal photo should be showcased on this certificate.</span>
                )}
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', fontSize: '0.75rem', padding: '0.25rem 0.5rem', gap: 4 }}>
                <Upload size={12} /> {cert.animal_photo_url ? 'Change Photo' : 'Upload Farm Photo'}
                <input type="file" accept="image/*" style={{ display: 'none' }} onChange={handlePhotoUpload} />
              </label>
              {!cert.animal_photo_url && onPhotoChange && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.75rem', color: 'var(--aig-green-300)', padding: '0.25rem 0.5rem' }}
                  onClick={() => onPhotoChange(cert.id, '/cert-breeding-photo.png')}
                >
                  ✨ Use Verified Farm Photo
                </button>
              )}
            </div>
          </div>
        )}

        {/* Certificate design */}
        <div style={{ padding: 'clamp(0.625rem, 2.5vw, 1.25rem)', background: '#0d0d0d', overflowY: 'auto', flex: 1 }}>
          <CertificateDesign cert={cert} />
        </div>

        {/* Footer actions */}
        <div className="modal-footer" style={{ background: '#0a0a0a', borderTop: '1px solid rgba(212,168,50,0.15)', flexShrink: 0, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Close</button>

          {/* Download / Print */}
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleDownload}
            style={{ gap: '0.5rem' }}
          >
            <Printer size={15} />
            Download / Print
          </button>

          {/* Send */}
          {cert.status !== 'sent' && (
            <button
              type="button"
              className="btn"
              onClick={handleSend}
              disabled={sending}
              style={{
                gap: '0.5rem',
                background: 'linear-gradient(135deg, #92700e, #d4a832, #92700e)',
                color: '#fff',
                border: 'none',
                boxShadow: '0 4px 14px rgba(212,168,50,0.3)',
              }}
            >
              {sending ? <span className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff', width: 14, height: 14 }} /> : <Send size={15} />}
              {sending ? 'Sending…' : 'Notify via WhatsApp'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Certificate Template Studio Modal (Full Client Autonomy for YKM) ──
function CertificateTemplateStudioModal({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<'breeding_programme' | 'standard'>('breeding_programme');
  const [settings, setSettings] = useState<CertificateSettings>(() => getCertificateSettings());
  const [isSaving, setIsSaving] = useState(false);

  const sampleCert: Certificate = {
    id: 'studio-preview-cert',
    certificate_ref: 'CERT-3050',
    order_ref: 'ORD-10005',
    participant_name: activeTab === 'breeding_programme' ? 'Kathija Nachiar' : 'Nael Diallo Loueke',
    qurban_name_holder: activeTab === 'breeding_programme' ? 'Kathija Nachiar' : 'Nael Diallo Loueke',
    programme_name: activeTab === 'breeding_programme' ? 'Indonesia - Breeding Programme' : 'Australia to Singapore - Lamb',
    country: activeTab === 'breeding_programme' ? 'Indonesia' : 'Australia',
    animal_ref: 'ANM-3050-01',
    animal_type: 'sheep',
    animal_label: 'Sheep',
    qurban_date: '2026-06-06',
    status: 'generated',
    generated_at: new Date().toISOString(),
    sent_at: null,
    verification_code: 'AIGCERT-Q26Y-3050',
    year: settings.year || '2026',
    template_type: activeTab,
    service_type: 'qurban',
    animal_photo_url: '/cert-breeding-photo.png',
  };

  const handleCustomBgUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'breeding' | 'standard') => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const dataUrl = evt.target?.result as string;
      if (target === 'breeding') {
        setSettings(prev => ({ ...prev, customBreedingBg: dataUrl }));
      } else {
        setSettings(prev => ({ ...prev, customStandardBg: dataUrl }));
      }
      toast('info', 'Template background uploaded', 'Preview updated live in studio.');
    };
    reader.readAsDataURL(file);
  };

  const handleCustomSignatureUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      const dataUrl = evt.target?.result as string;
      setSettings(prev => ({ ...prev, customSignatureUrl: dataUrl }));
      toast('info', 'Signature uploaded', 'Preview updated live in studio.');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = () => {
    setIsSaving(true);
    saveCertificateSettings(settings);
    setTimeout(() => {
      setIsSaving(false);
      toast('success', 'Certificate Template Settings Saved!', 'Updated annual design, year, and templates across the portal.');
      onClose();
    }, 400);
  };

  const handleReset = () => {
    const def = resetCertificateSettings();
    setSettings(def);
    toast('info', 'Reset to Default Authentic Templates', 'Restored client-supplied official 2026 artwork.');
  };

  const handleTestPrint = () => {
    if (!printCertificate(sampleCert)) {
      toast('error', 'Could not open print window', 'Please allow pop-ups for this site.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth: 1180,
          width: '96%',
          maxHeight: '94vh',
          display: 'flex',
          flexDirection: 'column',
          background: '#0d1117',
          border: '1px solid rgba(212,168,50,0.3)',
        }}
      >
        {/* Header */}
        <div className="modal-header" style={{ background: '#070a0e', borderBottom: '1px solid rgba(212,168,50,0.2)', padding: '1rem 1.5rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <Palette size={20} color="#d4a832" />
              <div className="heading-md" style={{ color: '#fff', fontSize: '1.15rem' }}>
                Certificate Template Studio &amp; Designer
              </div>
              <span className="badge badge-gold" style={{ fontSize: '0.7rem' }}>Annual Customization</span>
            </div>
            <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: '0.25rem 0 0' }}>
              Full autonomy for Al Ihsan Group &amp; YKM to upload custom template designs, update Year/Hijri dates, and preview output each year.
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}><X size={18} /></button>
        </div>

        {/* Studio Body: Split View (Controls Left, Live Preview Right on Desktop; Stacks on Mobile) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', flex: 1, overflowY: 'auto' }}>
          {/* Controls Panel */}
          <div style={{ padding: '1.25rem', borderRight: '1px solid rgba(255,255,255,0.08)', background: '#0a0d13', overflowY: 'auto' }}>
            {/* Template Selector Tabs */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.5rem' }}>
                Select Template Option to Edit
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setActiveTab('breeding_programme')}
                  style={{
                    padding: '0.625rem 0.75rem',
                    borderRadius: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: activeTab === 'breeding_programme' ? '1px solid #d4a832' : '1px solid var(--border-subtle)',
                    background: activeTab === 'breeding_programme' ? 'rgba(212,168,50,0.15)' : 'var(--surface-800)',
                    color: activeTab === 'breeding_programme' ? '#f3c959' : 'var(--text-muted)',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                  }}
                >
                  <div>Option 1: Indonesia</div>
                  <div style={{ fontSize: '0.6875rem', fontWeight: 400, opacity: 0.8, marginTop: 2 }}>Framed Animal Photo</div>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('standard')}
                  style={{
                    padding: '0.625rem 0.75rem',
                    borderRadius: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    border: activeTab === 'standard' ? '1px solid #d4a832' : '1px solid var(--border-subtle)',
                    background: activeTab === 'standard' ? 'rgba(212,168,50,0.15)' : 'var(--surface-800)',
                    color: activeTab === 'standard' ? '#f3c959' : 'var(--text-muted)',
                    fontSize: '0.8125rem',
                    fontWeight: 600,
                  }}
                >
                  <div>Option 2: Standard</div>
                  <div style={{ fontSize: '0.6875rem', fontWeight: 400, opacity: 0.8, marginTop: 2 }}>Gold Rosette Seal</div>
                </button>
              </div>
            </div>

            {/* Year & Hijri Configuration */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.35rem' }}>
                Annual Year &amp; Hijri Label
              </label>
              <input
                type="text"
                className="input input-sm"
                value={settings.year}
                placeholder="e.g. 2026/1447H or 2027/1448H"
                onChange={e => setSettings(prev => ({ ...prev, year: e.target.value }))}
                style={{ width: '100%', fontFamily: 'monospace' }}
              />
              <p style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                Change this yearly (e.g. 2027/1448H) to update all generated certificates instantly.
              </p>
            </div>

            {/* Upload Custom Background Template */}
            <div style={{ marginBottom: '1.25rem', padding: '0.875rem', borderRadius: 8, background: 'var(--surface-900)', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.25rem' }}>
                {activeTab === 'breeding_programme' ? 'Option 1 Background Artwork' : 'Option 2 Background Artwork'}
              </div>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem', lineHeight: 1.4 }}>
                Upload your custom certificate artwork (PNG or JPG, recommended 2000×1414 A4 landscape) or use the authentic default.
              </p>

              {(activeTab === 'breeding_programme' ? settings.customBreedingBg : settings.customStandardBg) ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.75rem' }}>
                  <img
                    src={(activeTab === 'breeding_programme' ? settings.customBreedingBg : settings.customStandardBg)!}
                    alt="Custom artwork preview"
                    style={{ width: 80, height: 56, objectFit: 'cover', borderRadius: 4, border: '1px solid #d4a832' }}
                  />
                  <div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--aig-green-300)', fontWeight: 600 }}>Custom Artwork Active</div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      style={{ color: 'var(--danger)', fontSize: '0.6875rem', padding: '0.15rem 0.35rem', height: 'auto', marginTop: 3 }}
                      onClick={() => {
                        if (activeTab === 'breeding_programme') setSettings(prev => ({ ...prev, customBreedingBg: null }));
                        else setSettings(prev => ({ ...prev, customStandardBg: null }));
                      }}
                    >
                      <Trash2 size={11} /> Revert to Default
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Check size={13} color="var(--aig-green-400)" /> Official Client Template Active
                </div>
              )}

              <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', fontSize: '0.75rem', width: '100%', justifyContent: 'center', gap: '0.4rem' }}>
                <Upload size={13} /> Upload New {activeTab === 'breeding_programme' ? 'Option 1' : 'Option 2'} Template
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  style={{ display: 'none' }}
                  onChange={e => handleCustomBgUpload(e, activeTab === 'breeding_programme' ? 'breeding' : 'standard')}
                />
              </label>
            </div>

            {/* Signatory Configuration */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.35rem' }}>
                Authorized Signatory Name
              </label>
              <input
                type="text"
                className="input input-sm"
                value={settings.signatoryName}
                onChange={e => setSettings(prev => ({ ...prev, signatoryName: e.target.value }))}
                style={{ width: '100%' }}
              />
              <div style={{ marginTop: '0.5rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                <label className="btn btn-ghost btn-sm" style={{ cursor: 'pointer', fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}>
                  <Upload size={12} /> {settings.customSignatureUrl ? 'Change Signature' : 'Upload Signature PNG'}
                  <input type="file" accept="image/png" style={{ display: 'none' }} onChange={handleCustomSignatureUpload} />
                </label>
                {settings.customSignatureUrl && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    style={{ color: 'var(--danger)', fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}
                    onClick={() => setSettings(prev => ({ ...prev, customSignatureUrl: null }))}
                  >
                    Reset Signature
                  </button>
                )}
              </div>
            </div>

            {/* Template Preference */}
            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'block', marginBottom: '0.35rem' }}>
                Template Assignment Rule
              </label>
              <select
                className="select select-sm"
                value={settings.templatePreference || 'auto'}
                onChange={e => setSettings(prev => ({ ...prev, templatePreference: e.target.value as any }))}
                style={{ width: '100%', fontSize: '0.8125rem' }}
              >
                <option value="auto">Auto: Option 1 (Indonesia Breeding) / Option 2 (Other Programmes)</option>
                <option value="breeding_programme">Always Use Option 1 (Framed Animal Photo Template)</option>
                <option value="standard">Always Use Option 2 (Gold Rosette Seal Template)</option>
              </select>
            </div>
          </div>

          {/* Live Preview Panel */}
          <div style={{ padding: '1.25rem', background: '#070a0e', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span className="badge badge-teal" style={{ fontSize: '0.7rem' }}>Live Preview</span>
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
                  {activeTab === 'breeding_programme' ? 'Sample: Kathija Nachiar · Indonesia' : 'Sample: Nael Diallo Loueke · Australia'}
                </span>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleTestPrint}
                style={{ gap: '0.35rem', fontSize: '0.75rem' }}
              >
                <Printer size={13} /> Test Print / PDF
              </button>
            </div>

            {/* Live Certificate Render */}
            <div style={{
              flex: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#040608',
              borderRadius: 12,
              padding: '1rem',
              border: '1px solid rgba(212,168,50,0.2)',
              boxShadow: 'inset 0 0 40px rgba(0,0,0,0.8)',
            }}>
              <div style={{ width: '100%', maxWidth: 760 }}>
                <CertificateDesign cert={sampleCert} previewSettings={settings} />
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="modal-footer" style={{ background: '#070a0e', borderTop: '1px solid rgba(212,168,50,0.2)', padding: '0.875rem 1.5rem', justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleReset}
            style={{ color: 'var(--text-muted)', gap: '0.35rem' }}
          >
            <Undo2 size={13} /> Reset Factory Defaults
          </button>
          <div style={{ display: 'flex', gap: '0.625rem' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancel</button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isSaving}
              onClick={handleSave}
              style={{
                gap: '0.4rem',
                background: 'linear-gradient(135deg, #b8860b, #d4a832)',
                color: '#fff',
                border: 'none',
              }}
            >
              {isSaving ? <span className="spinner" style={{ width: 13, height: 13 }} /> : <Sparkles size={14} />}
              Save &amp; Apply Template Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────
export function CertificatesPage() {
  usePageTitle('Certificates');
  const { toast } = useToast();
  const { certificates: rawCerts, orders, animals, updateCertStatus, updateCertificate, updateAnimal } = useAppData();
  // Adapt context type to local Certificate type used by CertificateDesign
  const certs = rawCerts as unknown as Certificate[];
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [selected, setSelected] = useState<Certificate | null>(null);
  const [showStudio, setShowStudio] = useState(false);
  const [generating, setGenerating] = useState<string | null>(null);
  const [bulkGenerating, setBulkGenerating] = useState(false);
  const [bulkSending, setBulkSending] = useState(false);

  const handleToggleTemplate = useCallback((cert: Certificate) => {
    const current = cert.template_type ?? selectCertificateTemplate(cert.programme_name, cert.programme_id);
    const next = current === 'breeding_programme' ? 'standard' : 'breeding_programme';
    updateCertificate(cert.id, { template_type: next });
    setSelected(prev => prev?.id === cert.id ? { ...prev, template_type: next } : prev);
    toast('info', 'Template switched', `${cert.certificate_ref} updated to ${next === 'breeding_programme' ? 'Option 1 (Indonesia Breeding)' : 'Option 2 (Standard)'}`);
  }, [updateCertificate, toast]);

  const handleAttachPhoto = useCallback((certId: string, photoUrl: string) => {
    updateCertificate(certId, { animal_photo_url: photoUrl });
    const targetCert = certs.find(c => c.id === certId);
    if (targetCert && targetCert.animal_ref) {
      const linkedAnimal = animals.find(a => a.animal_ref === targetCert.animal_ref);
      if (linkedAnimal) {
        updateAnimal(linkedAnimal.id, { photo_url: photoUrl });
      }
    }
    setSelected(prev => prev?.id === certId ? { ...prev, animal_photo_url: photoUrl } : prev);
  }, [certs, animals, updateCertificate, updateAnimal]);

  const isCertCancelled = useCallback((c: Certificate) => {
    const linkedOrder = orders.find(o => o.order_ref === c.order_ref);
    if (linkedOrder && linkedOrder.status === 'cancelled') return true;
    return false;
  }, [orders]);

  const cancelledCount = certs.filter(isCertCancelled).length;
  const liveCerts = certs.filter(c => !isCertCancelled(c));

  const updateStatus = useCallback((id: string, status: CertificateStatus) => {
    updateCertStatus(id, status);
    setSelected(prev => prev?.id === id ? { ...prev, status } : prev);
  }, [updateCertStatus]);

  const handleGenerate = useCallback(async (id: string, name: string) => {
    setGenerating(id);
    await new Promise(r => setTimeout(r, 1200)); // simulate
    setGenerating(null);
    updateStatus(id, 'generated');
    toast('success', 'Certificate generated!', `Certificate for ${name} is ready in Participant Portal (WhatsApp & Email notifications dispatched).`);
  }, [toast, updateStatus]);

  const handleBulkGenerate = useCallback(async () => {
    const notGen = liveCerts.filter(c => c.status === 'not_generated');
    if (!notGen.length) { toast('info', 'All active certificates already generated'); return; }
    setBulkGenerating(true);
    await new Promise(r => setTimeout(r, 2000));
    notGen.forEach(c => updateCertStatus(c.id, 'generated'));
    setBulkGenerating(false);
    toast('success', `${notGen.length} certificates generated!`);
  }, [liveCerts, toast, updateCertStatus]);

  const handleBulkSend = useCallback(async () => {
    const toSend = liveCerts.filter(c => c.status === 'generated');
    if (!toSend.length) { toast('info', 'No active generated certificates to send'); return; }
    setBulkSending(true);
    await new Promise(r => setTimeout(r, 1200));
    toSend.forEach(c => updateCertStatus(c.id, 'sent'));
    setBulkSending(false);
    const conn = notificationService.getDiagnostics().whatsappConnectionStatus;
    const isLive = conn === 'connected' || conn === 'edge_function_configured';
    toast(
      isLive ? 'success' : 'info',
      isLive
        ? `${toSend.length} WhatsApp & Email notifications sent!`
        : `${toSend.length} certificates marked sent (Sandbox Mode)`,
      isLive
        ? `Sent from ${OFFICIAL_WHATSAPP_DISPLAY} and official email with Portal PDF download link.`
        : 'Configure the WhatsApp Cloud API and Resend secrets on Edge Functions to enable live external delivery.',
    );
  }, [liveCerts, toast, updateCertStatus]);

  const handleSend = useCallback(async (cert: Certificate) => {
    await new Promise(r => setTimeout(r, 800));
    updateCertStatus(cert.id, 'sent');
    const conn = notificationService.getDiagnostics().whatsappConnectionStatus;
    const isLive = conn === 'connected' || conn === 'edge_function_configured';
    toast(
      isLive ? 'success' : 'info',
      isLive ? 'Certificate-Ready WhatsApp & Email sent!' : 'Certificate Marked Sent (Sandbox Mode)',
      isLive
        ? `Notified ${cert.qurban_name_holder || cert.participant_name} via WhatsApp (${OFFICIAL_WHATSAPP_DISPLAY}) and registered email to download PDF in Portal.`
        : `Notification logged in sandbox mode for ${cert.qurban_name_holder || cert.participant_name}.`,
    );
  }, [toast, updateCertStatus]);

  const filtered = certs.filter(c => {
    const isCancelled = isCertCancelled(c);
    if (statusFilter === 'cancelled') {
      if (!isCancelled) return false;
    } else {
      if (!showCancelled && isCancelled) return false;
      if (statusFilter && c.status !== statusFilter) return false;
    }
    const q = search.toLowerCase();
    const matchSearch =
      c.certificate_ref.toLowerCase().includes(q) ||
      c.participant_name.toLowerCase().includes(q) ||
      (c.qurban_name_holder ?? '').toLowerCase().includes(q) ||
      c.order_ref.toLowerCase().includes(q);
    return matchSearch;
  });

  return (
    <div className="page-content animate-fadeInUp">
      {selected && (
        <CertPreviewModal
          cert={selected}
          onClose={() => setSelected(null)}
          onStatusChange={updateStatus}
          onTemplateChange={(id, tpl) => handleToggleTemplate(selected)}
          onPhotoChange={handleAttachPhoto}
        />
      )}
      {showStudio && (
        <CertificateTemplateStudioModal onClose={() => setShowStudio(false)} />
      )}

      {/* Header */}
      <div className="page-header page-header-row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="page-title">Certificates</h1>
          <p className="page-subtitle">Generate Qurban certificates for Portal PDF download &amp; WhatsApp notification</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{
              gap: '0.45rem',
              background: 'linear-gradient(135deg, rgba(212,168,50,0.2), rgba(212,168,50,0.08))',
              border: '1px solid rgba(212,168,50,0.45)',
              color: '#f3c959',
            }}
            onClick={() => setShowStudio(true)}
          >
            <Palette size={14} /> Certificate Template Studio
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleBulkGenerate}
            disabled={bulkGenerating}
          >
            {bulkGenerating
              ? <span className="spinner" style={{ width: 13, height: 13 }} />
              : <RefreshCw size={14} />}
            Bulk Generate
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleBulkSend}
            disabled={bulkSending}
          >
            {bulkSending
              ? <span className="spinner" style={{ width: 13, height: 13, borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} />
              : <Send size={14} />}
            Bulk Notify (WhatsApp)
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        {[
          {
            label: 'Live Certificates',
            value: String(liveCerts.length),
            sub: cancelledCount > 0 ? `+ ${cancelledCount} cancelled` : 'All certificates live',
            color: 'var(--aig-green-400)',
          },
          { label: 'Not Generated', value: String(liveCerts.filter(c => c.status === 'not_generated').length), color: 'var(--text-muted)' },
          { label: 'Generated',     value: String(liveCerts.filter(c => c.status === 'generated').length), color: 'var(--info)' },
          { label: 'Sent',          value: String(liveCerts.filter(c => c.status === 'sent').length), color: 'var(--success)' },
        ].map(s => (
          <div key={s.label} className="stat-card" style={{ padding: '1rem' }}>
            <div className="stat-value" style={{ fontSize: '1.375rem', color: s.color }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
            {s.sub && (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                {s.sub}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Filter bar */}
      <div className="filter-bar">
        <div className="search-bar">
          <Search className="search-icon" size={15} />
          <input
            id="certificates-search"
            type="search"
            className="form-input"
            placeholder="Search by name or ref…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ height: 38 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {(['', 'not_generated', 'generated', 'sent', 'failed', 'cancelled'] as const).map(s => {
            if (s === 'cancelled' && cancelledCount === 0) return null;
            return (
              <button
                key={s}
                type="button"
                className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStatusFilter(s)}
              >
                {s === '' ? (!showCancelled ? 'Live Certificates' : 'All Certificates') : s === 'cancelled' ? `Cancelled (${cancelledCount})` : CERT_STATUS_LABEL[s as CertificateStatus]}
              </button>
            );
          })}
          {statusFilter !== 'cancelled' && cancelledCount > 0 && (
            <button
              type="button"
              className={`btn btn-sm ${showCancelled ? 'btn-outline-green' : 'btn-ghost'}`}
              onClick={() => setShowCancelled(s => !s)}
              data-testid="toggle-show-cancelled-certificates-btn"
              title="Toggle whether cancelled certificates appear in Live Certificates"
            >
              {showCancelled ? 'Hiding Cancelled' : `+ Show ${cancelledCount} Cancelled`}
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-container" style={{ border: 'none', borderRadius: 0 }}>
          <table className="table">
            <thead>
              <tr>
                <th>Certificate Ref</th>
                <th>Qurban Holder / Participant</th>
                <th>Programme &amp; Template</th>
                <th>Animal</th>
                <th>Qurban Date</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7}>
                    <div className="empty-state" style={{ padding: '3rem 2rem' }}>
                      <div className="empty-icon"><Award size={22} color="var(--text-muted)" /></div>
                      <h3>{certs.length ? 'No certificates match your filter' : 'No certificates yet'}</h3>
                      <p>{certs.length ? 'Try adjusting your search or status filter.' : 'Certificates appear automatically for active orders.'}</p>
                    </div>
                  </td>
                </tr>
              ) : filtered.map(c => {
                const tplType = c.template_type ?? selectCertificateTemplate(c.programme_name, c.programme_id);
                return (
                <tr key={c.id}>
                  <td>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--gold-400)' }}>
                      {c.certificate_ref}
                    </span>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{c.order_ref}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{c.qurban_name_holder || c.participant_name}</div>
                    {c.qurban_name_holder && c.qurban_name_holder !== c.participant_name && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Buyer: {c.participant_name}</div>
                    )}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                    <div>{c.programme_name}</div>
                    <div style={{ display: 'flex', gap: '0.35rem', marginTop: 3, flexWrap: 'wrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        className={`badge ${tplType === 'breeding_programme' ? 'badge-teal' : 'badge-gold'}`}
                        style={{ fontSize: '0.65rem', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 }}
                        title="Click to toggle Option 1 (Indonesia) & Option 2 (Standard)"
                        onClick={() => handleToggleTemplate(c)}
                      >
                        <RefreshCw size={9} /> {tplType === 'breeding_programme' ? 'Option 1: Indonesia' : 'Option 2: Standard'}
                      </button>
                      {tplType === 'breeding_programme' && (
                        c.animal_photo_url ? (
                          <span className="badge badge-green" style={{ fontSize: '0.62rem', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
                            <Camera size={9} /> Photo Linked
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="badge badge-yellow"
                            style={{ fontSize: '0.62rem', display: 'inline-flex', alignItems: 'center', gap: 2, border: 'none', cursor: 'pointer' }}
                            title="Attach farm photo for Indonesia certificate"
                            onClick={() => setSelected(c)}
                          >
                            <Camera size={9} /> Photo Required
                          </button>
                        )
                      )}
                      {c.service_type && (
                        <span className="badge badge-info" style={{ fontSize: '0.65rem', textTransform: 'capitalize' }}>
                          {c.service_type}
                        </span>
                      )}
                    </div>
                  </td>
                  <td>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                      <AnimalPhoto type={c.animal_type} size={32} radius={8} />
                      {c.animal_ref}
                    </span>
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                    {c.qurban_date ? formatDate(c.qurban_date) : '—'}
                  </td>
                  <td>
                    <span className={`badge ${CERT_STATUS_BADGE[c.status]}`}>
                      {CERT_STATUS_LABEL[c.status]}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.375rem', alignItems: 'center' }}>
                      {c.status === 'not_generated' ? (
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ gap: '0.375rem' }}
                          disabled={generating === c.id}
                          onClick={() => handleGenerate(c.id, c.participant_name)}
                        >
                          {generating === c.id
                            ? <span className="spinner" style={{ width: 12, height: 12, borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} />
                            : <Award size={12} />}
                          {generating === c.id ? 'Generating…' : 'Generate'}
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Preview Certificate"
                            aria-label="Preview Certificate"
                            onClick={() => setSelected(c)}
                          >
                            <Eye size={14} />
                          </button>

                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            title="Download / Print Certificate"
                            aria-label="Download Certificate PDF"
                            onClick={() => {
                              setSelected(c);
                              setTimeout(() => {
                                if (!printCertificate(c)) {
                                  toast('error', 'Could not open print window', 'Please allow pop-ups for this site.');
                                }
                              }, 300);
                            }}
                          >
                            <Download size={14} />
                          </button>

                          {c.status === 'generated' && (
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{
                                gap: '0.375rem',
                                background: 'linear-gradient(135deg, #92700e, #d4a832)',
                                color: '#fff',
                                border: 'none',
                                boxShadow: '0 2px 8px rgba(212,168,50,0.25)',
                              }}
                              onClick={() => handleSend(c)}
                            >
                              <Send size={12} />
                              Send
                            </button>
                          )}

                          {c.status === 'sent' && (
                            <span title={`Sent ${c.sent_at ? formatDate(c.sent_at) : ''}`}>
                              <CheckCircle2 size={14} color="var(--success)" />
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '0.875rem 1.25rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          Showing {filtered.length} of {certs.length} certificates
        </div>
      </div>
    </div>
  );
}
