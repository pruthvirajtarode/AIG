import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mail, Phone, User, Hash, ShieldAlert, ArrowRight, LayoutDashboard } from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import type { PortalSignInInput } from '@/hooks/usePortalSession';

interface ParticipantSignInCardProps {
  title?: string;
  subtitle?: string;
  onSuccess?: (name?: string) => void;
  signIn: (input: PortalSignInInput) => Promise<{ success: boolean; error?: string; name?: string }>;
  isStaffUser?: boolean;
  actionLabel?: string;
}

export function ParticipantSignInCard({
  title = 'Participant Portal Access',
  subtitle = 'Enter your Order Name, Contact Number, and Email Address — or your direct Order Reference — to access your unique booking, track real-time status updates, and download your official digital certificates.',
  onSuccess,
  signIn,
  isStaffUser = false,
  actionLabel = 'Access Order Portal',
}: ParticipantSignInCardProps) {
  const [mode, setMode] = useState<'order_identity' | 'order_ref'>('order_identity');
  const [orderName, setOrderName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [orderRef, setOrderRef] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const { toast } = useToast();
  const navigate = useNavigate();

  const canSubmit =
    mode === 'order_identity'
      ? Boolean(orderName.trim() && contactNumber.trim() && email.trim())
      : Boolean(orderRef.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      setErrorMsg(
        mode === 'order_identity'
          ? 'Please enter your Order Name, Contact Number, and Email Address.'
          : 'Please enter your Order Reference (e.g. ORD-10010).',
      );
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const payload: PortalSignInInput =
        mode === 'order_identity'
          ? {
              orderName: orderName.trim(),
              contactNumber: contactNumber.trim(),
              email: email.trim(),
            }
          : orderRef.trim();

      const res = await signIn(payload);
      if (res.success) {
        toast('success', `Welcome${res.name ? `, ${res.name}` : ''}!`, 'Your unique order portal has been loaded.');
        if (onSuccess) onSuccess(res.name);
      } else {
        setErrorMsg(res.error || 'No matching booking found. Please verify your Order Name, Contact Number, and Email.');
      }
    } catch {
      setErrorMsg('Unable to verify at this moment. Please check your internet connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 620,
        margin: '2rem auto',
        padding: 'clamp(1.25rem, 3.5vw, 2.25rem)',
        background: 'linear-gradient(160deg, rgba(16,28,20,0.85) 0%, rgba(10,18,12,0.95) 100%)',
        border: '1px solid rgba(212,168,50,0.3)',
        borderRadius: 16,
        boxShadow: '0 12px 40px rgba(0,0,0,0.5), 0 0 30px rgba(212,168,50,0.06)',
      }}
    >
      {/* Staff preview banner if logged in as staff */}
      {isStaffUser && (
        <div
          style={{
            padding: '0.75rem 1rem',
            background: 'rgba(212,168,50,0.1)',
            border: '1px solid rgba(212,168,50,0.25)',
            borderRadius: 10,
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <ShieldAlert size={18} color="#d4a832" />
            <span style={{ fontSize: '0.8125rem', color: '#f5f0e8' }}>
              <strong>Staff View:</strong> Enter a participant&apos;s Order Name, Contact Number &amp; Email (or Order Reference) to preview their unique order portal.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('/admin')}
            className="btn btn-secondary btn-sm"
            style={{ gap: '0.375rem', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
          >
            <LayoutDashboard size={13} />
            Return to Admin Panel
          </button>
        </div>
      )}

      {/* Brand Header */}
      <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: 14,
            overflow: 'hidden',
            margin: '0 auto 1rem',
            border: '1px solid rgba(212,168,50,0.35)',
            boxShadow: '0 0 25px rgba(212,168,50,0.15)',
          }}
        >
          <img
            src="/logo.jpg"
            alt="Al Ihsan Group"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
        </div>
        <div
          style={{
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            fontSize: '1.25rem',
            fontWeight: 700,
            color: '#d4a832',
            letterSpacing: '0.01em',
            marginBottom: '0.375rem',
          }}
        >
          {title}
        </div>
        <p style={{ fontSize: '0.875rem', color: 'rgba(255,255,255,0.65)', lineHeight: 1.5, margin: 0 }}>
          {subtitle}
        </p>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Portal sign-in method"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0.5rem',
          padding: '0.25rem',
          background: 'rgba(255,255,255,0.04)',
          border: '1px solid rgba(255,255,255,0.08)',
          borderRadius: 10,
          marginBottom: '1.25rem',
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'order_identity'}
          onClick={() => {
            setMode('order_identity');
            setErrorMsg(null);
          }}
          style={{
            padding: '0.625rem 0.75rem',
            borderRadius: 8,
            border: 'none',
            cursor: 'pointer',
            fontSize: '0.8125rem',
            fontWeight: 600,
            background: mode === 'order_identity' ? 'rgba(212,168,50,0.2)' : 'transparent',
            color: mode === 'order_identity' ? '#f5d77a' : 'rgba(255,255,255,0.6)',
            transition: 'all 0.15s ease',
          }}
        >
          Order Details (Name + Phone + Email)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'order_ref'}
          onClick={() => {
            setMode('order_ref');
            setErrorMsg(null);
          }}
          style={{
            padding: '0.625rem 0.75rem',
            borderRadius: 8,
            border: 'none',
            cursor: 'pointer',
            fontSize: '0.8125rem',
            fontWeight: 600,
            background: mode === 'order_ref' ? 'rgba(212,168,50,0.2)' : 'transparent',
            color: mode === 'order_ref' ? '#f5d77a' : 'rgba(255,255,255,0.6)',
            transition: 'all 0.15s ease',
          }}
        >
          Order Reference
        </button>
      </div>

      {/* Input Form */}
      <form onSubmit={handleSubmit}>
        {mode === 'order_identity' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', marginBottom: '1.25rem' }}>
            <div>
              <label
                htmlFor="participant-order-name-input"
                style={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginBottom: '0.4rem',
                }}
              >
                Order Name *
              </label>
              <div style={{ position: 'relative' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '0.875rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <User size={16} />
                </span>
                <input
                  id="participant-order-name-input"
                  type="text"
                  className="form-input"
                  placeholder="Full name as entered on your order (e.g. Hussain)"
                  value={orderName}
                  onChange={e => {
                    setOrderName(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  autoFocus
                  style={{
                    paddingLeft: '2.5rem',
                    height: '44px',
                    fontSize: '0.9375rem',
                    borderColor: errorMsg ? 'var(--danger)' : undefined,
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="participant-contact-input"
                style={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginBottom: '0.4rem',
                }}
              >
                Contact Number *
              </label>
              <div style={{ position: 'relative' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '0.875rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Phone size={16} />
                </span>
                <input
                  id="participant-contact-input"
                  type="tel"
                  className="form-input"
                  placeholder="e.g. +65 8824 0612 or 88240612"
                  value={contactNumber}
                  onChange={e => {
                    setContactNumber(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  style={{
                    paddingLeft: '2.5rem',
                    height: '44px',
                    fontSize: '0.9375rem',
                    borderColor: errorMsg ? 'var(--danger)' : undefined,
                  }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="participant-email-input"
                style={{
                  display: 'block',
                  fontSize: '0.8125rem',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  marginBottom: '0.4rem',
                }}
              >
                Email Address *
              </label>
              <div style={{ position: 'relative' }}>
                <span
                  style={{
                    position: 'absolute',
                    left: '0.875rem',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Mail size={16} />
                </span>
                <input
                  id="participant-email-input"
                  type="email"
                  className="form-input"
                  placeholder="e.g. info@daredevildigital.com"
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  style={{
                    paddingLeft: '2.5rem',
                    height: '44px',
                    fontSize: '0.9375rem',
                    borderColor: errorMsg ? 'var(--danger)' : undefined,
                  }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ marginBottom: '1.25rem' }}>
            <label
              htmlFor="participant-identifier-input"
              style={{
                display: 'block',
                fontSize: '0.8125rem',
                fontWeight: 600,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
              }}
            >
              Order Reference
            </label>
            <div style={{ position: 'relative' }}>
              <span
                style={{
                  position: 'absolute',
                  left: '0.875rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-muted)',
                  pointerEvents: 'none',
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <Hash size={16} />
              </span>
              <input
                id="participant-identifier-input"
                type="text"
                className="form-input"
                placeholder="e.g. ORD-10010"
                value={orderRef}
                onChange={e => {
                  setOrderRef(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                autoFocus
                style={{
                  paddingLeft: '2.5rem',
                  height: '46px',
                  fontSize: '0.9375rem',
                  borderColor: errorMsg ? 'var(--danger)' : undefined,
                }}
              />
            </div>
          </div>
        )}

        {errorMsg && (
          <div
            style={{
              marginBottom: '1rem',
              padding: '0.625rem 0.75rem',
              borderRadius: 8,
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.28)',
              fontSize: '0.8125rem',
              color: '#fca5a5',
              lineHeight: 1.45,
            }}
          >
            {errorMsg}
          </div>
        )}

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading || !canSubmit}
          style={{
            width: '100%',
            height: '46px',
            fontSize: '0.9375rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
          }}
        >
          {loading ? (
            <span>Verifying order…</span>
          ) : (
            <>
              <span>{actionLabel}</span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </form>

      {/* Helpful Hint */}
      <div
        style={{
          marginTop: '1.25rem',
          paddingTop: '1rem',
          borderTop: '1px solid rgba(255,255,255,0.08)',
          fontSize: '0.75rem',
          color: 'rgba(255,255,255,0.5)',
          lineHeight: 1.5,
          textAlign: 'center',
        }}
      >
        🔒 <strong>Order-Unique Access:</strong> Each participant portal is matched uniquely to your <strong>Order Name</strong>, <strong>Contact Number</strong>, and <strong>Email</strong> (or direct Order Reference from your confirmation).
      </div>
    </div>
  );
}
