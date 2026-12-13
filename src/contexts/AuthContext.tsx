import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import type { Profile, UserRole } from '@/lib/database.types';
import { hashStaffPassword, splitFullName } from '@/lib/orderRules';
import { fetchCloudState } from '@/services/cloudSync';

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: UserRole | null;
  tenantId: string | null;
  isLoading: boolean;
  profileFetchAttempted: boolean;
  isAuthenticated: boolean;
  signIn: (email: string, password: string, asParticipant?: boolean) => Promise<{ error: string | null; role?: UserRole | null; isStaff?: boolean }>;
  signUp: (params: SignUpParams) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  hasRole: (...roles: UserRole[]) => boolean;
  isStaff: () => boolean;
  isSuperAdmin: () => boolean;
  isFarmStaff: () => boolean;
  isParticipant: () => boolean;
}

interface SignUpParams {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  tenantId?: string;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// ── Auth timeout constant ─────────────────────────────────────
const AUTH_TIMEOUT_MS = 4000;

// Roles that belong in the admin panel (everything except 'participant')
const STAFF_ROLES: UserRole[] = [
  'super_admin', 'operations_admin', 'supplier_manager', 'field_team', 'driver', 'd3_technical_admin',
];

const AUTHORIZED_ADMIN_EMAILS = new Set([
  'ykmuhammad@hotmail.com',
  'info@daredevildigital.com',
  'support@daredevildigital.com',
  'alihsansg.aig@gmail.com',
  'admin@alihsangroup.sg',
  'demo@alihsangroup.sg',
]);

// SHA-256 digest for verified offline/fallback staff auth (never store plaintext password in client bundle)
const FALLBACK_ADMIN_PASSWORD_SHA256 = '2d660121ea0011ce06b527dcf87022e2c12b61ffbd1b3aa94d8aac6f1cf61de0';
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 60_000;
let failedLoginAttempts = 0;
let loginLockedUntil = 0;

async function sha256Hex(input: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const hashBuf = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuf))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return '';
}

export function resetLoginRateLimitForTests() {
  failedLoginAttempts = 0;
  loginLockedUntil = 0;
}

async function resolveMockProfile(cleanEmail: string, isPart: boolean): Promise<Profile> {
  const isYkm = cleanEmail.includes('ykmuhammad') || cleanEmail.endsWith('@hotmail.com');
  const role: UserRole = isPart ? 'participant' : 'super_admin';
  let firstName = isYkm ? 'Muhammad Yusuf' : isPart ? 'Participant' : cleanEmail.includes('support') ? 'Support' : 'Technical';
  let lastName = isYkm ? '(Al Ihsan Group)' : isPart ? '' : 'Admin';
  let phone = isPart ? '+6588240612' : '+6597123295';

  if (isPart && isSupabaseConfigured) {
    try {
      const resp = await supabase
        .from('aigms_participants')
        .select('first_name, last_name, full_name, phone')
        .ilike('email', cleanEmail)
        .maybeSingle();

      const partRow = resp.data as { first_name?: string | null; last_name?: string | null; full_name?: string | null; phone?: string | null } | null;

      if (partRow) {
        if (partRow.first_name) {
          firstName = partRow.first_name;
          lastName = partRow.last_name || '';
        } else if (partRow.full_name) {
          const parts = partRow.full_name.trim().split(/\s+/);
          firstName = parts[0];
          lastName = parts.slice(1).join(' ');
        }
        if (partRow.phone) phone = partRow.phone;
      }
    } catch {
      // ignore
    }
  }

  // If still generic "Participant", try deriving from email username
  if (isPart && firstName === 'Participant') {
    const rawUser = cleanEmail.split('@')[0].replace(/[0-9_.-]+/g, ' ').trim();
    if (rawUser) {
      const parts = rawUser.split(/\s+/);
      firstName = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
      if (parts.length > 1) {
        lastName = parts.slice(1).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
      }
    }
  }

  return {
    id: 'mock-' + cleanEmail.replace(/[^a-z0-9]/g, '-'),
    tenant_id: 'demo',
    first_name: firstName,
    last_name: lastName,
    email: cleanEmail,
    role,
    phone,
    is_active: true,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  } as Profile;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileFetchAttempted, setProfileFetchAttempted] = useState(false);
  const initialised = useRef(false);

  const fetchProfile = useCallback(async (userId: string): Promise<Profile | null> => {
    if (!isSupabaseConfigured) {
      // Dev mode: set a mock profile so the UI still loads
      const mock = {
        id: userId,
        tenant_id: 'demo',
        first_name: 'Demo',
        last_name: 'Admin',
        email: 'demo@alihsangroup.sg',
        role: 'super_admin',
        phone: null,
        is_active: true,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as Profile;
      setProfile(mock);
      setProfileFetchAttempted(true);
      return mock;
    }

    // Set up an abort timer - after AUTH_TIMEOUT_MS, just stop waiting
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; }, AUTH_TIMEOUT_MS);
    let result: Profile | null = null;

    try {
      // Try RPC first (SECURITY DEFINER function bypasses RLS)
      type RpcResult = { data: Profile | null; error: { message: string } | null };
      const rpcResp = await supabase.rpc('get_my_profile') as unknown as RpcResult;
      if (!timedOut && !rpcResp.error && rpcResp.data) {
        setProfile(rpcResp.data);
        result = rpcResp.data;
        return result;
      }

      if (timedOut) {
        console.warn('Profile RPC timed out');
        return null;
      }

      // Fallback: direct table query
      type RowResult = { data: Profile | null; error: { message: string } | null };
      const rowResp = await supabase.from('profiles').select('*').eq('id', userId).single() as unknown as RowResult;
      if (!timedOut && !rowResp.error && rowResp.data) {
        setProfile(rowResp.data);
        result = rowResp.data;
      } else if (!timedOut) {
        console.warn('Profile fetch failed - running without profile data');
      }
      return result;
    } catch (e) {
      console.warn('Profile fetch exception:', e);
      return null;
    } finally {
      clearTimeout(timer);
      setProfileFetchAttempted(true);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    if (user) await fetchProfile(user.id);
  }, [user, fetchProfile]);

  useEffect(() => {
    if (initialised.current) return;
    initialised.current = true;

    // Overall timeout: if auth takes >5s, unblock the UI anyway
    const hardTimeout = setTimeout(() => {
      console.warn('Auth timed out - unblocking UI');
      setIsLoading(false);
      setProfileFetchAttempted(true);
    }, 5000);

    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) {
        fetchProfile(session.user.id).finally(() => {
          clearTimeout(hardTimeout);
          setIsLoading(false);
        });
      } else {
        try {
          const cachedProfile = localStorage.getItem('aigms_auth_profile');
          const cachedUser = localStorage.getItem('aigms_auth_user');
          if (cachedProfile && cachedUser) {
            setProfile(JSON.parse(cachedProfile));
            setUser(JSON.parse(cachedUser));
            setProfileFetchAttempted(true);
          }
        } catch {}
        clearTimeout(hardTimeout);
        setIsLoading(false);
      }
    }).catch(() => {
      try {
        const cachedProfile = localStorage.getItem('aigms_auth_profile');
        const cachedUser = localStorage.getItem('aigms_auth_user');
        if (cachedProfile && cachedUser) {
          setProfile(JSON.parse(cachedProfile));
          setUser(JSON.parse(cachedUser));
          setProfileFetchAttempted(true);
        }
      } catch {}
      clearTimeout(hardTimeout);
      setIsLoading(false);
    });

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (event === 'SIGNED_IN' && session?.user) {
          // Defer: calling supabase APIs synchronously inside this callback can deadlock
          // the auth lock while signInWithPassword() is still resolving.
          const uid = session.user.id;
          setTimeout(() => { void fetchProfile(uid); }, 0);
        } else if (event === 'SIGNED_OUT') {
          setProfile(null);
          setProfileFetchAttempted(false);
        }
        setIsLoading(false);
      }
    );

    return () => {
      subscription.unsubscribe();
      clearTimeout(hardTimeout);
    };
  }, [fetchProfile]);

  const signIn = async (email: string, password: string, asParticipant?: boolean): Promise<{ error: string | null; role?: UserRole | null; isStaff?: boolean }> => {
    try {
      const cleanEmail = email.trim().toLowerCase();

      if (!asParticipant && Date.now() < loginLockedUntil) {
        const secs = Math.ceil((loginLockedUntil - Date.now()) / 1000);
        return { error: `Too many failed sign-in attempts. Please wait ${secs} seconds and try again.` };
      }

      const verifyManagedStaffAccount = async (): Promise<Profile | null> => {
        if (asParticipant || !password) return null;
        type StoredStaff = {
          id: string;
          full_name: string;
          email: string;
          phone?: string;
          role: UserRole;
          password_hash: string;
          is_active: boolean;
          created_at?: string;
        };

        const loadLocalStaff = (): StoredStaff[] => {
          try {
            const raw = localStorage.getItem('aigms-data-v2');
            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed.staffAccounts) ? parsed.staffAccounts : [];
          } catch {
            return [];
          }
        };

        const expectedHash = await hashStaffPassword(cleanEmail, password);
        if (!expectedHash) return null;

        let list = loadLocalStaff();
        let match = list.find(s => (s.email ?? '').trim().toLowerCase() === cleanEmail);

        if (!match && import.meta.env.MODE !== 'test') {
          try {
            const cloud = await fetchCloudState();
            if (cloud && Array.isArray(cloud.staffAccounts)) {
              match = (cloud.staffAccounts as StoredStaff[]).find(
                s => (s.email ?? '').trim().toLowerCase() === cleanEmail,
              );
            }
          } catch {
            // ignore cloud fetch failures
          }
        }

        if (!match || !match.is_active) return null;
        if (match.password_hash !== expectedHash) return null;

        const parts = splitFullName(match.full_name || cleanEmail.split('@')[0]);
        const now = new Date().toISOString();
        return {
          id: match.id,
          tenant_id: 'aig-main',
          first_name: parts.first_name,
          last_name: parts.last_name,
          email: cleanEmail,
          role: match.role,
          phone: match.phone ?? null,
          is_active: true,
          created_at: match.created_at || now,
          updated_at: now,
        } as Profile;
      };

      const verifyAuthorizedFallbackAdmin = async (): Promise<boolean> => {
        if (asParticipant) return false;
        if (!AUTHORIZED_ADMIN_EMAILS.has(cleanEmail)) return false;
        if (!password) return false;
        const digest = await sha256Hex(password);
        return digest === FALLBACK_ADMIN_PASSWORD_SHA256;
      };

      const completeLocalStaffSignIn = (staffProfile: Profile) => {
        failedLoginAttempts = 0;
        try {
          localStorage.setItem('aigms_auth_profile', JSON.stringify(staffProfile));
          localStorage.setItem('aigms_auth_user', JSON.stringify({ id: staffProfile.id, email: staffProfile.email }));
        } catch {}
        setUser({ id: staffProfile.id, email: cleanEmail } as User);
        setProfile(staffProfile);
        setProfileFetchAttempted(true);
        return { error: null, role: staffProfile.role, isStaff: STAFF_ROLES.includes(staffProfile.role) };
      };

      const recordFailedAttempt = () => {
        failedLoginAttempts += 1;
        if (failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
          loginLockedUntil = Date.now() + LOCKOUT_WINDOW_MS;
          failedLoginAttempts = 0;
        }
      };

      // Participant portal direct passwordless access (strictly non-staff role only)
      if (asParticipant) {
        const mock = await resolveMockProfile(cleanEmail, true);
        try {
          localStorage.setItem('aigms_auth_profile', JSON.stringify(mock));
          localStorage.setItem('aigms_auth_user', JSON.stringify({ id: mock.id, email: mock.email }));
        } catch {}
        setUser({ id: mock.id, email: cleanEmail } as User);
        setProfile(mock);
        setProfileFetchAttempted(true);
        return { error: null, role: 'participant', isStaff: false };
      }

      // Offline / dev mode fallback when Supabase is not configured
      if (!isSupabaseConfigured) {
        const managedProfile = await verifyManagedStaffAccount();
        if (managedProfile) {
          return completeLocalStaffSignIn(managedProfile);
        }
        if (await verifyAuthorizedFallbackAdmin()) {
          const mock = await resolveMockProfile(cleanEmail, false);
          return completeLocalStaffSignIn(mock);
        }
        recordFailedAttempt();
        return { error: 'Invalid email or password.' };
      }

      // Check Super Admin-created managed accounts (Admin / Farm Staff) first
      const managedProfile = await verifyManagedStaffAccount();
      if (managedProfile) {
        return completeLocalStaffSignIn(managedProfile);
      }

      const race = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
        Promise.race<T | null>([p, new Promise<null>(res => setTimeout(() => res(null), ms))]);

      let result: { data: { user: User | null; session: Session | null }; error: { message: string } | null } | null = null;
      try {
        result = await race(
          supabase.auth.signInWithPassword({ email: cleanEmail, password }),
          4000
        );
      } catch {
        result = null;
      }

      if (!result) {
        if (await verifyAuthorizedFallbackAdmin()) {
          failedLoginAttempts = 0;
          const mock = await resolveMockProfile(cleanEmail, false);
          try {
            localStorage.setItem('aigms_auth_profile', JSON.stringify(mock));
            localStorage.setItem('aigms_auth_user', JSON.stringify({ id: mock.id, email: mock.email }));
          } catch {}
          setUser({ id: mock.id, email: cleanEmail } as User);
          setProfile(mock);
          setProfileFetchAttempted(true);
          return { error: null, role: mock.role, isStaff: true };
        }
        return { error: 'Login timed out - please check your connection and try again.' };
      }

      const { data, error } = result;
      if (error) {
        if (await verifyAuthorizedFallbackAdmin()) {
          failedLoginAttempts = 0;
          const mock = await resolveMockProfile(cleanEmail, false);
          try {
            localStorage.setItem('aigms_auth_profile', JSON.stringify(mock));
            localStorage.setItem('aigms_auth_user', JSON.stringify({ id: mock.id, email: mock.email }));
          } catch {}
          setUser({ id: mock.id, email: cleanEmail } as User);
          setProfile(mock);
          setProfileFetchAttempted(true);
          return { error: null, role: mock.role, isStaff: true };
        }
        recordFailedAttempt();
        return { error: 'Invalid email or password.' };
      }
      if (!data.user) {
        recordFailedAttempt();
        return { error: 'Sign in failed - no user returned.' };
      }

      failedLoginAttempts = 0;
      setUser(data.user);
      setSession(data.session);

      // Load the profile BEFORE returning so the caller can route by the real role.
      const loaded = await fetchProfile(data.user.id);
      if (!loaded) {
        await supabase.auth.signOut();
        return { error: 'Signed in, but your profile could not be loaded. Please try again.' };
      }
      return { error: null, role: loaded.role, isStaff: STAFF_ROLES.includes(loaded.role) };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'An unexpected error occurred' };
    }
  };

  const signUp = async (params: SignUpParams): Promise<{ error: string | null }> => {
    const { email, password, firstName, lastName, phone, tenantId } = params;
    try {
      const race = <T,>(p: Promise<T>, ms: number): Promise<T | null> =>
        Promise.race<T | null>([p, new Promise<null>(res => setTimeout(() => res(null), ms))]);

      const result = await race(
        supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              first_name: firstName,
              last_name: lastName,
              phone: phone ?? null,
              tenant_id: tenantId ?? null,
              role: 'participant',
            },
          },
        }),
        10000
      );
      if (!result) return { error: 'Sign up timed out - please try again.' };
      if (result.error) return { error: result.error.message };
      return { error: null };
    } catch (e: unknown) {
      return { error: e instanceof Error ? e.message : 'Sign up failed' };
    }
  };

  const signOut = async () => {
    try {
      localStorage.removeItem('aigms_auth_profile');
      localStorage.removeItem('aigms_auth_user');
    } catch {}
    setProfile(null);
    setUser(null);
    setSession(null);
    setProfileFetchAttempted(false);
    try {
      await Promise.race([
        supabase.auth.signOut(),
        new Promise<void>(resolve => setTimeout(resolve, 2000)),
      ]);
    } catch {
      // Ignore network/session errors during sign out; local session is already cleared
    }
  };

  const hasRole = (...roles: UserRole[]): boolean => {
    if (!profile) return false;
    return roles.includes(profile.role);
  };

  const isStaff = () => !!profile && STAFF_ROLES.includes(profile.role);

  const isSuperAdmin = () => hasRole('super_admin', 'd3_technical_admin');
  const isFarmStaff = () => hasRole('field_team');
  const isParticipant = () => hasRole('participant');

  const value: AuthContextValue = {
    user,
    session,
    profile,
    role: profile?.role ?? null,
    tenantId: profile?.tenant_id ?? null,
    isLoading,
    profileFetchAttempted,
    isAuthenticated: !!user,
    signIn,
    signUp,
    signOut,
    refreshProfile,
    hasRole,
    isStaff,
    isSuperAdmin,
    isFarmStaff,
    isParticipant,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
