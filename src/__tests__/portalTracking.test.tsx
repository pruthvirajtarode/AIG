import { describe, it, expect, beforeEach } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { AppDataProvider } from '@/contexts/AppDataContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { PortalDashboardPage } from '@/pages/portal/PortalDashboardPage';
import { PortalOrdersPage } from '@/pages/portal/PortalOrdersPage';
import { PortalCertificatesPage } from '@/pages/portal/PortalCertificatesPage';

class MemoryStorage implements Storage {
  private map = new Map<string, string>();
  get length(): number { return this.map.size; }
  clear(): void { this.map.clear(); }
  getItem(key: string): string | null { return this.map.has(key) ? this.map.get(key)! : null; }
  key(index: number): string | null { return Array.from(this.map.keys())[index] ?? null; }
  removeItem(key: string): void { this.map.delete(key); }
  setItem(key: string, value: string): void { this.map.set(key, String(value)); }
}

const TEST_DATA = {
  orders: [
    {
      id: 'ord-10009-id',
      order_ref: 'ORD-10009',
      participant: 'MHN',
      email: 'mhn@example.com',
      contact_number: '+65 8824 0612',
      programme: 'Australia to Singapore - Lamb',
      quantity: 1,
      total_amount: 650,
      currency: 'SGD',
      status: 'confirmed',
      created_at: '2026-11-26T10:00:00Z',
    },
    {
      id: 'ord-10001-id',
      order_ref: 'ORD-10001',
      participant: 'Haji Ahmad bin Ibrahim',
      email: 'ahmad@example.com',
      contact_number: '+65 9123 4567',
      programme: 'Australia to Singapore - Lamb',
      quantity: 1,
      total_amount: 650,
      currency: 'SGD',
      status: 'completed',
      created_at: '2026-11-20T10:00:00Z',
    },
  ],
  animals: [
    {
      id: 'anm-1',
      animal_ref: 'ANM-10009-01',
      animal_code: 'ANM-10009-01',
      order_ref: 'ORD-10009',
      animal_type: 'lamb',
      status: 'allocated',
      approx_weight: '45-50 kg',
      current_weight_kg: 48,
    },
  ],
  certificates: [
    {
      id: 'cert-1',
      certificate_ref: 'CERT-2026-0001',
      order_ref: 'ORD-10001',
      participant_name: 'Haji Ahmad bin Ibrahim',
      programme_name: 'Australia to Singapore - Lamb',
      status: 'generated',
      verification_code: 'VERIFY-10001',
    },
  ],
  participants: [
    {
      id: 'part-1',
      first_name: 'MHN',
      last_name: '',
      email: 'mhn@example.com',
      phone: '+6588240612',
      participant_ref: 'PRT-10009',
    },
  ],
  payments: [],
  programmes: [],
  suppliers: [],
  deliveries: [],
  exceptions: [],
  auditLogs: [],
};

function renderPortalAt(path: string, element: React.ReactElement) {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <ToastProvider>
          <AppDataProvider>
            <Routes>
              <Route path="/portal" element={element} />
              <Route path="/portal/orders" element={element} />
              <Route path="/portal/certificates" element={element} />
            </Routes>
          </AppDataProvider>
        </ToastProvider>
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Participant Portal Direct Tracking & Order Deep-Linking', () => {
  beforeEach(() => {
    const storage = new MemoryStorage();
    storage.setItem('aigms-data-v2', JSON.stringify(TEST_DATA));
    Object.defineProperty(globalThis, 'localStorage', {
      value: storage,
      configurable: true,
      writable: true,
    });
  });

  it('renders participant portal for queried order ORD-10009 for MHN', () => {
    const html = renderPortalAt('/portal?order=ORD-10009', <PortalDashboardPage />);
    expect(html).toContain('MHN');
    expect(html).toContain('ORD-10009');
    expect(html).toContain('My Orders');
    expect(html).toContain('Certificates');
  });

  it('supports orders page deep-link with ?order=ORD-10009', () => {
    const html = renderPortalAt('/portal/orders?order=ORD-10009', <PortalOrdersPage />);
    expect(html).toContain('ORD-10009');
    expect(html).toContain('Australia to Singapore - Lamb');
  });

  it('supports certificates page deep-link with ?order=ORD-10001', () => {
    const html = renderPortalAt('/portal/certificates?order=ORD-10001', <PortalCertificatesPage />);
    expect(html).toContain('My Certificates');
    expect(html).toContain('CERT-2026-0001');
  });

  it('renders participant sign in card with 3-field Order Name, Contact Number, Email when accessing portal/certificates without active session', () => {
    const html = renderPortalAt('/portal/certificates', <PortalCertificatesPage />);
    expect(html).toContain('Download Your Certificate');
    expect(html).toContain('Order Name');
    expect(html).toContain('Contact Number');
    expect(html).toContain('Email Address');
    expect(html).toContain('Order Reference');
    // Crucial isolation: must NOT leak company certificates to unauthenticated / unselected session
    expect(html).not.toContain('CERT-2026-0001');
  });

  it('strictly isolates orders sharing the same email and contact number by unique Order Name (Hussain vs Sara)', () => {
    const sharedData = {
      ...TEST_DATA,
      orders: [
        ...TEST_DATA.orders,
        {
          id: 'ord-hussain-id',
          order_ref: 'ORD-HUSSAIN-01',
          participant: 'Hussain',
          email: 'info@daredevildigital.com',
          contact_number: '88240612',
          programme: 'Australia to Singapore - Lamb',
          quantity: 1,
          total_amount: 345,
          currency: 'SGD',
          status: 'confirmed',
          created_at: '2026-12-01T10:00:00Z',
        },
        {
          id: 'ord-sara-id',
          order_ref: 'ORD-SARA-02',
          participant: 'Sara',
          email: 'info@daredevildigital.com',
          contact_number: '88240612',
          programme: 'Uganda - Goat',
          quantity: 1,
          total_amount: 165,
          currency: 'SGD',
          status: 'pending_payment',
          created_at: '2026-12-02T10:00:00Z',
        },
      ],
    };
    localStorage.setItem('aigms-data-v2', JSON.stringify(sharedData));

    // 1. Direct order link for Hussain must NOT show Sara's order even though email & contact match
    const hussainDirectHtml = renderPortalAt('/portal/orders?order=ORD-HUSSAIN-01', <PortalOrdersPage />);
    expect(hussainDirectHtml).toContain('ORD-HUSSAIN-01');
    expect(hussainDirectHtml).not.toContain('ORD-SARA-02');

    // 2. 3-field unique identity session (Order Name + Contact Number + Email) for Hussain
    localStorage.removeItem('aigms_portal_order_ref');
    localStorage.setItem('aigms_portal_order_name', 'Hussain');
    localStorage.setItem('aigms_portal_contact_number', '88240612');
    localStorage.setItem('aigms_portal_participant_email', 'info@daredevildigital.com');

    const hussain3FieldHtml = renderPortalAt('/portal/orders', <PortalOrdersPage />);
    expect(hussain3FieldHtml).toContain('ORD-HUSSAIN-01');
    expect(hussain3FieldHtml).not.toContain('ORD-SARA-02');
  });

  it('resolves orders and certificates when participant email is stored in portal session', () => {
    localStorage.setItem('aigms_portal_participant_email', 'ahmad@example.com');
    const html = renderPortalAt('/portal/certificates', <PortalCertificatesPage />);
    expect(html).toContain('My Certificates');
    expect(html).toContain('CERT-2026-0001');
    expect(html).toContain('Haji Ahmad bin Ibrahim');
  });

  it('verifies Meta WhatsApp certificate.ready template variable order aligns certificate_ref before order_ref', async () => {
    const { WHATSAPP_TEMPLATE_REGISTRY } = await import('@/services/notificationService');
    const certSpec = WHATSAPP_TEMPLATE_REGISTRY['certificate.ready'];
    expect(certSpec).toBeDefined();
    expect(certSpec.requiredVariables).toEqual(['participant_name', 'certificate_ref', 'order_ref', 'programme']);
  });

  it('clears all portal storage, sessionStorage, and auth cache keys on Sign Out / Switch', async () => {
    const { usePortalSession, PORTAL_EMAIL_STORAGE_KEY, PORTAL_ORDER_STORAGE_KEY, PORTAL_NAME_STORAGE_KEY, PORTAL_PHONE_STORAGE_KEY } =
      await import('@/hooks/usePortalSession');

    const sessStorage = new MemoryStorage();
    Object.defineProperty(globalThis, 'sessionStorage', {
      value: sessStorage,
      configurable: true,
      writable: true,
    });

    localStorage.setItem(PORTAL_EMAIL_STORAGE_KEY, 'ahmad@example.com');
    localStorage.setItem(PORTAL_ORDER_STORAGE_KEY, 'ORD-10001');
    localStorage.setItem(PORTAL_NAME_STORAGE_KEY, 'Haji Ahmad bin Ibrahim');
    localStorage.setItem(PORTAL_PHONE_STORAGE_KEY, '+6591234567');
    localStorage.setItem('aigms_tracked_order', 'ORD-10001');
    localStorage.setItem('aigms_auth_profile', JSON.stringify({ id: 'p1', role: 'participant', email: 'ahmad@example.com' }));
    localStorage.setItem('aigms_auth_user', JSON.stringify({ id: 'p1', email: 'ahmad@example.com' }));
    sessStorage.setItem('aigms_latest_created_order', 'ORD-10001');
    sessStorage.setItem('aigms_tracked_order', 'ORD-10001');

    let capturedSignOut: (() => void) | null = null;
    function SignOutCapture() {
      const s = usePortalSession();
      capturedSignOut = s.signOut;
      return null;
    }

    renderPortalAt('/portal?order=ORD-10001', <SignOutCapture />);
    expect(capturedSignOut).toBeTypeOf('function');
    capturedSignOut!();

    expect(localStorage.getItem(PORTAL_EMAIL_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(PORTAL_ORDER_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(PORTAL_NAME_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(PORTAL_PHONE_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem('aigms_tracked_order')).toBeNull();
    expect(localStorage.getItem('aigms_auth_profile')).toBeNull();
    expect(localStorage.getItem('aigms_auth_user')).toBeNull();
    expect(sessStorage.getItem('aigms_latest_created_order')).toBeNull();
    expect(sessStorage.getItem('aigms_tracked_order')).toBeNull();

    // After signing out, rendering /portal must show the Participant Sign In screen instead of stale orders
    const afterSignOutHtml = renderPortalAt('/portal', <PortalDashboardPage />);
    expect(afterSignOutHtml).toContain('Order Name');
    expect(afterSignOutHtml).not.toContain('ORD-10001');
  });
});
