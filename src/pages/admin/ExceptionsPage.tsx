import React, { useState } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Search, CheckCircle2, Clock, X, User, ShieldCheck, UserPlus, Link2, Save } from 'lucide-react';
import { formatRelativeTime } from '@/lib/utils';
import type { ExceptionSeverity, ExceptionStatus } from '@/lib/database.types';
import { useToast } from '@/contexts/ToastContext';
import {
  useAppData,
  type AppException as ExceptionItem,
  type AppOrder,
  type AppParticipant,
} from '@/contexts/AppDataContext';
import { participantFullName } from '@/lib/orderRules';

const SEVERITY_BADGE: Record<ExceptionSeverity, string> = {
  low:      'badge-blue',
  medium:   'badge-yellow',
  high:     'badge-orange',
  critical: 'badge-red',
};

const STATUS_BADGE: Record<ExceptionStatus, string> = {
  open:        'badge-red',
  in_progress: 'badge-orange',
  resolved:    'badge-green',
  dismissed:   'badge-gray',
  escalated:   'badge-purple',
};

const STATUS_LABEL: Record<ExceptionStatus, string> = {
  open:        'Open',
  in_progress: 'In Progress',
  resolved:    'Resolved',
  dismissed:   'Dismissed',
  escalated:   'Escalated',
};

function ExceptionModal({
  exception: ex,
  orders,
  participants,
  onClose,
  onResolve,
  onAssign,
  onResolveParticipant,
}: {
  exception: ExceptionItem;
  orders: AppOrder[];
  participants: AppParticipant[];
  onClose: () => void;
  onResolve: (id: string, resolution?: string) => void;
  onAssign: (id: string, person: string) => void;
  onResolveParticipant: (
    exceptionId: string,
    action: {
      mode: 'update_order' | 'link_existing' | 'create_separate_portal';
      orderName?: string;
      email?: string;
      contactNumber?: string;
      notes?: string;
    },
  ) => void;
}) {
  const { toast } = useToast();
  const [assignee, setAssignee] = useState(ex.assigned_to || '');
  const [resolutionNotes, setResolutionNotes] = useState('');

  // Locate linked order & existing participant for Participant exceptions
  const refFromTitle = ex.title.match(/\((ORD-[A-Z0-9-]+)\)/i)?.[1] || '';
  const targetOrderRef = ex.related_entity === 'order' ? ex.related_entity_id : refFromTitle;
  const linkedOrder = targetOrderRef
    ? orders.find(o => o.order_ref.toUpperCase() === targetOrderRef.toUpperCase())
    : undefined;
  const existingParticipant = linkedOrder?.participant_id
    ? participants.find(p => p.id === linkedOrder.participant_id)
    : undefined;
  const existingParticipantName = existingParticipant ? participantFullName(existingParticipant) : '';

  const [editOrderName, setEditOrderName] = useState(linkedOrder?.participant || '');
  const [editPhone, setEditPhone] = useState(linkedOrder?.contact_number || '');
  const [editEmail, setEditEmail] = useState(linkedOrder?.email || '');

  const isActionable = ex.status === 'open' || ex.status === 'in_progress';
  const isParticipantException = ex.category === 'Participant';
  const showParticipantControls = isParticipantException && Boolean(linkedOrder);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: ex.severity === 'critical' ? 'var(--danger)' : ex.severity === 'high' ? 'var(--orange)' : ex.severity === 'medium' ? 'var(--warning)' : 'var(--info)', flexShrink: 0 }} />
            <div className="heading-md">{ex.title}</div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
            <span className={`badge ${SEVERITY_BADGE[ex.severity]}`}>{ex.severity.toUpperCase()}</span>
            <span className={`badge ${STATUS_BADGE[ex.status]}`}>{STATUS_LABEL[ex.status]}</span>
            <span className="badge badge-gray">{ex.category}</span>
          </div>

          <div style={{ padding: '1rem', background: 'var(--surface-700)', borderRadius: 8, marginBottom: '1rem', fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.7 }}>
            {ex.description}
          </div>

          <div className="detail-list">
            {([
              ['Related Entity', `${ex.related_entity} · ${ex.related_entity_id}`],
              ['Assigned To', ex.assigned_to || 'Unassigned'],
              ['Reported', formatRelativeTime(ex.created_at)],
              ...(ex.resolution ? [['Resolution', ex.resolution]] : []),
            ] as [string, string][]).map(([k, v]) => (
              <div key={k} className="detail-row">
                <div className="detail-key">{k}</div>
                <div className="detail-val">{v}</div>
              </div>
            ))}
          </div>

          {/* Admin Manual Resolution Panel for Participant / Order Name Mismatch Exceptions */}
          {showParticipantControls && linkedOrder && (
            <div
              style={{
                marginTop: '1.25rem',
                padding: '1rem',
                background: 'rgba(212, 168, 50, 0.06)',
                border: '1px solid rgba(212, 168, 50, 0.3)',
                borderRadius: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.75rem' }}>
                <ShieldCheck size={16} color="#d4a832" />
                <div style={{ fontWeight: 700, fontSize: '0.875rem', color: '#f5d77a' }}>
                  Admin Manual Resolution — Full Authority ({linkedOrder.order_ref})
                </div>
              </div>

              {existingParticipant && (
                <div
                  style={{
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    padding: '0.625rem 0.75rem',
                    background: 'rgba(255,255,255,0.04)',
                    borderRadius: 8,
                    marginBottom: '0.9rem',
                    lineHeight: 1.5,
                  }}
                >
                  <strong>Existing Participant Portal:</strong> {existingParticipantName} ({existingParticipant.participant_ref}) ·{' '}
                  {existingParticipant.email} · {existingParticipant.phone || existingParticipant.contact_number}
                </div>
              )}

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '0.75rem',
                  marginBottom: '0.9rem',
                }}
              >
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="ex-edit-order-name">Order Name</label>
                  <input
                    id="ex-edit-order-name"
                    type="text"
                    className="form-input"
                    value={editOrderName}
                    onChange={e => setEditOrderName(e.target.value)}
                    placeholder="Order participant name"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="ex-edit-contact">Contact Number</label>
                  <input
                    id="ex-edit-contact"
                    type="tel"
                    className="form-input"
                    value={editPhone}
                    onChange={e => setEditPhone(e.target.value)}
                    placeholder="Contact number"
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" htmlFor="ex-edit-email">Email Address</label>
                  <input
                    id="ex-edit-email"
                    type="email"
                    className="form-input"
                    value={editEmail}
                    onChange={e => setEditEmail(e.target.value)}
                    placeholder="Email address"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ gap: '0.4rem' }}
                  onClick={() => {
                    if (!editOrderName.trim()) {
                      toast('warning', 'Order Name required', 'Please enter an Order Name before saving.');
                      return;
                    }
                    onResolveParticipant(ex.id, {
                      mode: 'update_order',
                      orderName: editOrderName.trim(),
                      contactNumber: editPhone.trim(),
                      email: editEmail.trim(),
                      notes: resolutionNotes.trim() || undefined,
                    });
                    toast('success', 'Order updated & exception resolved ✓', `${linkedOrder.order_ref} updated manually by admin.`);
                    onClose();
                  }}
                >
                  <Save size={13} /> Save Manual Edit &amp; Resolve
                </button>

                {existingParticipant && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ gap: '0.4rem' }}
                    onClick={() => {
                      onResolveParticipant(ex.id, {
                        mode: 'link_existing',
                        orderName: existingParticipantName,
                        notes: resolutionNotes.trim() || undefined,
                      });
                      toast(
                        'success',
                        'Linked to existing portal ✓',
                        `${linkedOrder.order_ref} linked under "${existingParticipantName}" (no separate portal created).`,
                      );
                      onClose();
                    }}
                  >
                    <Link2 size={13} /> Link to Existing Portal ({existingParticipantName})
                  </button>
                )}

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ gap: '0.4rem', borderColor: 'rgba(212,168,50,0.45)', color: '#f5d77a' }}
                  onClick={() => {
                    if (!editOrderName.trim()) {
                      toast('warning', 'Order Name required', 'Please enter a name for the new participant portal.');
                      return;
                    }
                    onResolveParticipant(ex.id, {
                      mode: 'create_separate_portal',
                      orderName: editOrderName.trim(),
                      contactNumber: editPhone.trim(),
                      email: editEmail.trim(),
                      notes: resolutionNotes.trim() || undefined,
                    });
                    toast(
                      'success',
                      'Separate participant portal created ✓',
                      `Dedicated portal provisioned for "${editOrderName.trim()}" on ${linkedOrder.order_ref}.`,
                    );
                    onClose();
                  }}
                >
                  <UserPlus size={13} /> Create Separate Portal for {editOrderName.trim() || 'Order'}
                </button>
              </div>
            </div>
          )}

          {isParticipantException && !linkedOrder && (
            <div
              style={{
                marginTop: '1rem',
                padding: '0.75rem 1rem',
                background: 'rgba(255,255,255,0.03)',
                border: '1px solid rgba(255,255,255,0.08)',
                borderRadius: 8,
                fontSize: '0.8125rem',
                color: 'var(--text-muted)',
              }}
            >
              Linked order <strong>{targetOrderRef || ex.related_entity_id}</strong> is no longer in the active Orders list (deleted or archived).
            </div>
          )}

          {isActionable ? (
            <div style={{ marginTop: '1.25rem' }}>
              <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                <label className="form-label">Resolution Notes</label>
                <textarea className="form-input" rows={3} placeholder="Describe how this exception was resolved..." style={{ resize: 'none' }}
                  value={resolutionNotes} onChange={e => setResolutionNotes(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Assign To</label>
                <select className="form-input form-select" value={assignee} onChange={e => setAssignee(e.target.value)}>
                  <option value="">Select staff member</option>
                  <option>Ahmad Salihin</option>
                  <option>Operations Admin</option>
                  <option>D3 Technical Admin</option>
                </select>
              </div>
            </div>
          ) : null}
        </div>
        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>Close</button>
          {isActionable && (
            <>
              <button className="btn btn-secondary" style={{ gap: '0.5rem' }}
                onClick={() => {
                  if (!assignee) { toast('warning', 'Select a staff member', 'Please select who to assign this exception to'); return; }
                  onAssign(ex.id, assignee);
                  toast('info', 'Exception assigned', `${ex.title.slice(0, 30)}... assigned to ${assignee}`);
                  onClose();
                }}>
                <User size={14} /> Assign
              </button>
              <button className="btn btn-primary" style={{ gap: '0.5rem' }}
                onClick={() => {
                  onResolve(ex.id, resolutionNotes);
                  toast('success', 'Exception resolved ✓', `${ex.title.slice(0, 40)}... marked as resolved`);
                  onClose();
                }}>
                <CheckCircle2 size={14} /> Mark Resolved
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function ExceptionsPage() {
  usePageTitle('Exceptions');
  const {
    exceptions,
    orders,
    participants,
    resolveException: ctxResolve,
    assignException: ctxAssign,
    resolveParticipantException: ctxResolveParticipant,
  } = useAppData();
  const [search, setSearch] = useState('');
  const [severityFilter, setSeverityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('open');
  const [selected, setSelected] = useState<ExceptionItem | null>(null);

  const resolveException = (id: string, resolution?: string) => { ctxResolve(id, resolution); };
  const assignException = (id: string, person: string) => { ctxAssign(id, person); };

  const filtered = exceptions.filter(e => {
    const matchSearch = e.title.toLowerCase().includes(search.toLowerCase()) || e.category.toLowerCase().includes(search.toLowerCase());
    const matchSeverity = !severityFilter || e.severity === severityFilter;
    const matchStatus = !statusFilter || e.status === statusFilter;
    return matchSearch && matchSeverity && matchStatus;
  });

  return (
    <div className="page-content animate-fadeInUp">
      {selected && (
        <ExceptionModal
          exception={selected}
          orders={orders}
          participants={participants}
          onClose={() => setSelected(null)}
          onResolve={resolveException}
          onAssign={assignException}
          onResolveParticipant={ctxResolveParticipant}
        />
      )}

      <div className="page-header">
        <h1 className="page-title">Exceptions</h1>
        <p className="page-subtitle">Track, manually edit, and resolve operational &amp; participant exceptions</p>
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        {[
          { label: 'Total',    value: String(exceptions.length), color: 'var(--text-secondary)' },
          { label: 'Critical', value: String(exceptions.filter(e => e.severity === 'critical').length), color: 'var(--danger)' },
          { label: 'High',     value: String(exceptions.filter(e => e.severity === 'high').length), color: 'var(--orange)' },
          { label: 'Open',     value: String(exceptions.filter(e => e.status === 'open').length), color: 'var(--warning)' },
          { label: 'Resolved', value: String(exceptions.filter(e => e.status === 'resolved').length), color: 'var(--success)' },
        ].map(s => (
          <div key={s.label} className="stat-card" style={{ padding: '1rem' }}>
            <div className="stat-value" style={{ fontSize: '1.375rem', color: s.color }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="search-bar">
          <Search className="search-icon" size={15} />
          <input id="exceptions-search" type="search" className="form-input" placeholder="Search exceptions..." value={search} onChange={e => setSearch(e.target.value)} style={{ height: 38 }} />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {(['', 'open', 'in_progress', 'resolved', 'escalated'] as const).map(s => (
            <button key={s} className={`btn btn-sm ${statusFilter === s ? 'btn-primary' : 'btn-secondary'}`} onClick={() => setStatusFilter(s)}>
              {s === '' ? 'All' : STATUS_LABEL[s as ExceptionStatus]}
            </button>
          ))}
        </div>
      </div>

      {/* Exception Cards */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
        {filtered.map(ex => (
          <div
            key={ex.id}
            className="card card-hover"
            style={{ cursor: 'pointer', borderLeft: `3px solid ${ex.severity === 'critical' ? 'var(--danger)' : ex.severity === 'high' ? 'var(--orange)' : ex.severity === 'medium' ? 'var(--warning)' : 'var(--info)'}` }}
            onClick={() => setSelected(ex)}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', marginBottom: '0.375rem', flexWrap: 'wrap' }}>
                  <span className={`badge ${SEVERITY_BADGE[ex.severity]}`}>{ex.severity.toUpperCase()}</span>
                  <span className="badge badge-gray" style={{ fontSize: '0.7rem' }}>{ex.category}</span>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <Clock size={11} /> {formatRelativeTime(ex.created_at)}
                  </span>
                </div>
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.375rem' }}>{ex.title}</div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {ex.description}
                </div>
                {ex.assigned_to && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--aig-green-400)', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                    <User size={11} /> Assigned to {ex.assigned_to}
                  </div>
                )}
              </div>
              <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.45rem' }}>
                <span className={`badge ${STATUS_BADGE[ex.status]}`}>{STATUS_LABEL[ex.status]}</span>
                {ex.category === 'Participant' && (
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      color: '#f5d77a',
                      background: 'rgba(212,168,50,0.12)',
                      border: '1px solid rgba(212,168,50,0.35)',
                      borderRadius: 6,
                      padding: '0.2rem 0.5rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <ShieldCheck size={12} /> Manual Edit
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="empty-state">
            <div className="empty-icon"><CheckCircle2 size={24} color="var(--success)" /></div>
            <h3>No exceptions found</h3>
            <p>All clear! No exceptions match your current filters.</p>
          </div>
        )}
      </div>
    </div>
  );
}
