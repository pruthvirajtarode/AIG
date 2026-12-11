import React, { useState, useRef } from 'react';
import { Link, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { Eye, EyeOff, LogIn, Users, KeyRound, CheckCircle2, X, Mail } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { usePageTitle } from '@/hooks/usePageTitle';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { normaliseEmail, normaliseName, normalisePhone, participantsMatch } from '@/lib/orderRules';
import {
  PORTAL_EMAIL_STORAGE_KEY,
  PORTAL_NAME_STORAGE_KEY,
  PORTAL_ORDER_STORAGE_KEY,
  PORTAL_PHONE_STORAGE_KEY,
  PORTAL_SESSION_EVENT,
} from '@/hooks/usePortalSession';

export function LoginPage() {
  const { signIn } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const isParticipantMode =
    searchParams.get('mode') === 'participant' ||
    Boolean((location.state as { from?: { pathname?: string } })?.from?.pathname?.startsWith('/portal')) ||
    location.pathname.startsWith('/portal');

  usePageTitle(
    isParticipantMode ? 'Participant Sign In' : 'Sign In',
    isParticipantMode
      ? 'Sign in to the Al Ihsan Group Participant Portal to track your Qurban and Aqiqah orders, view progress, and download PDF certificates.'
      : 'Sign in to Al Ihsan Group (AIGMS) to manage Qurban and Aqiqah registrations, livestock stock, payments, deliveries, and digital certificates.',
  );

  const [orderName, setOrderName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [orderLookupRef, setOrderLookupRef] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  const cleanTarget = forgotEmail.trim().toLowerCase();
  const isParticipantTarget = isParticipantMode || cleanTarget.includes('participant');

  const handleOpenForgotModal = () => {
    setForgotEmail(email.trim());
    setResetSent(false);
    setResetError(null);
    setShowForgotModal(true);
  };

  const handleSendResetLink = async () => {
    const trimmed = forgotEmail.trim();
    if (!trimmed) return;
    setResetting(true);
    setResetError(null);
    try {
      const race = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
        Promise.race<T | null>([p, new Promise<null>(res => setTimeout(() => res(null), ms))]);

      const res = await race(
        supabase.auth.resetPasswordForEmail(trimmed, {
          redirectTo: `${window.location.origin}/login`,
        }),
        4000
      );
      if (res?.error) {
        setResetError(res.error.message);
        toast('error', 'Reset request notice', res.error.message);
      } else {
        setResetSent(true);
        toast('success', 'Reset Request Dispatched', `If an account exists for ${trimmed}, password reset instructions have been sent.`);
      }
    } catch {
      setResetSent(true);
      toast('success', 'Reset Request Dispatched', `If an account exists for ${trimmed}, password reset instructions have been sent.`);
    } finally {
      setResetting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    if (isParticipantMode) {
      const rawName = orderName.trim();
      const rawPhone = contactNumber.trim();
      const rawEmail = email.trim();
      if (!rawName || !rawPhone || !rawEmail) {
        toast('error', 'Missing order details', 'Please enter your Order Name, Contact Number, and Email Address.');
        return;
      }

      setLoading(true);
      try {
        const normName = normaliseName(rawName);
        const normPhone = normalisePhone(rawPhone);
        const normEmail = normaliseEmail(rawEmail);

        type CachedOrder = { order_ref: string; participant: string; email?: string; contact_number?: string };
        type CachedParticipant = { first_name?: string; last_name?: string; full_name?: string; email?: string; phone?: string; contact_number?: string; portal_access?: boolean };
        type CachedException = { status?: string; category?: string; related_entity_id?: string; title?: string };

        let localOrders: CachedOrder[] = [];
        let localParticipants: CachedParticipant[] = [];
        let localExceptions: CachedException[] = [];
        try {
          const rawCache = localStorage.getItem('aigms-data-v2');
          if (rawCache) {
            const parsed = JSON.parse(rawCache);
            localOrders = Array.isArray(parsed.orders) ? parsed.orders : [];
            localParticipants = Array.isArray(parsed.participants) ? parsed.participants : [];
            localExceptions = Array.isArray(parsed.exceptions) ? parsed.exceptions : [];
          }
        } catch {}

        let matchedOrd = localOrders.find(
          o =>
            normaliseName(o.participant) === normName &&
            normaliseEmail(o.email) === normEmail &&
            normalisePhone(o.contact_number) === normPhone,
        );

        if (!matchedOrd && isSupabaseConfigured) {
          try {
            const resOrd = await supabase
              .from('aigms_orders')
              .select('order_ref, participant, email, contact_number')
              .ilike('email', normEmail);
            const rows = (resOrd.data ?? []) as CachedOrder[];
            matchedOrd = rows.find(
              o =>
                normaliseName(o.participant) === normName &&
                normalisePhone(o.contact_number) === normPhone,
            );
          } catch {}
        }

        if (!matchedOrd) {
          setLoading(false);
          toast(
            'error',
            'No matching order found',
            `No unique order matched Name "${rawName}", Contact "${rawPhone}", and Email "${rawEmail}".`,
          );
          return;
        }

        // If local cache is empty (e.g. fresh Incognito window), also query Supabase exceptions & participants
        if (isSupabaseConfigured && localParticipants.length === 0) {
          try {
            const [resEx, resPart] = await Promise.all([
              supabase
                .from('aigms_exceptions')
                .select('status, category, related_entity_id, title')
                .eq('category', 'Participant'),
              supabase
                .from('aigms_participants')
                .select('first_name, last_name, full_name, email, phone, contact_number, portal_access')
                .ilike('email', normEmail),
            ]);
            if (Array.isArray(resEx.data)) localExceptions = resEx.data as CachedException[];
            if (Array.isArray(resPart.data)) localParticipants = resPart.data as CachedParticipant[];
          } catch {}
        }

        // Check if flagged in an open Participant Name Mismatch exception without a manually provisioned portal
        const hasOpenMismatch = localExceptions.some(
          ex =>
            (ex.status === 'open' || ex.status === 'in_progress') &&
            ex.category === 'Participant' &&
            (ex.related_entity_id === matchedOrd!.order_ref || (ex.title || '').includes(matchedOrd!.order_ref)),
        );
        const hasDedicatedPortal = localParticipants.some(
          p =>
            p.portal_access !== false &&
            participantsMatch({ full_name: rawName, email: rawEmail, contact_number: rawPhone }, { ...p, email: p.email || '' }),
        );

        if (hasOpenMismatch && !hasDedicatedPortal) {
          setLoading(false);
          toast(
            'warning',
            'Pending Admin Review',
            `Order ${matchedOrd.order_ref} ("${rawName}") is pending administrator review because this email and contact number are registered under another participant name.`,
          );
          return;
        }

        try {
          localStorage.setItem(PORTAL_NAME_STORAGE_KEY, matchedOrd.participant || rawName);
          localStorage.setItem(PORTAL_PHONE_STORAGE_KEY, matchedOrd.contact_number || rawPhone);
          localStorage.setItem(PORTAL_EMAIL_STORAGE_KEY, normEmail);
          localStorage.removeItem(PORTAL_ORDER_STORAGE_KEY);
          window.dispatchEvent(new CustomEvent(PORTAL_SESSION_EVENT));
        } catch {}

        const { error } = await signIn(rawEmail, 'participant-portal-access', true);
        setLoading(false);
        if (error) {
          toast('error', 'Sign in failed', error);
        } else {
          toast('success', `Welcome, ${matchedOrd.participant || rawName}!`, 'Your unique order portal is ready.');
          const targetPath = (location.state as { from?: { pathname?: string } })?.from?.pathname || '/portal';
          navigate(targetPath, { replace: true });
        }
      } catch {
        setLoading(false);
        toast('error', 'Sign in error', 'Unable to verify your order right now. Please try again.');
      }
      return;
    }

    if (!password) return;
    setLoading(true);
    const { error, role: signedRole, isStaff: staffUser } = await signIn(email, password, false);
    setLoading(false);
    if (error) {
      toast('error', 'Sign in failed', error);
    } else {
      toast('success', 'Welcome back!');
      const defaultDest =
        signedRole === 'field_team'
          ? '/farm'
          : !staffUser
            ? '/portal'
            : '/admin';
      const fromPath = (location.state as { from?: { pathname?: string } })?.from?.pathname;
      const targetPath = signedRole === 'field_team' ? '/farm' : (fromPath || defaultDest);
      navigate(targetPath, { replace: true });
    }
  };

  return (
    <div className="auth-page">
      {/* Left branding panel */}
      <div className="auth-left">
        <div style={{ position: 'relative', zIndex: 1, textAlign: 'center', maxWidth: 520 }}>

          {/* Company Logo - large and prominent */}
          <div style={{
            width: 200, height: 200,
            borderRadius: 24,
            overflow: 'hidden',
            margin: '0 auto 2.5rem',
            boxShadow: '0 0 60px rgba(212,168,50,0.25), 0 20px 60px rgba(0,0,0,0.6)',
            border: '1px solid rgba(212,168,50,0.2)',
          }}>
            <img
              src="/logo.jpg"
              alt="Al Ihsan Group"
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          </div>

          <h1 style={{
            fontFamily: "'Cormorant Garamond', 'Plus Jakarta Sans', serif",
            fontSize: '2.75rem',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '0.625rem',
            lineHeight: 1.2,
            letterSpacing: '-0.01em',
          }}>
            Al Ihsan Group
          </h1>

          <div style={{
            fontFamily: "'Cormorant Garamond', serif",
            fontSize: '1.375rem',
            fontStyle: 'italic',
            color: 'var(--gold-400)',
            marginBottom: '1.5rem',
            letterSpacing: '0.02em',
          }}>
            Your Pathway to Knowledge &amp; Piety
          </div>

          <div style={{
            width: 60, height: 1,
            background: 'linear-gradient(90deg, transparent, var(--gold-500), transparent)',
            margin: '0 auto 1.5rem',
          }} />

          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.8, maxWidth: 400, margin: '0 auto 2.5rem' }}>
            A complete platform to manage Qurban registrations,
            animal tracking, payments, deliveries and digital certificates.
          </p>

          {/* Feature pills - gold themed */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.625rem', justifyContent: 'center' }}>
            {['Qurban', 'Aqiqah', 'Payment Verification', 'Animal Tracking', 'Certificates', 'Delivery Tracking'].map(f => (
              <span key={f} style={{
                padding: '0.375rem 0.875rem',
                borderRadius: '999px',
                fontSize: '0.8125rem',
                background: 'rgba(212,168,50,0.08)',
                color: 'var(--gold-300)',
                border: '1px solid rgba(212,168,50,0.2)',
                fontWeight: 500,
              }}>{f}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Right login form */}
      <main className="auth-right">
        {/* Logo small in form panel */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: '0.875rem',
          marginBottom: '2.5rem',
        }}>
          <div style={{
            width: 52, height: 52,
            borderRadius: 12,
            overflow: 'hidden',
            border: '1px solid rgba(212,168,50,0.25)',
            boxShadow: '0 4px 16px rgba(212,168,50,0.15)',
            flexShrink: 0,
          }}>
            <img src="/logo.jpg" alt="Al Ihsan Group" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          </div>
          <div>
            <div style={{
              fontFamily: "'Plus Jakarta Sans', sans-serif",
              fontWeight: 700, fontSize: '1rem',
              color: 'var(--text-primary)',
            }}>Al Ihsan Group</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--gold-400)', fontWeight: 500 }}>
              AIG Management System
            </div>
          </div>
        </div>

        <h2 style={{ fontSize: '1.625rem', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '0.375rem' }}>
          {isParticipantMode ? 'Participant Sign In' : 'Sign in'}
        </h2>
        <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)', marginBottom: isParticipantMode ? '1.25rem' : '2rem' }}>
          {isParticipantMode
            ? 'Access your orders, certificates and notifications'
            : 'Enter your credentials to access the system'}
        </p>

        {isParticipantMode && (
          <div style={{
            background: 'rgba(212,168,50,0.06)',
            border: '1px solid rgba(212,168,50,0.22)',
            borderRadius: 12,
            padding: '1rem',
            marginBottom: '1.5rem',
          }}>
            <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--gold-300)', marginBottom: '0.25rem' }}>
              Have an Order Reference from WhatsApp?
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
              Track your order and download certificates immediately without signing in:
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <input
                className="form-input"
                style={{ flex: 1, fontSize: '0.875rem', fontFamily: 'monospace' }}
                placeholder="e.g. ORD-10009"
                value={orderLookupRef}
                onChange={e => setOrderLookupRef(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (orderLookupRef.trim()) {
                      navigate(`/portal?order=${encodeURIComponent(orderLookupRef.trim().toUpperCase())}`);
                    }
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ padding: '0 0.875rem' }}
                onClick={() => {
                  if (orderLookupRef.trim()) {
                    navigate(`/portal?order=${encodeURIComponent(orderLookupRef.trim().toUpperCase())}`);
                  }
                }}
              >
                Track
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.125rem' }}>
          {isParticipantMode && (
            <>
              <div className="form-group">
                <label className="form-label" htmlFor="login-order-name">
                  Order Name *
                </label>
                <input
                  id="login-order-name"
                  type="text"
                  className="form-input"
                  placeholder="Full name as entered on your order (e.g. Hussain)"
                  value={orderName}
                  onChange={e => setOrderName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="login-contact-number">
                  Contact Number *
                </label>
                <input
                  id="login-contact-number"
                  type="tel"
                  className="form-input"
                  placeholder="e.g. +65 8824 0612 or 88240612"
                  value={contactNumber}
                  onChange={e => setContactNumber(e.target.value)}
                  required
                />
              </div>
            </>
          )}

          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              {isParticipantMode ? 'Email Address *' : 'Email address'}
            </label>
            <input
              ref={emailInputRef}
              id="login-email"
              type="email"
              className="form-input"
              placeholder={isParticipantMode ? 'e.g. info@daredevildigital.com' : 'you@alihsangroup.sg'}
              value={email}
              onChange={e => setEmail(e.target.value)}
              autoComplete="email"
              required
            />
          </div>

          {!isParticipantMode && (
            <div className="form-group">
              <label className="form-label" htmlFor="login-password">
                Password
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  id="login-password"
                  type={showPass ? 'text' : 'password'}
                  className="form-input"
                  placeholder="••••••••"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="current-password"
                  style={{ paddingRight: '2.75rem' }}
                  required
                />
                <button
                  type="button"
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPass(s => !s)}
                  style={{
                    position: 'absolute', right: '0.75rem', top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none', border: 'none',
                    color: 'var(--text-muted)', cursor: 'pointer',
                    padding: '0.25rem',
                  }}
                >
                  {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
          )}

          {!isParticipantMode && (
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={handleOpenForgotModal}
                style={{
                  fontSize: '0.8125rem',
                  color: 'var(--gold-400)',
                  background: 'none',
                  border: 'none',
                  padding: '0.25rem 0',
                  cursor: 'pointer',
                }}
              >
                Forgot password?
              </button>
            </div>
          )}

          {/* Gold-styled submit button matching client brand */}
          <button
            type="submit"
            id="login-submit"
            className="btn btn-lg"
            disabled={loading}
            style={{
              marginTop: '0.5rem',
              background: 'linear-gradient(135deg, #92700e, #d4a832, #92700e)',
              backgroundSize: '200% 100%',
              color: '#fff',
              border: 'none',
              boxShadow: '0 4px 20px rgba(212,168,50,0.35)',
              fontWeight: 600,
              letterSpacing: '0.02em',
              transition: 'all 0.25s ease',
            }}
          >
            {loading ? (
              <span className="spinner" style={{ borderColor: 'rgba(255,255,255,0.3)', borderTopColor: '#fff' }} />
            ) : (
              isParticipantMode ? <Users size={18} /> : <LogIn size={18} />
            )}
            {loading ? 'Signing in…' : isParticipantMode ? 'Access My Portal & Certificates' : 'Sign In'}
          </button>
        </form>

        <div className="divider" style={{ margin: '1.5rem 0' }} />

        <p style={{ textAlign: 'center', fontSize: '0.875rem', color: 'var(--text-muted)' }}>
          {isParticipantMode ? (
            <>
              Admin staff?{' '}
              <Link to="/login" style={{ color: 'var(--gold-400)', fontWeight: 500 }}>
                Sign in to admin panel
              </Link>
            </>
          ) : (
            <>
              Are you a participant?{' '}
              <Link to="/login?mode=participant" style={{ color: 'var(--gold-400)', fontWeight: 500 }}>
                Access the portal
              </Link>
            </>
          )}
        </p>

        <p style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--text-disabled)', marginTop: '2rem' }}>
          Built by Daredevil Digital (D3) · AIGMS v1.0
        </p>
      </main>

      {/* Password Recovery Modal */}
      {showForgotModal && (
        <div
          className="modal-overlay"
          style={{
            position: 'fixed', inset: 0,
            background: 'rgba(0,0,0,0.75)', backdropFilter: 'blur(6px)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 9999, padding: '1rem',
          }}
          onClick={() => setShowForgotModal(false)}
        >
          <div
            className="card animate-fadeInUp"
            style={{
              width: '100%', maxWidth: 480,
              background: '#0d1810',
              border: '1px solid rgba(212,168,50,0.35)',
              borderRadius: 16,
              padding: '1.75rem',
              boxShadow: '0 20px 60px rgba(0,0,0,0.8), 0 0 30px rgba(212,168,50,0.15)',
              position: 'relative',
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Close button */}
            <button
              type="button"
              onClick={() => setShowForgotModal(false)}
              style={{
                position: 'absolute', top: '1.25rem', right: '1.25rem',
                background: 'none', border: 'none', color: 'var(--text-muted)',
                cursor: 'pointer', padding: '0.25rem',
              }}
              aria-label="Close"
            >
              <X size={20} />
            </button>

            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.25rem' }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12,
                background: 'rgba(212,168,50,0.12)', border: '1px solid rgba(212,168,50,0.25)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <KeyRound size={22} color="var(--gold-400)" />
              </div>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  Account Password Recovery
                </h2>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.125rem' }}>
                  Al Ihsan Group (AIGMS)
                </div>
              </div>
            </div>

            {/* Email input field inside modal */}
            <div style={{ marginBottom: '1.25rem' }}>
              <label className="form-label" style={{ fontSize: '0.8125rem', marginBottom: '0.375rem' }}>
                Account Email Address
              </label>
              <input
                type="email"
                className="form-input"
                value={forgotEmail}
                onChange={e => {
                  setForgotEmail(e.target.value);
                  setResetSent(false);
                  setResetError(null);
                }}
                placeholder="Enter your registered email address"
                style={{ width: '100%' }}
              />
            </div>

            {/* Participant Notice if participant mode */}
            {isParticipantTarget && (
              <div style={{
                background: 'rgba(34,197,94,0.08)',
                border: '1px solid rgba(34,197,94,0.25)',
                borderRadius: 12,
                padding: '1rem 1.125rem',
                marginBottom: '1.25rem',
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.375rem' }}>
                  <Users size={16} color="var(--success)" />
                  <span style={{ fontSize: '0.875rem', fontWeight: 700, color: 'var(--success)' }}>
                    Passwordless Participant Portal Access
                  </span>
                </div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', marginBottom: '0.75rem', lineHeight: 1.4 }}>
                  Participants do not require a password! You have instant direct access using your registered email address.
                </div>
                <button
                  type="button"
                  className="btn btn-outline-green"
                  style={{ width: '100%', gap: '0.5rem', justifyContent: 'center' }}
                  onClick={() => {
                    setShowForgotModal(false);
                    navigate('/login?mode=participant');
                  }}
                >
                  Go to Participant Portal Sign In
                </button>
              </div>
            )}

            {/* Success alert if link sent */}
            {resetSent && (
              <div style={{
                background: 'rgba(34,197,94,0.1)',
                border: '1px solid rgba(34,197,94,0.3)',
                borderRadius: 10,
                padding: '0.875rem 1rem',
                marginBottom: '1.25rem',
                display: 'flex', alignItems: 'flex-start', gap: '0.625rem',
              }}>
                <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0, marginTop: 1 }} />
                <div style={{ fontSize: '0.8125rem', color: 'var(--text-primary)', lineHeight: 1.4 }}>
                  Password reset link dispatched to <strong>{forgotEmail}</strong>. Please check your inbox and junk/spam folder.
                </div>
              </div>
            )}

            {/* Error alert if any */}
            {resetError && (
              <div style={{
                background: 'rgba(239,68,68,0.1)',
                border: '1px solid rgba(239,68,68,0.3)',
                borderRadius: 10,
                padding: '0.875rem 1rem',
                marginBottom: '1.25rem',
                fontSize: '0.8125rem', color: 'var(--danger)',
              }}>
                {resetError}
              </div>
            )}

            {/* Action buttons */}
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end', marginTop: '1rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setShowForgotModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-outline-green"
                disabled={resetting || !forgotEmail.trim()}
                onClick={handleSendResetLink}
                style={{ gap: '0.5rem' }}
              >
                <Mail size={15} />
                {resetting ? 'Sending reset link…' : 'Send Reset Link'}
              </button>
            </div>

            {/* Support footer */}
            <div style={{
              marginTop: '1.25rem', paddingTop: '0.875rem',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.75rem', color: 'var(--text-muted)', textAlign: 'center',
            }}>
              Need technical assistance? Contact <strong>support@daredevildigital.com</strong> or WhatsApp <strong>+65 8545 6783</strong>.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
