import React, { useMemo, useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Scale, HeartPulse, Camera, CalendarCheck, Search, RefreshCw,
  LogOut, ArrowLeft, Smartphone, Tag, CheckCircle2, AlertTriangle, X, Sprout, Upload,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAppData, type AppAnimal } from '@/contexts/AppDataContext';
import {
  isBreedingProgramme,
  isBreedingWeightOverdue,
  isBreedingHealthCheckDue,
  normaliseProgrammeMatch,
} from '@/lib/orderRules';
import { formatDate } from '@/lib/utils';
import type { AnimalStatus } from '@/lib/database.types';

type FarmActionType = 'weight' | 'health' | 'media' | 'slaughter' | 'rfid';
type FarmFilter = 'all' | 'weight_overdue' | 'health_due' | 'slaughtered';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const ANIMAL_RANK_ORDER: AnimalStatus[] = [
  'available', 'reserved', 'allocated', 'growing', 'inspection_pending',
  'inspection_passed', 'qurban_ready', 'slaughtered', 'processed', 'completed',
];

function rankAnimal(status: AnimalStatus): number {
  return ANIMAL_RANK_ORDER.indexOf(status);
}

export function FarmPortalPage() {
  usePageTitle('Farm Portal - Indonesia Breeding');
  const navigate = useNavigate();
  const { profile, isFarmStaff, signOut } = useAuth();
  const { animals, programmes, updateAnimal, refreshFromCloud, isCloudSyncing } = useAppData();
  const { toast } = useToast();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FarmFilter>('all');
  const [activeAction, setActiveAction] = useState<{ animal: AppAnimal; type: FarmActionType } | null>(null);

  // Action form states
  const [weightInput, setWeightInput] = useState('');
  const [weightNotes, setWeightNotes] = useState('');
  const [healthStatus, setHealthStatus] = useState<'healthy' | 'vet_cleared' | 'checkup_due' | 'needs_attention'>('healthy');
  const [healthNotes, setHealthNotes] = useState('');
  const [slaughterDate, setSlaughterDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [rfidInput, setRfidInput] = useState('');
  const [mediaPreview, setMediaPreview] = useState<string | null>(null);
  const [mediaIsVideo, setMediaIsVideo] = useState(false);

  // PWA install prompt support ("Add to Home Screen")
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissedInstallHint, setDismissedInstallHint] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Strictly scoped to Indonesia Breeding Programme ONLY
  const breedingAnimals = useMemo(() => {
    return animals.filter(a => {
      const prog = programmes.find(
        p => (a.programme_id && p.id === a.programme_id) ||
          (a.programme && normaliseProgrammeMatch(p.name) === normaliseProgrammeMatch(a.programme)),
      );
      return isBreedingProgramme(a.programme, prog?.supports_weight_timeline);
    });
  }, [animals, programmes]);

  const stats = useMemo(() => {
    const total = breedingAnimals.length;
    const weightOverdue = breedingAnimals.filter(a => isBreedingWeightOverdue(a)).length;
    const healthDue = breedingAnimals.filter(a => isBreedingHealthCheckDue(a)).length;
    const slaughtered = breedingAnimals.filter(a =>
      ['slaughtered', 'processed', 'completed'].includes(a.status),
    ).length;
    return { total, weightOverdue, healthDue, slaughtered };
  }, [breedingAnimals]);

  const filteredAnimals = useMemo(() => {
    const q = search.trim().toLowerCase();
    return breedingAnimals.filter(a => {
      const matchesFilter =
        filter === 'all'
          ? true
          : filter === 'weight_overdue'
            ? isBreedingWeightOverdue(a)
            : filter === 'health_due'
              ? isBreedingHealthCheckDue(a)
              : ['slaughtered', 'processed', 'completed'].includes(a.status);
      if (!matchesFilter) return false;
      if (!q) return true;
      return (
        (a.animal_code || a.animal_ref || '').toLowerCase().includes(q) ||
        (a.order_ref || '').toLowerCase().includes(q) ||
        (a.qurban_name_holder || '').toLowerCase().includes(q) ||
        (a.rfid_tag || '').toLowerCase().includes(q) ||
        (a.tag_number || '').toLowerCase().includes(q)
      );
    });
  }, [breedingAnimals, filter, search]);

  const openAction = (animal: AppAnimal, type: FarmActionType) => {
    setActiveAction({ animal, type });
    setWeightInput(animal.current_weight_kg > 0 ? String(animal.current_weight_kg) : '');
    setWeightNotes('');
    setHealthStatus(animal.health_status ?? 'healthy');
    setHealthNotes(animal.health_notes ?? '');
    setSlaughterDate(animal.slaughter_date || new Date().toISOString().split('T')[0]);
    setRfidInput(animal.rfid_tag || animal.tag_number || '');
    setMediaPreview(animal.photo_url || animal.media_url || null);
    setMediaIsVideo(Boolean(animal.media_url && animal.media_url.startsWith('data:video')));
  };

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      toast('success', 'App installed', 'AIGMS Farm Portal was added to your home screen.');
      setInstallPrompt(null);
    }
  };

  const handleMediaFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      toast('error', 'File too large', 'Please upload a photo or short video under 15 MB.');
      return;
    }
    const isVid = file.type.startsWith('video/');
    setMediaIsVideo(isVid);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setMediaPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const submitAction = () => {
    if (!activeAction) return;
    const { animal, type } = activeAction;
    const code = animal.animal_code || animal.animal_ref;

    if (type === 'weight') {
      const kg = Number(weightInput);
      if (!Number.isFinite(kg) || kg <= 0) {
        toast('error', 'Invalid weight', 'Please enter a valid weight in kg.');
        return;
      }
      const nextHistory = [
        ...(animal.weight_history ?? []),
        { weight_kg: kg, recorded_at: new Date().toISOString(), notes: weightNotes.trim() || undefined },
      ];
      const nextStatus: AnimalStatus =
        rankAnimal(animal.status) < rankAnimal('growing') ? 'growing' : animal.status;
      updateAnimal(animal.id, {
        current_weight_kg: kg,
        weight_history: nextHistory,
        status: nextStatus,
      });
      toast('success', 'Weight saved', `${code} updated to ${kg} kg.`);
      setActiveAction(null);
      return;
    }

    if (type === 'health') {
      const todayIso = new Date().toISOString().split('T')[0];
      const nextStatus: AnimalStatus =
        (healthStatus === 'healthy' || healthStatus === 'vet_cleared') &&
        rankAnimal(animal.status) < rankAnimal('inspection_passed')
          ? 'inspection_passed'
          : animal.status;
      updateAnimal(animal.id, {
        health_status: healthStatus,
        health_notes: healthNotes.trim() || null,
        last_inspection: todayIso,
        status: nextStatus,
      });
      toast('success', 'Health updated', `${code} health recorded as ${healthStatus.replace(/_/g, ' ')}.`);
      setActiveAction(null);
      return;
    }

    if (type === 'media') {
      if (!mediaPreview) {
        toast('error', 'No file selected', 'Please choose a photo or video to upload.');
        return;
      }
      updateAnimal(animal.id, mediaIsVideo ? { media_url: mediaPreview } : { photo_url: mediaPreview });
      toast('success', 'Media uploaded', `${mediaIsVideo ? 'Video' : 'Photo'} saved for ${code}.`);
      setActiveAction(null);
      return;
    }

    if (type === 'slaughter') {
      if (!slaughterDate) {
        toast('error', 'Date required', 'Please select the slaughter date.');
        return;
      }
      updateAnimal(animal.id, {
        slaughter_date: slaughterDate,
        status: 'slaughtered',
      });
      toast('success', 'Slaughter recorded', `${code} marked slaughtered on ${slaughterDate} and synced to the order.`);
      setActiveAction(null);
      return;
    }

    if (type === 'rfid') {
      const tag = rfidInput.trim();
      updateAnimal(animal.id, {
        rfid_tag: tag || null,
        tag_number: tag || animal.tag_number,
      });
      toast('success', 'RFID tag saved', `${code} tag updated to ${tag || 'empty'}.`);
      setActiveAction(null);
    }
  };

  const fullName = `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.trim() || profile?.email || 'Farm Staff';
  const isOnlyFarm = isFarmStaff();

  return (
    <div
      data-testid="farm-portal-page"
      style={{
        minHeight: '100vh',
        background: 'var(--bg-primary, #070d09)',
        color: 'var(--text-primary)',
        paddingBottom: '2.5rem',
      }}
    >
      {/* Top Bar */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'rgba(9, 14, 11, 0.94)',
          backdropFilter: 'blur(12px)',
          borderBottom: '1px solid var(--border-subtle)',
          padding: '0.75rem 1rem',
        }}
      >
        <div style={{ maxWidth: 960, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <img
              src="/logo.jpg"
              alt="Al Ihsan Group"
              style={{ width: 38, height: 38, borderRadius: 10, objectFit: 'cover', border: '1px solid rgba(212,168,50,0.3)' }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                <span>Farm Portal</span>
                <span className="badge badge-teal" style={{ fontSize: '0.68rem' }}>Indonesia Breeding</span>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Signed in as {fullName}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isCloudSyncing}
              onClick={() => void refreshFromCloud()}
              style={{ gap: '0.35rem' }}
            >
              <RefreshCw size={14} />
              {isCloudSyncing ? 'Syncing...' : 'Sync'}
            </button>
            {!isOnlyFarm && (
              <Link to="/admin" className="btn btn-secondary btn-sm" style={{ gap: '0.35rem' }}>
                <ArrowLeft size={14} />
                Admin
              </Link>
            )}
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await signOut();
                navigate('/login', { replace: true });
              }}
              style={{ gap: '0.35rem', color: '#f87171' }}
            >
              <LogOut size={14} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 960, margin: '0 auto', padding: '1rem' }}>
        {/* Save as Home Screen App Banner */}
        {!dismissedInstallHint && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.75rem 1rem',
              borderRadius: 12,
              background: 'rgba(47,168,118,0.09)',
              border: '1px solid rgba(47,168,118,0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', fontSize: '0.8rem', color: 'var(--text-secondary)', flex: '1 1 220px' }}>
              <Smartphone size={18} color="var(--aig-green-300)" style={{ flexShrink: 0 }} />
              <span>
                <strong>Save as Phone App Icon:</strong>{' '}
                {installPrompt
                  ? 'Tap Install App to add AIGMS Farm Portal directly to your home screen.'
                  : 'On iPhone tap Share -> Add to Home Screen. On Android Chrome tap Menu -> Install App.'}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              {installPrompt && (
                <button type="button" className="btn btn-primary btn-sm" onClick={() => void handleInstallClick()}>
                  Install App
                </button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Dismiss install hint"
                onClick={() => setDismissedInstallHint(true)}
              >
                <X size={14} />
              </button>
            </div>
          </div>
        )}

        {/* Farm Summary Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div className="stat-card" style={{ padding: '0.875rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Breeding Animals</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: 'var(--aig-green-300)', marginTop: '0.2rem' }}>{stats.total}</div>
          </div>
          <div className="stat-card" style={{ padding: '0.875rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Weight Overdue</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: stats.weightOverdue > 0 ? '#f59e0b' : 'var(--aig-green-300)', marginTop: '0.2rem' }}>{stats.weightOverdue}</div>
          </div>
          <div className="stat-card" style={{ padding: '0.875rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Health Checkup Due</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: stats.healthDue > 0 ? '#f97316' : 'var(--aig-green-300)', marginTop: '0.2rem' }}>{stats.healthDue}</div>
          </div>
          <div className="stat-card" style={{ padding: '0.875rem' }}>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Slaughtered</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 700, color: '#22c55e', marginTop: '0.2rem' }}>{stats.slaughtered}</div>
          </div>
        </div>

        {/* Search / RFID Lookup + Filter Pills */}
        <div className="card" style={{ padding: '0.875rem', marginBottom: '1rem' }}>
          <div style={{ position: 'relative', marginBottom: '0.75rem' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="form-input"
              data-testid="farm-search-input"
              placeholder="Search Animal Code, Order Ref, Name, or RFID Tag..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{ paddingLeft: '2.25rem' }}
            />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {([
              { id: 'all', label: `All (${stats.total})` },
              { id: 'weight_overdue', label: `Weight Overdue (${stats.weightOverdue})` },
              { id: 'health_due', label: `Health Due (${stats.healthDue})` },
              { id: 'slaughtered', label: `Slaughtered (${stats.slaughtered})` },
            ] as const).map(tab => (
              <button
                key={tab.id}
                type="button"
                className={`btn btn-sm ${filter === tab.id ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Animal Cards */}
        {filteredAnimals.length === 0 ? (
          <div className="card" style={{ padding: '2rem', textAlign: 'center' }} data-testid="farm-empty-state">
            <Sprout size={28} color="var(--aig-green-400)" style={{ margin: '0 auto 0.5rem' }} />
            <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>No Indonesia Breeding animals found</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Only animals mapped to the Indonesia Breeding Programme appear in the Farm Portal.
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
            {filteredAnimals.map(animal => {
              const code = animal.animal_code || animal.animal_ref;
              const weightOverdue = isBreedingWeightOverdue(animal);
              const healthDue = isBreedingHealthCheckDue(animal);
              const displayTag = animal.rfid_tag || animal.tag_number || 'Not tagged';

              return (
                <div
                  key={animal.id}
                  className="card"
                  data-testid={`farm-animal-card-${code}`}
                  style={{ padding: '1rem' }}
                >
                  {/* Card Top Row */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      {animal.photo_url ? (
                        <img
                          src={animal.photo_url}
                          alt={code}
                          style={{ width: 52, height: 52, borderRadius: 10, objectFit: 'cover', border: '1px solid var(--border-subtle)', flexShrink: 0 }}
                        />
                      ) : (
                        <div style={{ width: 52, height: 52, borderRadius: 10, background: 'var(--surface-800)', border: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          <Sprout size={22} color="var(--aig-green-400)" />
                        </div>
                      )}
                      <div>
                        <div style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '1rem', color: 'var(--aig-green-300)' }}>
                          {code}
                        </div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>
                          {animal.qurban_name_holder || 'Unassigned Holder'}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          Order: <strong style={{ color: 'var(--text-secondary)' }}>{animal.order_ref || '-'}</strong> · {animal.animal_type}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="badge badge-green" style={{ textTransform: 'capitalize' }}>
                        {animal.status.replace(/_/g, ' ')}
                      </span>
                      {weightOverdue && (
                        <span className="badge badge-yellow" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <AlertTriangle size={11} /> Weight Due
                        </span>
                      )}
                      {healthDue && (
                        <span className="badge badge-orange" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <HeartPulse size={11} /> Health Due
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick Details Strip */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                      gap: '0.5rem',
                      padding: '0.625rem 0.75rem',
                      borderRadius: 8,
                      background: 'var(--surface-900)',
                      border: '1px solid var(--border-subtle)',
                      marginBottom: '0.875rem',
                      fontSize: '0.78rem',
                    }}
                  >
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Weight: </span>
                      <strong>{animal.current_weight_kg > 0 ? `${animal.current_weight_kg} kg` : 'Not recorded'}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Health: </span>
                      <strong style={{ textTransform: 'capitalize' }}>
                        {animal.health_status ? animal.health_status.replace(/_/g, ' ') : animal.last_inspection ? `Checked ${formatDate(animal.last_inspection)}` : 'Pending'}
                      </strong>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span style={{ color: 'var(--text-muted)' }}>RFID: </span>
                      <strong style={{ fontFamily: 'monospace' }}>{displayTag}</strong>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        style={{ padding: '0.1rem 0.35rem', fontSize: '0.7rem' }}
                        onClick={() => openAction(animal, 'rfid')}
                        data-testid={`farm-btn-rfid-${code}`}
                      >
                        <Tag size={12} /> Edit
                      </button>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Slaughter Date: </span>
                      <strong>{animal.slaughter_date ? formatDate(animal.slaughter_date) : 'Not set'}</strong>
                    </div>
                  </div>

                  {/* 4 Simple Farm Action Buttons */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '0.5rem',
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-secondary"
                      data-testid={`farm-btn-weight-${code}`}
                      onClick={() => openAction(animal, 'weight')}
                      style={{ justifyContent: 'center', gap: '0.45rem', padding: '0.7rem 0.6rem', fontSize: '0.84rem' }}
                    >
                      <Scale size={16} color="var(--aig-green-300)" />
                      <span>Weight Update</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      data-testid={`farm-btn-health-${code}`}
                      onClick={() => openAction(animal, 'health')}
                      style={{ justifyContent: 'center', gap: '0.45rem', padding: '0.7rem 0.6rem', fontSize: '0.84rem' }}
                    >
                      <HeartPulse size={16} color="#f59e0b" />
                      <span>Health Update</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      data-testid={`farm-btn-media-${code}`}
                      onClick={() => openAction(animal, 'media')}
                      style={{ justifyContent: 'center', gap: '0.45rem', padding: '0.7rem 0.6rem', fontSize: '0.84rem' }}
                    >
                      <Camera size={16} color="#60a5fa" />
                      <span>Photo / Video</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      data-testid={`farm-btn-slaughter-${code}`}
                      onClick={() => openAction(animal, 'slaughter')}
                      style={{ justifyContent: 'center', gap: '0.45rem', padding: '0.7rem 0.6rem', fontSize: '0.84rem' }}
                    >
                      <CalendarCheck size={16} />
                      <span>Slaughter Date</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Simple Action Modal */}
      {activeAction && (
        <div className="modal-overlay" onClick={() => setActiveAction(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <div>
                <div className="heading-md">
                  {activeAction.type === 'weight' && 'Weight Update'}
                  {activeAction.type === 'health' && 'Health Update'}
                  {activeAction.type === 'media' && 'Upload Photo / Video'}
                  {activeAction.type === 'slaughter' && 'Record Slaughter Date'}
                  {activeAction.type === 'rfid' && 'Update RFID / Ear Tag'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                  {activeAction.animal.animal_code || activeAction.animal.animal_ref} · {activeAction.animal.qurban_name_holder || activeAction.animal.order_ref}
                </div>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setActiveAction(null)}>
                <X size={18} />
              </button>
            </div>

            <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              {activeAction.type === 'weight' && (
                <>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" htmlFor="farm-weight-input">Current Weight (kg) *</label>
                    <input
                      id="farm-weight-input"
                      data-testid="farm-weight-input"
                      type="number"
                      step="0.1"
                      min="1"
                      className="form-input"
                      placeholder="e.g. 32.5"
                      value={weightInput}
                      onChange={e => setWeightInput(e.target.value)}
                    />
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" htmlFor="farm-weight-notes">Notes (optional)</label>
                    <input
                      id="farm-weight-notes"
                      className="form-input"
                      placeholder="e.g. Monthly check, healthy appetite"
                      value={weightNotes}
                      onChange={e => setWeightNotes(e.target.value)}
                    />
                  </div>
                </>
              )}

              {activeAction.type === 'health' && (
                <>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Health Status *</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      {([
                        { val: 'healthy', label: 'Healthy' },
                        { val: 'vet_cleared', label: 'Vet Cleared' },
                        { val: 'checkup_due', label: 'Checkup Due' },
                        { val: 'needs_attention', label: 'Needs Vet' },
                      ] as const).map(opt => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setHealthStatus(opt.val)}
                          style={{
                            padding: '0.6rem',
                            borderRadius: 8,
                            border: healthStatus === opt.val ? '1px solid var(--aig-green-400)' : '1px solid var(--border-subtle)',
                            background: healthStatus === opt.val ? 'rgba(47,168,118,0.15)' : 'var(--surface-800)',
                            color: healthStatus === opt.val ? 'var(--aig-green-200)' : 'var(--text-secondary)',
                            cursor: 'pointer',
                            fontWeight: healthStatus === opt.val ? 600 : 400,
                            fontSize: '0.82rem',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.35rem',
                          }}
                        >
                          {healthStatus === opt.val && <CheckCircle2 size={13} />}
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" htmlFor="farm-health-notes">Health / Vet Notes</label>
                    <textarea
                      id="farm-health-notes"
                      className="form-input"
                      rows={2}
                      placeholder="e.g. Vaccinated, good condition"
                      value={healthNotes}
                      onChange={e => setHealthNotes(e.target.value)}
                    />
                  </div>
                </>
              )}

              {activeAction.type === 'media' && (
                <>
                  <label
                    htmlFor="farm-media-file"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.5rem',
                      padding: '1.25rem',
                      borderRadius: 10,
                      border: '1px dashed var(--aig-green-400)',
                      background: 'rgba(47,168,118,0.06)',
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    <Upload size={22} color="var(--aig-green-300)" />
                    <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>Tap to take or select Photo / Video</span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>JPG, PNG, MP4, MOV (max 15 MB)</span>
                    <input
                      id="farm-media-file"
                      type="file"
                      accept="image/*,video/*"
                      onChange={handleMediaFileChange}
                      style={{ display: 'none' }}
                    />
                  </label>
                  {mediaPreview && (
                    <div style={{ borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border-subtle)' }}>
                      {mediaIsVideo ? (
                        <video src={mediaPreview} controls style={{ width: '100%', maxHeight: 220, display: 'block' }} />
                      ) : (
                        <img src={mediaPreview} alt="Animal upload preview" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', display: 'block' }} />
                      )}
                    </div>
                  )}
                </>
              )}

              {activeAction.type === 'slaughter' && (
                <>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label" htmlFor="farm-slaughter-date">Date of Slaughter *</label>
                    <input
                      id="farm-slaughter-date"
                      data-testid="farm-slaughter-date-input"
                      type="date"
                      className="form-input"
                      value={slaughterDate}
                      onChange={e => setSlaughterDate(e.target.value)}
                    />
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '0.625rem 0.75rem', borderRadius: 8, background: 'var(--surface-900)' }}>
                    Submitting marks this animal as <strong>Slaughtered</strong> and automatically updates the linked Order status to <strong>Qurban Complete</strong>.
                  </div>
                </>
              )}

              {activeAction.type === 'rfid' && (
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" htmlFor="farm-rfid-input">RFID / Ear Tag Number</label>
                  <input
                    id="farm-rfid-input"
                    data-testid="farm-rfid-input"
                    className="form-input"
                    placeholder="Scan or type RFID / Ear Tag ID"
                    value={rfidInput}
                    onChange={e => setRfidInput(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setActiveAction(null)}>Cancel</button>
              <button type="button" className="btn btn-primary" data-testid="farm-action-submit-btn" onClick={submitAction}>
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
