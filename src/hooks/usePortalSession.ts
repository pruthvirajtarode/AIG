import { useState, useEffect, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData } from '@/contexts/AppDataContext';
import { normaliseEmail, normaliseName, normalisePhone, participantFullName, participantsMatch } from '@/lib/orderRules';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { AppOrder, AppCertificate, AppParticipant } from '@/contexts/AppDataContext';

export const PORTAL_EMAIL_STORAGE_KEY = 'aigms_portal_participant_email';
export const PORTAL_ORDER_STORAGE_KEY = 'aigms_portal_order_ref';
export const PORTAL_NAME_STORAGE_KEY = 'aigms_portal_order_name';
export const PORTAL_PHONE_STORAGE_KEY = 'aigms_portal_contact_number';
export const PORTAL_SESSION_EVENT = 'aigms_portal_session_change';

export type PortalSignInInput =
  | string
  | {
      orderName: string;
      contactNumber: string;
      email: string;
    };

export interface UsePortalSessionResult {
  sessionEmail: string | null;
  sessionOrderRef: string | null;
  sessionOrderName: string | null;
  sessionContactNumber: string | null;
  participantName: string;
  matchedParticipant: AppParticipant | null;
  matchedOrders: AppOrder[];
  matchedCertificates: AppCertificate[];
  isSignedIn: boolean;
  isStaffUser: boolean;
  isStaffPreview: boolean;
  signIn: (input: PortalSignInInput) => Promise<{ success: boolean; error?: string; name?: string }>;
  signOut: () => void;
}

export function usePortalSession(): UsePortalSessionResult {
  const { user, profile, isStaff, signOut: authSignOut } = useAuth();
  const { orders, participants, certificates, exceptions, refreshFromCloud } = useAppData();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlOrderParam = (searchParams.get('order') || searchParams.get('ref') || '').trim().toUpperCase();
  const urlEmailParam = normaliseEmail(searchParams.get('email'));
  const urlNameParam = (searchParams.get('name') || '').trim();
  const urlPhoneParam = (searchParams.get('phone') || searchParams.get('contact') || '').trim();

  const isStaffUser = Boolean(isStaff() || (profile?.role && profile.role !== 'participant'));

  const getStoredValue = (key: string): string | null => {
    try {
      if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
        return globalThis.localStorage.getItem(key);
      }
    } catch {}
    return null;
  };

  // Local storage state
  const [storedEmail, setStoredEmail] = useState<string | null>(() => getStoredValue(PORTAL_EMAIL_STORAGE_KEY));
  const [storedOrderRef, setStoredOrderRef] = useState<string | null>(() => getStoredValue(PORTAL_ORDER_STORAGE_KEY));
  const [storedOrderName, setStoredOrderName] = useState<string | null>(() => getStoredValue(PORTAL_NAME_STORAGE_KEY));
  const [storedContactNumber, setStoredContactNumber] = useState<string | null>(() => getStoredValue(PORTAL_PHONE_STORAGE_KEY));

  // Listen for storage / custom session changes across components
  useEffect(() => {
    const handleSessionChange = () => {
      setStoredEmail(getStoredValue(PORTAL_EMAIL_STORAGE_KEY));
      setStoredOrderRef(getStoredValue(PORTAL_ORDER_STORAGE_KEY));
      setStoredOrderName(getStoredValue(PORTAL_NAME_STORAGE_KEY));
      setStoredContactNumber(getStoredValue(PORTAL_PHONE_STORAGE_KEY));
    };

    if (typeof window !== 'undefined') {
      window.addEventListener(PORTAL_SESSION_EVENT, handleSessionChange);
      window.addEventListener('storage', handleSessionChange);
      return () => {
        window.removeEventListener(PORTAL_SESSION_EVENT, handleSessionChange);
        window.removeEventListener('storage', handleSessionChange);
      };
    }
  }, []);

  // Sync from URL params on load if provided
  useEffect(() => {
    if (urlOrderParam) {
      try { globalThis.localStorage?.setItem(PORTAL_ORDER_STORAGE_KEY, urlOrderParam); } catch {}
      setStoredOrderRef(urlOrderParam);
    }
    if (urlEmailParam) {
      try { globalThis.localStorage?.setItem(PORTAL_EMAIL_STORAGE_KEY, urlEmailParam); } catch {}
      setStoredEmail(urlEmailParam);
    }
    if (urlNameParam) {
      try { globalThis.localStorage?.setItem(PORTAL_NAME_STORAGE_KEY, urlNameParam); } catch {}
      setStoredOrderName(urlNameParam);
    }
    if (urlPhoneParam) {
      try { globalThis.localStorage?.setItem(PORTAL_PHONE_STORAGE_KEY, urlPhoneParam); } catch {}
      setStoredContactNumber(urlPhoneParam);
    }
  }, [urlOrderParam, urlEmailParam, urlNameParam, urlPhoneParam]);

  // Determine active identifiers
  const activeOrderRef = urlOrderParam || storedOrderRef;
  const authUserEmail = (!isStaffUser && user?.email) ? normaliseEmail(user.email) : null;
  const activeEmail = urlEmailParam || storedEmail || authUserEmail;
  const activeOrderName = urlNameParam || storedOrderName;
  const activeContactNumber = urlPhoneParam || storedContactNumber;

  // Resolve direct order if activeOrderRef is set
  const directOrder = useMemo(() => {
    if (!activeOrderRef) return null;
    return orders.find(o => o.order_ref.trim().toUpperCase() === activeOrderRef.toUpperCase()) || null;
  }, [orders, activeOrderRef]);

  // Resolve participant's orders - STRICTLY UNIQUE TO ORDER (Order Ref OR Order Name + Contact Number + Email)
  const matchedOrders = useMemo<AppOrder[]>(() => {
    // STAFF USERS MUST NOT SEE ALL COMPANY ORDERS IN PARTICIPANT PORTAL
    if (!activeOrderRef && !activeEmail && !activeOrderName) {
      return [];
    }

    // 1. Unique Order-Ref scope (e.g., direct deep-link ?order=ORD-10001 or tracked order):
    // Strictly returns ONLY that unique order so orders sharing email/phone NEVER cross-leak!
    if (activeOrderRef) {
      return orders.filter(o => o.order_ref.trim().toUpperCase() === activeOrderRef.toUpperCase());
    }

    // 2. Unique 3-field Order Identity scope (Order Name + Contact Number + Email):
    if (activeOrderName && activeContactNumber && activeEmail) {
      const targetName = normaliseName(activeOrderName);
      const targetPhone = normalisePhone(activeContactNumber);
      const targetEmail = normaliseEmail(activeEmail);
      return orders.filter(
        o =>
          normaliseName(o.participant) === targetName &&
          normaliseEmail(o.email) === targetEmail &&
          normalisePhone(o.contact_number) === targetPhone,
      );
    }

    // 3. Fallback when only email is available (legacy portal sessions)
    if (activeEmail) {
      return orders.filter(o => o.email && normaliseEmail(o.email) === activeEmail);
    }

    return [];
  }, [orders, activeOrderRef, activeOrderName, activeContactNumber, activeEmail]);

  // Resolve matching participant strictly aligned to the matched order(s)
  const matchedParticipant = useMemo<AppParticipant | null>(() => {
    if (activeOrderName && activeContactNumber && activeEmail) {
      const exact = participants.find(p =>
        participantsMatch(
          { full_name: activeOrderName, email: activeEmail, contact_number: activeContactNumber },
          p,
        ),
      );
      if (exact) return exact as unknown as AppParticipant;
    }
    if (directOrder?.participant_id) {
      const match = participants.find(p => p.id === directOrder.participant_id);
      if (match && normaliseName(participantFullName(match)) === normaliseName(directOrder.participant)) {
        return match as unknown as AppParticipant;
      }
    }
    if (matchedOrders.length > 0 && matchedOrders[0].participant_id) {
      const match = participants.find(p => p.id === matchedOrders[0].participant_id);
      if (match) return match as unknown as AppParticipant;
    }
    if (activeEmail && !activeOrderName) {
      const match = participants.find(p => normaliseEmail(p.email) === activeEmail);
      if (match) return match as unknown as AppParticipant;
    }
    return null;
  }, [directOrder, matchedOrders, participants, activeEmail, activeOrderName, activeContactNumber]);

  // Resolve participant's certificates (strictly scoped to matchedOrders)
  const matchedCertificates = useMemo<AppCertificate[]>(() => {
    if (matchedOrders.length === 0 && !activeOrderRef) {
      return [];
    }

    const myOrderRefs = new Set(matchedOrders.map(o => o.order_ref.toUpperCase()));
    if (activeOrderRef) myOrderRefs.add(activeOrderRef.toUpperCase());

    return certificates.filter(
      c => myOrderRefs.has(c.order_ref.toUpperCase()) && ['generated', 'sent', 'regenerated'].includes(c.status),
    ) as unknown as AppCertificate[];
  }, [certificates, matchedOrders, activeOrderRef]);

  // Resolve display name (prefer unique order name first!)
  const participantName = useMemo(() => {
    if (directOrder?.participant) {
      return directOrder.participant;
    }
    if (activeOrderName) {
      return activeOrderName;
    }
    if (matchedOrders.length > 0 && matchedOrders[0].participant) {
      return matchedOrders[0].participant;
    }
    if (matchedParticipant) {
      return participantFullName(matchedParticipant);
    }
    if (activeEmail) {
      const username = activeEmail.split('@')[0].replace(/[0-9_.-]+/g, ' ').trim();
      if (username) {
        return username.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      }
    }
    return '';
  }, [directOrder, activeOrderName, matchedOrders, matchedParticipant, activeEmail]);

  const isSignedIn = Boolean(activeOrderRef || (activeOrderName && activeContactNumber && activeEmail) || activeEmail || matchedOrders.length > 0);
  const isStaffPreview = isStaffUser && isSignedIn;

  // Sign in uniquely by (Order Name + Contact Number + Email) OR by Order Reference / Email
  const signIn = useCallback(async (input: PortalSignInInput): Promise<{ success: boolean; error?: string; name?: string }> => {
    // ── Mode A: Unique 3-Field Order Identity (Order Name + Contact Number + Email) ──
    if (typeof input === 'object') {
      const rawName = (input.orderName || '').trim();
      const rawPhone = (input.contactNumber || '').trim();
      const rawEmail = (input.email || '').trim();

      if (!rawName || !rawPhone || !rawEmail) {
        return {
          success: false,
          error: 'Please enter your Order Name, Contact Number, and Email Address to access your unique order portal.',
        };
      }

      const normName = normaliseName(rawName);
      const normPhone = normalisePhone(rawPhone);
      const normEmail = normaliseEmail(rawEmail);

      // 1. Check local orders for exact 3-field unique match
      let matchedOrd = orders.find(
        o =>
          normaliseName(o.participant) === normName &&
          normaliseEmail(o.email) === normEmail &&
          normalisePhone(o.contact_number) === normPhone,
      );

      // 2. If not in memory yet, query Supabase cloud database
      if (!matchedOrd && isSupabaseConfigured) {
        try {
          const resOrd = await supabase
            .from('aigms_orders')
            .select('id, order_ref, participant, email, contact_number, participant_id')
            .ilike('email', normEmail);

          const ordRows = (resOrd.data ?? []) as Array<{
            id: string;
            order_ref: string;
            participant: string;
            email?: string;
            contact_number?: string;
            participant_id?: string;
          }>;

          const remoteMatch = ordRows.find(
            o =>
              normaliseName(o.participant) === normName &&
              normalisePhone(o.contact_number) === normPhone,
          );
          if (remoteMatch) {
            matchedOrd = remoteMatch as unknown as AppOrder;
            if (refreshFromCloud) void refreshFromCloud();
          }
        } catch {
          // ignore network errors
        }
      }

      if (!matchedOrd) {
        return {
          success: false,
          error: `No unique order found matching Order Name "${rawName}", Contact "${rawPhone}", and Email "${rawEmail}". Please check your booking confirmation details.`,
        };
      }

      // Check if this order is flagged in an OPEN Participant Name Mismatch exception (no auto-created portal yet)
      const hasOpenMismatch = exceptions.some(
        ex =>
          (ex.status === 'open' || ex.status === 'in_progress') &&
          ex.category === 'Participant' &&
          (ex.related_entity_id === matchedOrd!.order_ref || ex.title.includes(matchedOrd!.order_ref)),
      );
      const hasDedicatedPortal = participants.some(
        p =>
          p.portal_access !== false &&
          participantsMatch({ full_name: rawName, email: rawEmail, contact_number: rawPhone }, p),
      );

      if (hasOpenMismatch && !hasDedicatedPortal && !isStaffUser) {
        return {
          success: false,
          error: `Order ${matchedOrd.order_ref} ("${rawName}") is pending administrator review because this email and contact number are registered under another participant name. Please contact Al Ihsan Group (+65 8545 6783) so an admin can approve portal access.`,
        };
      }

      // Persist unique 3-field order-scoped session (clear single order_ref so all orders matching this exact 3-field identity show, without leaking other names)
      try {
        globalThis.localStorage?.setItem(PORTAL_NAME_STORAGE_KEY, matchedOrd.participant || rawName);
        globalThis.localStorage?.setItem(PORTAL_PHONE_STORAGE_KEY, matchedOrd.contact_number || rawPhone);
        globalThis.localStorage?.setItem(PORTAL_EMAIL_STORAGE_KEY, normEmail);
        globalThis.localStorage?.removeItem(PORTAL_ORDER_STORAGE_KEY);
      } catch {}
      setStoredOrderName(matchedOrd.participant || rawName);
      setStoredContactNumber(matchedOrd.contact_number || rawPhone);
      setStoredEmail(normEmail);
      setStoredOrderRef(null);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(PORTAL_SESSION_EVENT));
      }
      return { success: true, name: matchedOrd.participant || rawName };
    }

    // ── Mode B: Direct Order Reference or Email lookup (WhatsApp/Email links & fallback) ──
    const raw = input.trim();
    if (!raw) {
      return { success: false, error: 'Please enter your Order Reference or registered email address.' };
    }

    const isEmail = raw.includes('@');
    const cleanEmail = normaliseEmail(raw);
    const cleanRef = raw.toUpperCase();

    let matchedName = '';
    let foundEmail = '';
    let foundOrderRef = '';
    let foundPhone = '';

    if (isEmail) {
      const part = participants.find(p => normaliseEmail(p.email) === cleanEmail);
      const ord = orders.find(o => normaliseEmail(o.email) === cleanEmail);
      if (part || ord) {
        matchedName = part ? participantFullName(part) : ord?.participant || '';
        foundEmail = cleanEmail;
        if (ord?.order_ref) foundOrderRef = ord.order_ref;
        if (ord?.contact_number) foundPhone = ord.contact_number;
      }
    } else {
      const ord = orders.find(o => o.order_ref.toUpperCase() === cleanRef);
      if (ord) {
        matchedName = ord.participant;
        foundOrderRef = ord.order_ref;
        if (ord.email) foundEmail = normaliseEmail(ord.email);
        if (ord.contact_number) foundPhone = ord.contact_number;
      }
    }

    if (!matchedName && isSupabaseConfigured) {
      try {
        if (isEmail) {
          const resOrd = await supabase
            .from('aigms_orders')
            .select('order_ref, participant, email, contact_number')
            .ilike('email', cleanEmail)
            .limit(1);

          const ordRows = resOrd.data as Array<{ order_ref?: string; participant?: string; email?: string; contact_number?: string }> | null;

          if (ordRows && ordRows.length > 0) {
            matchedName = ordRows[0].participant || '';
            foundEmail = cleanEmail;
            foundOrderRef = ordRows[0].order_ref || '';
            foundPhone = ordRows[0].contact_number || '';
          }
        } else {
          const resOrd = await supabase
            .from('aigms_orders')
            .select('order_ref, participant, email, contact_number')
            .eq('order_ref', cleanRef)
            .limit(1);

          const ordRows = resOrd.data as Array<{ order_ref?: string; participant?: string; email?: string; contact_number?: string }> | null;

          if (ordRows && ordRows.length > 0) {
            matchedName = ordRows[0].participant || '';
            foundOrderRef = ordRows[0].order_ref || '';
            if (ordRows[0].email) foundEmail = normaliseEmail(ordRows[0].email);
            if (ordRows[0].contact_number) foundPhone = ordRows[0].contact_number;
          }
        }

        if (matchedName && refreshFromCloud) {
          void refreshFromCloud();
        }
      } catch {
        // network or supabase issue
      }
    }

    if (!matchedName && !foundEmail && !foundOrderRef) {
      return {
        success: false,
        error: isEmail
          ? `No orders found for email "${raw}". Please sign in using your Order Name, Contact Number, and Email.`
          : `No order found with reference "${cleanRef}". Please check the reference in your WhatsApp or Email confirmation.`,
      };
    }

    try {
      if (foundEmail) globalThis.localStorage?.setItem(PORTAL_EMAIL_STORAGE_KEY, foundEmail);
      if (foundOrderRef) globalThis.localStorage?.setItem(PORTAL_ORDER_STORAGE_KEY, foundOrderRef);
      if (matchedName) globalThis.localStorage?.setItem(PORTAL_NAME_STORAGE_KEY, matchedName);
      if (foundPhone) globalThis.localStorage?.setItem(PORTAL_PHONE_STORAGE_KEY, foundPhone);
    } catch {}
    if (foundEmail) setStoredEmail(foundEmail);
    if (foundOrderRef) setStoredOrderRef(foundOrderRef);
    if (matchedName) setStoredOrderName(matchedName);
    if (foundPhone) setStoredContactNumber(foundPhone);

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PORTAL_SESSION_EVENT));
    }
    return { success: true, name: matchedName };
  }, [orders, participants, exceptions, isStaffUser, refreshFromCloud]);

  // Sign out participant cleanly (clears localStorage, sessionStorage, URL params, and non-staff auth)
  const signOut = useCallback(() => {
    try {
      globalThis.localStorage?.removeItem(PORTAL_EMAIL_STORAGE_KEY);
      globalThis.localStorage?.removeItem(PORTAL_ORDER_STORAGE_KEY);
      globalThis.localStorage?.removeItem(PORTAL_NAME_STORAGE_KEY);
      globalThis.localStorage?.removeItem(PORTAL_PHONE_STORAGE_KEY);
      globalThis.localStorage?.removeItem('aigms_tracked_order');
      globalThis.localStorage?.removeItem('aigms_latest_created_order');
    } catch {}
    try {
      globalThis.sessionStorage?.removeItem('aigms_tracked_order');
      globalThis.sessionStorage?.removeItem('aigms_latest_created_order');
    } catch {}

    setStoredEmail(null);
    setStoredOrderRef(null);
    setStoredOrderName(null);
    setStoredContactNumber(null);

    // Clear URL query parameters that would otherwise immediately re-authenticate the portal
    try {
      const nextParams = new URLSearchParams(searchParams);
      let changed = false;
      for (const key of ['order', 'ref', 'email', 'name', 'phone', 'contact']) {
        if (nextParams.has(key)) {
          nextParams.delete(key);
          changed = true;
        }
      }
      if (changed) {
        setSearchParams(nextParams, { replace: true });
      }
    } catch {}

    // If signed in as a non-staff participant in AuthContext, clear auth state too
    // so activeEmail never falls back to authUserEmail and keeps isSignedIn true
    if (!isStaffUser) {
      void authSignOut();
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PORTAL_SESSION_EVENT));
    }
  }, [authSignOut, isStaffUser, searchParams, setSearchParams]);

  return {
    sessionEmail: activeEmail,
    sessionOrderRef: activeOrderRef,
    sessionOrderName: activeOrderName,
    sessionContactNumber: activeContactNumber,
    participantName,
    matchedParticipant,
    matchedOrders,
    matchedCertificates,
    isSignedIn,
    isStaffUser,
    isStaffPreview,
    signIn,
    signOut,
  };
}
