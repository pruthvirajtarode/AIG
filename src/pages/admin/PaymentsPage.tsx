import React, { useEffect, useState, useCallback, useRef } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Search, CheckCircle2, XCircle, Eye, Clock, X, Upload, Download, ExternalLink, ZoomIn, ZoomOut, FileX, Trash2 } from 'lucide-react';
import { formatCurrency, formatDate, formatDateTime } from '@/lib/utils';
import { formatPaymentMethod, formatServiceType } from '@/lib/orderRules';
import type { PaymentStatus } from '@/lib/database.types';
import { useToast } from '@/contexts/ToastContext';
import { useAppData, type AppPayment as Payment, type AppOrder } from '@/contexts/AppDataContext';

const STATUS_COLOR: Record<PaymentStatus, string> = {
  pending:      'badge-yellow',
  submitted:    'badge-orange',
  under_review: 'badge-orange',
  verified:     'badge-green',
  rejected:     'badge-red',
  refunded:     'badge-gray',
  cancelled:    'badge-gray',
};

const STATUS_LABEL: Record<PaymentStatus, string> = {
  pending:      'Pending',
  submitted:    'Submitted',
  under_review: 'Under Review',
  verified:     'Verified',
  rejected:     'Rejected',
  refunded:     'Refunded',
  cancelled:    'Cancelled',
};

// ── Proof viewer ─────────────────────────────────────────────

function ProofViewer({ payment, onClose }: { payment: Payment; onClose: () => void }) {
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);
  const url = payment.proof_url ?? null;
  const hasProof = !!url;
  const isPdf = !!url && /\.pdf($|\?)/i.test(url);
  const fileName = `${payment.payment_ref}-proof.${isPdf ? 'pdf' : (url?.split('?')[0].split('.').pop() || 'png')}`;

  // Esc closes only the viewer (not the parent modal)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="modal-overlay" style={{ zIndex: 200 }} onClick={e => { e.stopPropagation(); onClose(); }} role="dialog" aria-modal="true" aria-label="Proof of payment">
      <div className="modal modal-lg" style={{ maxWidth: 820 }} onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="heading-md">Proof of Payment</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.125rem' }}>{payment.payment_ref} · {payment.participant}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.375rem' }}>
            {hasProof && url && !failed && !isPdf && (
              <>
                <button type="button" className="btn btn-ghost btn-sm" title="Zoom out" onClick={() => setZoom(z => Math.max(0.5, +(z - 0.25).toFixed(2)))}><ZoomOut size={16} /></button>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', minWidth: 38, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
                <button type="button" className="btn btn-ghost btn-sm" title="Zoom in" onClick={() => setZoom(z => Math.min(3, +(z + 0.25).toFixed(2)))}><ZoomIn size={16} /></button>
              </>
            )}
            <button type="button" className="btn btn-ghost btn-sm" aria-label="Close proof viewer" onClick={onClose}><X size={18} /></button>
          </div>
        </div>
        <div className="modal-body" style={{ background: 'var(--surface-900)', minHeight: 280, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', maxHeight: '65vh' }}>
          {!hasProof || !url || failed ? (
            <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
              <FileX size={36} style={{ margin: '0 auto 0.75rem' }} />
              <div style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>
                {failed ? 'Unable to load proof file' : 'No proof uploaded yet'}
              </div>
              <div style={{ fontSize: '0.8125rem', marginTop: '0.25rem' }}>
                {failed ? 'The file may have expired or been removed.' : 'The participant has not submitted a bank slip for this payment.'}
              </div>
            </div>
          ) : isPdf ? (
            <iframe src={url} title="Payment proof PDF" style={{ width: '100%', height: '60vh', border: 'none', borderRadius: 8, background: '#fff' }} />
          ) : (
            <img
              src={url}
              alt={`Proof of payment ${payment.payment_ref}`}
              onError={() => setFailed(true)}
              style={{ width: `${zoom * 100}%`, maxWidth: zoom <= 1 ? 560 : 'none', borderRadius: 8, transition: 'width 0.15s ease', boxShadow: 'var(--shadow-lg)' }}
            />
          )}
        </div>
        {hasProof && url && !failed && (
          <div className="modal-footer">
            <a className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noopener noreferrer" style={{ gap: '0.375rem' }}>
              <ExternalLink size={14} /> Open in new tab
            </a>
            <a className="btn btn-primary btn-sm" href={url} download={fileName} style={{ gap: '0.375rem' }}>
              <Download size={14} /> Download
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function PaymentDetailModal({ payment, linkedOrder, onClose, onVerify, onReject, onDelete, onUpdate }: {
  payment: Payment;
  linkedOrder?: AppOrder;
  onClose: () => void;
  onVerify: (id: string) => void;
  onReject: (id: string, reason?: string) => void;
  onDelete?: (id: string) => void;
  onUpdate?: (id: string, patch: Partial<Payment>) => void;
}) {
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showProof, setShowProof] = useState(false);
  const [currentProofUrl, setCurrentProofUrl] = useState(payment.proof_url ?? null);

  const isInstallment = payment.method === 'installment' || linkedOrder?.payment_method === 'installment';
  const totalCycles = payment.installment_count || linkedOrder?.installment_count || 3;
  const cyclesPaid = payment.installments_paid ?? linkedOrder?.installments_paid ?? 0;
  const perCycleAmount = payment.amount / totalCycles;
  const totalAmount = payment.amount;
  const amountPaidSoFar = Math.min(totalAmount, cyclesPaid * perCycleAmount);
  const remainingCycles = Math.max(0, totalCycles - cyclesPaid);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast('error', 'File too large', 'Please upload a proof file smaller than 10MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setCurrentProofUrl(result);
      if (onUpdate) {
        onUpdate(payment.id, { proof_url: result });
        toast('success', 'Proof uploaded', `Payment proof uploaded for ${payment.payment_ref}`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal modal-lg" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <div>
            <div className="heading-md">Payment Details</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.125rem' }}>
              {payment.payment_ref} · Order <span style={{ fontFamily: 'monospace', color: 'var(--aig-green-300)' }}>{payment.order_ref}</span>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}><X size={18} /></button>
        </div>
        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }} className="settings-grid-2">
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>Payment Info</div>
              <div className="detail-list">
                {[
                  ['Reference', payment.payment_ref],
                  ['Order Reference', payment.order_ref],
                  ['Participant', payment.participant],
                  ...(linkedOrder ? [
                    ['Programme', linkedOrder.programme],
                    ['Service Type', formatServiceType(linkedOrder.service_type ?? 'qurban')],
                    ['No. of Qurbans', String(linkedOrder.quantity)],
                  ] : []),
                  ['Amount', formatCurrency(payment.amount, payment.currency)],
                  ['Method', formatPaymentMethod(payment.method) + (payment.method === 'installment' && payment.installment_count ? ` (${payment.installments_paid ?? 0}/${payment.installment_count} paid)` : '')],
                  ['Bank', payment.bank || '-'],
                  ['Status', STATUS_LABEL[payment.status]],
                ].map(([k, v]) => (
                  <div key={k} className="detail-row">
                    <div className="detail-key">{k}</div>
                    <div className="detail-val">{v}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>Timeline</div>
              <div className="detail-list">
                {[
                  ['Submitted', payment.submitted_at ? formatDateTime(payment.submitted_at) : '-'],
                  ['Verified', payment.verified_at ? formatDateTime(payment.verified_at) : '-'],
                  ['Notes', payment.notes || '-'],
                  ...(payment.rejection_reason ? [['Rejection Reason', payment.rejection_reason]] : []),
                ].map(([k, v]) => (
                  <div key={k} className="detail-row">
                    <div className="detail-key">{k}</div>
                    <div className="detail-val">{v}</div>
                  </div>
                ))}
              </div>

              {/* Proof upload area */}
              <div style={{ marginTop: '1.25rem', padding: '1rem', background: 'var(--surface-700)', borderRadius: 8, border: '1px dashed var(--border-default)', textAlign: 'center' }}>
                <Upload size={20} color="var(--text-muted)" style={{ margin: '0 auto 0.5rem' }} />
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>Bank slip / proof of payment</div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  style={{ display: 'none' }}
                  onChange={handleFileChange}
                />
                <div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'center', marginTop: '0.5rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    style={{ gap: '0.35rem' }}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <Upload size={13} /> {currentProofUrl ? 'Change Proof' : 'Upload Proof'}
                  </button>
                  <button
                    type="button"
                    id="view-proof-btn"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setShowProof(true)}
                  >
                    View Proof
                  </button>
                </div>
                {currentProofUrl && (
                  <div style={{ fontSize: '0.72rem', color: 'var(--aig-green-400)', marginTop: '0.35rem' }}>
                    ✓ Proof attached
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Installment Progress Tracking at a Glance */}
          {isInstallment && (
            <div style={{
              marginTop: '1.25rem',
              padding: '1rem',
              borderRadius: 10,
              background: 'rgba(47,168,118,0.08)',
              border: '1.5px solid rgba(47,168,118,0.25)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--aig-green-300)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Installment Tracking ({totalCycles} Cycles)
                </span>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: cyclesPaid >= totalCycles ? 'var(--success)' : 'var(--orange)' }}>
                  {cyclesPaid} of {totalCycles} Cycles Paid ({Math.round((cyclesPaid / totalCycles) * 100)}%)
                </span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: '0.5rem', marginBottom: '0.75rem', fontSize: '0.75rem' }}>
                <div style={{ padding: '0.5rem', background: 'var(--surface-900)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--text-muted)' }}>Per Cycle</div>
                  <div style={{ fontWeight: 700, color: '#fff' }}>{formatCurrency(perCycleAmount, payment.currency)}</div>
                </div>
                <div style={{ padding: '0.5rem', background: 'var(--surface-900)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--text-muted)' }}>Paid to Date</div>
                  <div style={{ fontWeight: 700, color: 'var(--aig-green-300)' }}>{formatCurrency(amountPaidSoFar, payment.currency)}</div>
                </div>
                <div style={{ padding: '0.5rem', background: 'var(--surface-900)', borderRadius: 6 }}>
                  <div style={{ color: 'var(--text-muted)' }}>Remaining</div>
                  <div style={{ fontWeight: 700, color: remainingCycles > 0 ? 'var(--orange)' : 'var(--success)' }}>
                    {formatCurrency(Math.max(0, totalAmount - amountPaidSoFar), payment.currency)} ({remainingCycles} cycles)
                  </div>
                </div>
              </div>
              {/* Visual cycle tabs */}
              <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.75rem' }}>
                {Array.from({ length: totalCycles }, (_, idx) => {
                  const isCyclePaid = idx < cyclesPaid;
                  return (
                    <div
                      key={idx}
                      style={{
                        flex: 1,
                        padding: '0.4rem',
                        borderRadius: 6,
                        textAlign: 'center',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        background: isCyclePaid ? 'var(--aig-green-500)' : 'var(--surface-800)',
                        color: isCyclePaid ? '#fff' : 'var(--text-muted)',
                        border: isCyclePaid ? '1px solid var(--aig-green-400)' : '1px solid var(--border-subtle)',
                      }}
                    >
                      Cycle {idx + 1} {isCyclePaid ? '✓' : 'Pending'}
                    </div>
                  );
                })}
              </div>
              {cyclesPaid < totalCycles && onUpdate && (
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  style={{ width: '100%', gap: '0.35rem', justifyContent: 'center' }}
                  onClick={() => {
                    const nextCycles = cyclesPaid + 1;
                    onUpdate(payment.id, {
                      installments_paid: nextCycles,
                      status: nextCycles >= totalCycles ? 'verified' : payment.status,
                      verified_at: nextCycles >= totalCycles ? (new Date()).toISOString() : payment.verified_at,
                    });
                    toast('success', 'Installment Recorded', `Cycle ${nextCycles} of ${totalCycles} recorded for ${payment.payment_ref}`);
                  }}
                >
                  <CheckCircle2 size={14} /> Record Cycle {cyclesPaid + 1} Payment ({formatCurrency(perCycleAmount, payment.currency)})
                </button>
              )}
            </div>
          )}

          {['pending', 'submitted', 'under_review', 'rejected'].includes(payment.status) ? (
            <div style={{ marginTop: '1.5rem', padding: '1rem', background: 'var(--surface-700)', borderRadius: 8 }}>
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', fontWeight: 600 }}>Review Action</div>
              <div className="form-group" style={{ marginBottom: '0.75rem' }}>
                <label className="form-label">Rejection Reason (if applicable)</label>
                <textarea
                  className="form-input"
                  rows={2}
                  placeholder="State reason for rejection..."
                  style={{ resize: 'none' }}
                  value={rejectReason}
                  onChange={e => setRejectReason(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <button
                  className="btn btn-primary"
                  style={{ gap: '0.5rem' }}
                  onClick={() => { onVerify(payment.id); onClose(); toast('success', 'Payment verified!', `${payment.payment_ref} has been verified.`); }}
                >
                  <CheckCircle2 size={15} /> Verify Payment
                </button>
                {payment.status !== 'rejected' && (
                  <button
                    className="btn btn-danger"
                    onClick={() => {
                      if (!rejectReason.trim()) { toast('warning', 'Reason required', 'Please state a reason for rejection'); return; }
                      onReject(payment.id, rejectReason); onClose();
                      toast('error', 'Payment rejected', `${payment.payment_ref}: ${rejectReason}`);
                    }}
                  >
                    <XCircle size={15} /> Reject
                  </button>
                )}
              </div>
            </div>
          ) : null}

          {onDelete && (
            <div style={{ marginTop: '1.25rem', paddingTop: '1rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {payment.status === 'cancelled'
                  ? 'Cancelled payment record. Deleting cleans it from the system.'
                  : 'Deleting a payment will automatically update the linked order back to pending payment.'}
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                style={{ color: 'var(--danger)', gap: '0.35rem' }}
                onClick={() => {
                  if (window.confirm(`Permanently delete payment ${payment.payment_ref}? Linked order status will update accordingly.`)) {
                    onDelete(payment.id);
                    onClose();
                    toast('success', 'Payment deleted', `Payment ${payment.payment_ref} removed. Linked order status synced.`);
                  }
                }}
              >
                <Trash2 size={14} /> Delete Payment
              </button>
            </div>
          )}
        </div>
      </div>
      {showProof && <ProofViewer payment={payment} onClose={() => setShowProof(false)} />}
    </div>
  );
}

export function PaymentsPage() {
  usePageTitle('Payments');
  const { toast } = useToast();
  const { payments, orders, verifyPayment, rejectPayment, deletePayment, updatePayment } = useAppData();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const isPaymentCancelled = useCallback((p: Payment) => {
    if (p.status === 'cancelled') return true;
    const linkedOrder = orders.find(o => o.order_ref === p.order_ref);
    if (linkedOrder && linkedOrder.status === 'cancelled') return true;
    return false;
  }, [orders]);

  const cancelledCount = payments.filter(isPaymentCancelled).length;
  const livePayments = payments.filter(p => !isPaymentCancelled(p));

  const selected = selectedId ? payments.find(p => p.id === selectedId) ?? null : null;
  const selectedOrder = selected ? orders.find(o => o.order_ref === selected.order_ref) : undefined;

  const filtered = payments.filter(p => {
    const isCancelled = isPaymentCancelled(p);
    if (statusFilter === 'cancelled') {
      if (!isCancelled) return false;
    } else if (statusFilter === 'pending_review') {
      if (isCancelled) return false;
      if (p.status !== 'submitted' && p.status !== 'under_review') return false;
    } else {
      if (!showCancelled && isCancelled) return false;
      if (statusFilter && p.status !== statusFilter) return false;
    }
    const q = search.toLowerCase();
    const matchSearch =
      !q ||
      p.payment_ref.toLowerCase().includes(q) ||
      p.participant.toLowerCase().includes(q) ||
      p.order_ref.toLowerCase().includes(q) ||
      formatPaymentMethod(p.method).toLowerCase().includes(q);
    return matchSearch;
  });

  const pendingReview = livePayments.filter(p => p.status === 'submitted' || p.status === 'under_review').length;
  const totalCollected = livePayments.filter(p => p.status === 'verified').reduce((a, p) => a + p.amount, 0);
  const verifiedCount = livePayments.filter(p => p.status === 'verified').length;
  const rejectedCount = livePayments.filter(p => p.status === 'rejected').length;

  return (
    <div className="page-content animate-fadeInUp">
      {selected && (
        <PaymentDetailModal
          payment={selected}
          linkedOrder={selectedOrder}
          onClose={() => setSelectedId(null)}
          onVerify={verifyPayment}
          onReject={rejectPayment}
          onDelete={deletePayment}
          onUpdate={updatePayment}
        />
      )}

      <div className="page-header page-header-row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="page-title">Payments</h1>
          <p className="page-subtitle">Review and verify payment submissions</p>
        </div>
        {pendingReview > 0 && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setStatusFilter('pending_review');
              const first = livePayments.find(p => p.status === 'submitted' || p.status === 'under_review');
              if (first) setSelectedId(first.id);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.625rem 1rem',
              background: statusFilter === 'pending_review' ? 'rgba(234,179,8,0.25)' : 'var(--warning-bg)',
              border: statusFilter === 'pending_review' ? '1.5px solid var(--warning)' : '1px solid rgba(234,179,8,0.25)',
              borderRadius: 8,
              cursor: 'pointer',
            }}
            title="Click to view and review payment needing attention"
          >
            <Clock size={16} color="var(--warning)" />
            <span style={{ fontSize: '0.875rem', color: 'var(--warning)', fontWeight: 600 }}>{pendingReview} awaiting review - click to review</span>
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="stats-grid" style={{ marginBottom: '1.25rem' }}>
        {[
          {
            label: 'Total Collected',
            value: `SGD ${totalCollected.toLocaleString()}`,
            sub: cancelledCount > 0 ? `+ ${cancelledCount} cancelled` : 'All payments live',
            color: 'var(--aig-green-400)',
            filter: 'verified',
          },
          { label: 'Pending Review', value: String(pendingReview), sub: 'Awaiting review', color: 'var(--warning)', filter: 'pending_review' },
          { label: 'Verified',       value: String(verifiedCount), sub: 'Payment verified', color: 'var(--success)', filter: 'verified' },
          { label: 'Rejected',       value: String(rejectedCount), sub: 'Action required', color: 'var(--danger)', filter: 'rejected' },
        ].map(s => {
          const isActive = statusFilter === s.filter;
          return (
            <div
              key={s.label}
              className="stat-card"
              style={{
                padding: '1rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                border: isActive ? '1.5px solid var(--aig-green-400)' : '1px solid var(--border-subtle)',
                background: isActive ? 'rgba(47,168,118,0.08)' : undefined,
              }}
              onClick={() => setStatusFilter(prev => prev === s.filter ? '' : s.filter)}
              title={`Click to filter by ${s.label}`}
            >
              <div className="stat-value" style={{ fontSize: '1.375rem', color: s.color }}>{s.value}</div>
              <div className="stat-label">{s.label}</div>
              {s.sub && (
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {s.sub}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="filter-bar">
        <div className="search-bar">
          <Search className="search-icon" size={15} />
          <input
            id="payments-search"
            type="search"
            className="form-input"
            placeholder="Search payments..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ height: 38 }}
          />
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            { id: '',               label: !showCancelled ? `Live Payments (${livePayments.length})` : `All Payments (${payments.length})` },
            { id: 'pending_review', label: `Pending Review (${pendingReview})` },
            { id: 'verified',       label: `Verified (${verifiedCount})` },
            { id: 'pending',        label: `Pending Payment (${livePayments.filter(p => p.status === 'pending').length})` },
            { id: 'rejected',       label: `Rejected (${rejectedCount})` },
            ...(cancelledCount > 0 ? [{ id: 'cancelled', label: `Cancelled (${cancelledCount})` }] : []),
          ].map(tab => {
            const isTabActive = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                className={`btn btn-sm ${isTabActive ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setStatusFilter(tab.id)}
              >
                {tab.label}
              </button>
            );
          })}
          {statusFilter !== 'cancelled' && cancelledCount > 0 && (
            <button
              type="button"
              className={`btn btn-sm ${showCancelled ? 'btn-outline-green' : 'btn-ghost'}`}
              onClick={() => setShowCancelled(s => !s)}
              data-testid="toggle-show-cancelled-payments-btn"
              title="Toggle whether cancelled payments appear in Live Payments"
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
                <th>Payment Ref</th>
                <th>Order Reference</th>
                <th>Participant</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Status</th>
                <th>Submitted</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state" style={{ padding: '3rem 2rem' }}>
                      <div className="empty-icon"><Search size={22} color="var(--text-muted)" /></div>
                      <h3>{payments.length ? 'No payments match your filter' : 'No payments yet'}</h3>
                      <p>{payments.length ? 'Try selecting a different status or clearing the search.' : 'Payments appear here automatically when orders are created.'}</p>
                    </div>
                  </td>
                </tr>
              ) : filtered.map(p => (
                <tr key={p.id}>
                  <td>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--aig-green-300)' }}>
                      {p.payment_ref}
                    </span>
                  </td>
                  <td>
                    <span style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {p.order_ref}
                    </span>
                  </td>
                  <td style={{ fontWeight: 500 }}>{p.participant}</td>
                  <td style={{ fontWeight: 600 }}>{formatCurrency(p.amount, p.currency)}</td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                    {formatPaymentMethod(p.method)}
                    {p.method === 'installment' && p.installment_count
                      ? ` (${p.installments_paid ?? 0}/${p.installment_count})`
                      : ''}
                  </td>
                  <td>
                    <span className={`badge ${STATUS_COLOR[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
                    {p.submitted_at ? formatDate(p.submitted_at) : '-'}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '0.375rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                      {(p.status === 'submitted' || p.status === 'under_review') && (
                        <>
                          <button className="btn btn-sm" style={{ background: 'var(--success-bg)', color: 'var(--success)', border: '1px solid rgba(34,197,94,0.2)', gap: '0.25rem' }} onClick={() => setSelectedId(p.id)}>
                            <CheckCircle2 size={13} /> Verify
                          </button>
                        </>
                      )}
                      <button className="btn btn-ghost btn-sm" onClick={() => setSelectedId(p.id)} title="View details">
                        <Eye size={14} />
                      </button>
                      <button
                        className="btn btn-ghost btn-sm"
                        style={{ color: 'var(--danger)' }}
                        title="Delete payment"
                        onClick={() => {
                          if (window.confirm(`Permanently delete payment ${p.payment_ref}? Linked order will update automatically.`)) {
                            deletePayment(p.id);
                            toast('success', 'Payment deleted', `Payment ${p.payment_ref} removed. Linked order status synced.`);
                          }
                        }}
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ padding: '0.875rem 1.25rem', borderTop: '1px solid var(--border-subtle)', fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
          Showing {filtered.length} of {payments.length} payments
        </div>
      </div>
    </div>
  );
}
