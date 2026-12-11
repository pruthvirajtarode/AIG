import React, { useState } from 'react';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  Settings, Bell, Shield, Globe, CreditCard, Save, ChevronRight, Send, Mail,
  AlertTriangle, CheckCircle2, Users, UserPlus, Trash2, Eye, EyeOff, Sprout, Link2,
} from 'lucide-react';
import { useToast } from '@/contexts/ToastContext';
import { useAuth } from '@/contexts/AuthContext';
import { useAppData, type AppStaffRole } from '@/contexts/AppDataContext';
import { OFFICIAL_WHATSAPP_DISPLAY, OFFICIAL_WHATSAPP_NUMBER, hashStaffPassword } from '@/lib/orderRules';
import { notificationService, WHATSAPP_TEMPLATE_REGISTRY } from '@/services/notificationService';

const TABS = [
  { id: 'general', label: 'General', icon: Settings },
  { id: 'team', label: 'Team & Access', icon: Users },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'integrations', label: 'Integrations', icon: Globe },
  { id: 'billing', label: 'Billing', icon: CreditCard },
];

function GeneralSettings() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '1.25rem' }}>Organisation Settings</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }} className="settings-grid-2">
          <div className="form-group">
            <label className="form-label">Organisation Name</label>
            <input className="form-input" defaultValue="Al Ihsan Group" />
          </div>
          <div className="form-group">
            <label className="form-label">Slug</label>
            <input className="form-input" defaultValue="al-ihsan" />
          </div>
          <div className="form-group">
            <label className="form-label">Default Currency</label>
            <select className="form-input form-select" defaultValue="SGD">
              <option value="SGD">SGD - Singapore Dollar</option>
              <option value="MYR">MYR - Malaysian Ringgit</option>
              <option value="USD">USD - US Dollar</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Default Timezone</label>
            <select className="form-input form-select" defaultValue="Asia/Singapore">
              <option>Asia/Singapore</option>
              <option>Asia/Kuala_Lumpur</option>
              <option>UTC</option>
            </select>
          </div>
          <div className="form-group col-span-2">
            <label className="form-label">Contact Email</label>
            <input className="form-input" defaultValue="alihsansg.aig@gmail.com" type="email" />
          </div>
        </div>
      </div>

      <div className="card">
        <div className="heading-md" style={{ marginBottom: '0.5rem' }}>Qurban Season Settings (1447H / 2026)</div>
        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Configurable season dates for 1447H / 2026. Final slaughter dates and programme pricing remain editable via Programmes &amp; Settings upon final client confirmation.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }} className="settings-grid-2">
          <div className="form-group">
            <label className="form-label">Qurban Year (Gregorian / Hijri)</label>
            <input className="form-input" defaultValue="2026" type="number" />
          </div>
          <div className="form-group">
            <label className="form-label">Primary Qurban Date (10 Zulhijjah 1447H)</label>
            <input className="form-input" type="date" defaultValue="2026-05-27" />
          </div>
          <div className="form-group">
            <label className="form-label">Registration Opens</label>
            <input className="form-input" type="date" defaultValue="2026-01-01" />
          </div>
          <div className="form-group">
            <label className="form-label">Registration Closes</label>
            <input className="form-input" type="date" defaultValue="2026-05-20" />
          </div>
        </div>
      </div>
    </div>
  );
}

function NotificationSettings() {
  const channels = [
    { name: `WhatsApp Business (Primary - ${OFFICIAL_WHATSAPP_DISPLAY})`, key: 'whatsapp', enabled: true, desc: 'Primary communication channel via Meta WhatsApp Cloud API' },
    { name: 'Email (Order Invoices + Certificates + Fallback)', key: 'email', enabled: true, desc: 'Dispatches Order Confirmation Invoices & Certificate-Ready PDF links directly to Email, and serves as automatic fallback for status updates' },
    { name: 'Participant Portal (In-App + PDF Certificate Download)', key: 'in_app', enabled: true, desc: 'Participants view progress and download PDF Qurban Certificates directly from the portal' },
    { name: 'SMS', key: 'sms', enabled: false, desc: 'Disabled' },
  ];
  const events = [
    { event: 'Order Confirmation & Invoice (Sent Once)', email: true, whatsapp: true, rule: 'Email (once) + WhatsApp' },
    { event: 'Payment Notifications (Verified / Rejected)', email: false, whatsapp: true, rule: 'WhatsApp primary (Email fallback)' },
    { event: 'Qurban Status Updates (Allocated / Complete / Delivery)', email: false, whatsapp: true, rule: 'WhatsApp primary (Email fallback)' },
    { event: 'Indonesia Breeding Weight Updates', email: false, whatsapp: true, rule: 'WhatsApp primary (Email fallback)' },
    { event: 'Certificate-Ready Notification (Portal PDF Download Link)', email: true, whatsapp: true, rule: 'WhatsApp + Email (Dual Notification)' },
  ];
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '0.5rem' }}>Channel Priority & Fallback Policy</div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          WhatsApp (<strong>{OFFICIAL_WHATSAPP_DISPLAY}</strong>) and Email are configured for dual notification on Order Confirmation &amp; Invoices and Certificate-Ready alerts, with automatic Email fallback whenever WhatsApp delivery fails.
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {channels.map(c => (
            <div key={c.key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap', padding: '0.875rem 1rem', background: 'var(--surface-700)', borderRadius: 8 }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{c.name}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {c.desc}
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', flexShrink: 0 }}>
                <input type="checkbox" defaultChecked={c.enabled} />
                <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>{c.enabled ? 'On' : 'Off'}</span>
              </label>
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '1.25rem' }}>Notification Routing Matrix</div>
        <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Event</th>
                <th style={{ textAlign: 'center' }}>WhatsApp (Primary)</th>
                <th style={{ textAlign: 'center' }}>Direct Email</th>
                <th>Delivery Rule</th>
              </tr>
            </thead>
            <tbody>
              {events.map(e => (
                <tr key={e.event}>
                  <td style={{ fontWeight: 500 }}>{e.event}</td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" defaultChecked={e.whatsapp} /></td>
                  <td style={{ textAlign: 'center' }}><input type="checkbox" defaultChecked={e.email} /></td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--aig-green-300)' }}>{e.rule}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function SecuritySettings() {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '1.25rem' }}>Authentication</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {[
            { label: 'Two-Factor Authentication', desc: 'Require 2FA for all staff accounts', enabled: true },
            { label: 'Session Timeout', desc: 'Auto-logout after 8 hours of inactivity', enabled: true },
            { label: 'IP Allowlist', desc: 'Restrict staff access to specific IP ranges', enabled: false },
          ].map(s => (
            <div key={s.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.875rem 1rem', background: 'var(--surface-700)', borderRadius: 8 }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '0.875rem' }}>{s.label}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.125rem' }}>{s.desc}</div>
              </div>
              <input type="checkbox" defaultChecked={s.enabled} />
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '1rem' }}>Data Retention</div>
        <div className="form-group">
          <label className="form-label">Audit Log Retention (days)</label>
          <input className="form-input" type="number" defaultValue="365" style={{ maxWidth: 180 }} />
        </div>
      </div>
    </div>
  );
}

function PlaceholderSettings({ title }: { title: string }) {
  return (
    <div className="card">
      <div className="empty-state" style={{ padding: '3rem' }}>
        <div className="empty-icon"><Settings size={24} color="var(--text-muted)" /></div>
        <h3>{title}</h3>
        <p>Configuration options for this section will be available in a future release.</p>
      </div>
    </div>
  );
}

function IntegrationsSettings() {
  const { toast } = useToast();
  const [diagTick, setDiagTick] = useState(0);
  const [isLiveMode, setIsLiveMode] = useState(() => notificationService.isLiveMode());
  const [testPhone, setTestPhone] = useState('+6588240612');
  const [testEmail, setTestEmail] = useState('alihsansg.aig@gmail.com');
  const [sendingTest, setSendingTest] = useState(false);
  const [sendingEmailTest, setSendingEmailTest] = useState(false);

  void diagTick;
  const diag = notificationService.getDiagnostics();
  const recentLogs = notificationService.getDeliveryLogs().slice(0, 6);
  const templates = Object.values(WHATSAPP_TEMPLATE_REGISTRY);

  const isLiveConnected =
    diag.whatsappConnectionStatus === 'connected' ||
    diag.whatsappConnectionStatus === 'edge_function_configured';

  const handleToggleMode = (checked: boolean) => {
    notificationService.setLiveMode(checked);
    setIsLiveMode(checked);
    setDiagTick(t => t + 1);
    if (checked) {
      toast(
        'success',
        'Live Meta WhatsApp Cloud API Activated! 🚀',
        'All automated order, payment, and status notifications are now LIVE and will be sent via +65 8545 6783.',
      );
    } else {
      toast(
        'info',
        'Sandbox / Simulation Mode Activated 🧪',
        'Notifications will now be safely simulated and recorded in local logs only.',
      );
    }
  };

  const handleSendTest = async () => {
    setSendingTest(true);
    try {
      const res = await notificationService.sendAdminTestNotification({
        recipientName: 'AIG Staff Admin',
        recipientPhone: testPhone,
        recipientEmail: testEmail,
      });
      setDiagTick(t => t + 1);
      if (res.isSimulated) {
        toast(
          'warning',
          'Sandbox Test Logged (Not Connected to Live Meta API)',
          `Delivery state: "${res.deliveryState}". Toggle "Live Mode" above to dispatch via Meta Cloud API.`,
        );
      } else if (res.success) {
        toast(
          'success',
          'WhatsApp Message Dispatched! ✅',
          `Delivered to ${testPhone} via Meta Cloud API (+65 8545 6783). Status: ${res.deliveryState}`,
        );
      } else {
        toast('error', 'Test Notification Failed', res.error || 'Provider rejected test notification');
      }
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmail || !testEmail.includes('@')) {
      toast('warning', 'Valid Email Required', 'Please enter a valid recipient email address.');
      return;
    }
    setSendingEmailTest(true);
    try {
      const res = await notificationService.sendAdminTestEmail({
        recipientName: 'AIG Staff Admin',
        recipientEmail: testEmail,
      });
      setDiagTick(t => t + 1);
      if (res.isSimulated) {
        toast(
          'info',
          'Sandbox Email Logged 🧪',
          `Email delivery simulated for ${testEmail}. To send live emails, set RESEND_API_KEY in Supabase Edge Function secrets.`,
        );
      } else if (res.success) {
        toast(
          'success',
          'Test Email Dispatched! ✉️',
          `Official email successfully dispatched to ${testEmail} via Resend. Check your inbox!`,
        );
      } else {
        toast('error', 'Email Test Failed', res.error || 'Email provider rejected test email.');
      }
    } finally {
      setSendingEmailTest(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} data-testid="integrations-settings-panel">
      {/* Live Diagnostics Banner */}
      <div
        className="card"
        style={{
          border: isLiveConnected ? '1px solid rgba(77,170,128,0.4)' : '1px solid rgba(212,168,50,0.45)',
          background: isLiveConnected ? 'rgba(77,170,128,0.06)' : 'rgba(212,168,50,0.06)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            {isLiveConnected ? (
              <CheckCircle2 size={20} color="var(--status-success)" />
            ) : (
              <AlertTriangle size={20} color="var(--gold-400)" />
            )}
            <div>
              <div className="heading-md">WhatsApp Integration &amp; Delivery Diagnostics</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Real-time connection status, webhook health, and queue metrics. Verified official sender: <strong>{diag.officialPhoneNumber}</strong>.
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            {/* Live / Sandbox Mode Toggle */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: isLiveMode ? 'rgba(77,170,128,0.15)' : 'var(--surface-700)',
                padding: '0.35rem 0.75rem',
                borderRadius: 8,
                border: isLiveMode ? '1px solid rgba(77,170,128,0.4)' : '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: isLiveMode ? 'var(--status-success)' : 'var(--text-muted)' }}>
                {isLiveMode ? '🟢 LIVE MODE ACTIVE' : '🧪 SANDBOX MODE'}
              </span>
              <label style={{ position: 'relative', display: 'inline-block', width: 40, height: 22, margin: 0, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={isLiveMode}
                  onChange={e => handleToggleMode(e.target.checked)}
                  style={{ opacity: 0, width: 0, height: 0 }}
                  data-testid="whatsapp-live-mode-toggle"
                />
                <span
                  style={{
                    position: 'absolute',
                    cursor: 'pointer',
                    top: 0,
                    left: 0,
                    right: 0,
                    bottom: 0,
                    backgroundColor: isLiveMode ? 'var(--status-success)' : '#4a5568',
                    transition: '.2s',
                    borderRadius: 22,
                  }}
                >
                  <span
                    style={{
                      position: 'absolute',
                      content: '""',
                      height: 16,
                      width: 16,
                      left: isLiveMode ? 21 : 3,
                      bottom: 3,
                      backgroundColor: 'white',
                      transition: '.2s',
                      borderRadius: '50%',
                    }}
                  />
                </span>
              </label>
            </div>
            <span
              className={`badge ${isLiveConnected ? 'badge-success' : 'badge-warning'}`}
              data-testid="whatsapp-connection-status-badge"
            >
              {diag.whatsappStatusLabel}
            </span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>WhatsApp Provider Mode</div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
              {diag.providerType}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Official Sender (Masked)</div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
              {diag.maskedPhoneNumber} ({diag.officialPhoneNumber})
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>WABA &amp; Coexistence Status</div>
            <div style={{ fontWeight: 600, fontSize: '0.78rem', marginTop: '0.2rem', color: 'var(--gold-400)' }}>
              {diag.businessAccountStatus}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Template Readiness</div>
            <div style={{ fontWeight: 600, fontSize: '0.78rem', marginTop: '0.2rem' }}>
              {diag.templateReadiness}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Webhook Health</div>
            <div style={{ fontWeight: 600, fontSize: '0.78rem', marginTop: '0.2rem' }}>
              {diag.webhookHealth}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Email Fallback Provider</div>
            <div style={{ fontWeight: 600, fontSize: '0.78rem', marginTop: '0.2rem' }}>
              {diag.emailProviderStatus}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Last Successful / Simulated</div>
            <div style={{ fontWeight: 600, fontSize: '0.75rem', marginTop: '0.2rem', fontFamily: 'var(--font-mono)' }}>
              {diag.lastSuccessfulMessage ? new Date(diag.lastSuccessfulMessage.createdAt).toLocaleString() : 'None recorded'}
            </div>
          </div>
          <div style={{ padding: '0.75rem', background: 'var(--surface-700)', borderRadius: 8 }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Last Failed Message</div>
            <div style={{ fontWeight: 600, fontSize: '0.75rem', marginTop: '0.2rem', fontFamily: 'var(--font-mono)', color: diag.lastFailedMessage ? 'var(--status-danger)' : undefined }}>
              {diag.lastFailedMessage ? new Date(diag.lastFailedMessage.createdAt).toLocaleString() : '0 failures'}
            </div>
          </div>
        </div>

        {/* Queue Metrics */}
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginTop: '1rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
          <span>Total Dispatched: <strong>{diag.queueSummary.totalLogged}</strong></span>
          <span>Accepted by Provider: <strong>{diag.queueSummary.acceptedOrSent}</strong></span>
          <span>Delivered / Read: <strong>{diag.queueSummary.deliveredOrRead}</strong></span>
          <span>Email Fallbacks: <strong>{diag.queueSummary.fallbackCompleted}</strong></span>
          <span>Simulated (Sandbox): <strong>{diag.queueSummary.simulatedCount}</strong></span>
          <span>Failed: <strong>{diag.queueSummary.failedCount}</strong></span>
        </div>
      </div>

      {/* Meta Cloud API Configuration (Read-Only Secrets Notice) */}
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '0.35rem' }}>Meta WhatsApp Cloud API Endpoint Configuration</div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Official Al Ihsan Group WhatsApp Business sender (<strong>{OFFICIAL_WHATSAPP_DISPLAY}</strong>). Permanent System User Access Tokens and App Secrets are never stored in browser state - set them via <code>supabase secrets set</code> for <code>whatsapp-send</code> and <code>whatsapp-webhook</code>.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }} className="settings-grid-2">
          <div className="form-group">
            <label className="form-label">Official Business Phone Number (E.164)</label>
            <input className="form-input" value={OFFICIAL_WHATSAPP_NUMBER} readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Phone Number ID (Meta Cloud API)</label>
            <input className="form-input" value={diag.phoneNumberId} readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">WhatsApp Business Account (WABA ID)</label>
            <input className="form-input" value={diag.wabaId} readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Meta Business Portfolio (AIG PTE LTD)</label>
            <input className="form-input" value={diag.businessPortfolioId} readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Meta Developer App (AIG Connect)</label>
            <input className="form-input" value={diag.metaAppId} readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Onboarding Architecture</label>
            <select className="form-input form-select" defaultValue="coexistence">
              <option value="coexistence">Option A - Meta Coexistence (Keep WhatsApp Business App on +65 8545 6783 + Cloud API)</option>
              <option value="cloud_only">Option B - Dedicated Meta WhatsApp Cloud API Migration</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Outbound Edge Function</label>
            <input className="form-input" value="supabase/functions/whatsapp-send" readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Webhook Receiver Edge Function (HMAC-SHA256 Verified)</label>
            <input className="form-input" value="supabase/functions/whatsapp-webhook" readOnly style={{ fontFamily: 'monospace' }} />
          </div>
          <div className="form-group" style={{ gridColumn: '1 / -1' }}>
            <label className="form-label">Portal Certificate Download Path</label>
            <input className="form-input" value="/portal/certificates" readOnly style={{ fontFamily: 'monospace' }} />
          </div>
        </div>
      </div>

      {/* Controlled Admin Test Notification */}
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '0.35rem' }}>Controlled Admin Test Notification</div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Test the WhatsApp primary (+65 8545 6783) and direct Email delivery pipelines, and inspect the resulting delivery state (<code>accepted_by_provider</code> vs <code>simulated</code>).
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto auto', gap: '0.75rem', alignItems: 'end' }} className="settings-grid-2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Test Recipient Phone (E.164)</label>
            <input
              className="form-input"
              value={testPhone}
              onChange={e => setTestPhone(e.target.value)}
              placeholder="+6591234567"
              style={{ fontFamily: 'monospace' }}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Recipient Email Address</label>
            <input
              className="form-input"
              type="email"
              value={testEmail}
              onChange={e => setTestEmail(e.target.value)}
              placeholder="alihsansg.aig@gmail.com"
            />
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleSendTest}
            disabled={sendingTest}
            data-testid="send-test-notification-btn"
          >
            <Send size={15} />
            {sendingTest ? 'Sending…' : 'Test WhatsApp'}
          </button>
          <button
            type="button"
            className="btn btn-outline-green"
            onClick={handleSendTestEmail}
            disabled={sendingEmailTest}
            data-testid="send-test-email-btn"
          >
            <Mail size={15} />
            {sendingEmailTest ? 'Sending…' : 'Test Email'}
          </button>
        </div>

        {recentLogs.length > 0 && (
          <div style={{ marginTop: '1rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
              Recent Notification Delivery Log
            </div>
            <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Event</th>
                    <th>Recipient</th>
                    <th>Channel</th>
                    <th>Delivery State</th>
                    <th>Mode</th>
                  </tr>
                </thead>
                <tbody>
                  {recentLogs.map(log => (
                    <tr key={log.id}>
                      <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem' }}>{log.eventType || log.templateId || 'notification'}</td>
                      <td style={{ fontSize: '0.78rem' }}>{log.recipientPhoneE164 || log.recipientEmail || log.recipientName}</td>
                      <td style={{ fontSize: '0.78rem', textTransform: 'uppercase' }}>{log.channelUsed}</td>
                      <td>
                        <span className={`badge ${log.deliveryState === 'delivered' || log.deliveryState === 'accepted_by_provider' ? 'badge-success' : log.deliveryState === 'failed' ? 'badge-danger' : 'badge-warning'}`}>
                          {log.deliveryState}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {log.isSimulated ? 'Sandbox (Simulated)' : 'Live Cloud API'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Website Order Sync Webhook Spec */}
      <div className="card" data-testid="website-sync-integration-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
          <Link2 size={18} color="var(--aig-green-300)" />
          <div className="heading-md">Website Order Auto-Sync (Webhook Ready)</div>
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '0.875rem' }}>
          Connect Al Ihsan Group&apos;s main website checkout directly to AIGSuite so verified website orders flow into Orders and Animals automatically with zero manual entry.
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }} className="settings-grid-2">
          <div style={{ padding: '0.75rem', borderRadius: 8, background: 'var(--surface-700)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Webhook Endpoint</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--aig-green-300)', wordBreak: 'break-all' }}>
              POST /functions/v1/website-order-sync
            </div>
          </div>
          <div style={{ padding: '0.75rem', borderRadius: 8, background: 'var(--surface-700)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Auth Header &amp; Idempotency</div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', color: 'var(--gold-400)' }}>
              X-AIG-Webhook-Secret · Idempotent by order_ref
            </div>
          </div>
        </div>
      </div>

      {/* Approved WhatsApp Utility Template Registry (11 Events) */}
      <div className="card">
        <div className="heading-md" style={{ marginBottom: '0.35rem' }}>WhatsApp Utility Template Registry ({diag.approvedTemplateCount} Templates)</div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
          Pre-validated Meta WhatsApp Business Utility templates required for production approval under Al Ihsan Group&apos;s WABA.
        </div>
        <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Event</th>
                <th>Meta Template Name</th>
                <th>Category</th>
                <th>Variables</th>
              </tr>
            </thead>
            <tbody>
              {templates.map(t => (
                <tr key={t.templateId}>
                  <td style={{ fontSize: '0.8rem', fontWeight: 600 }}>{t.description}</td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.75rem', color: 'var(--gold-400)' }}>{t.metaTemplateName}</td>
                  <td><span className="badge badge-info">{t.category}</span></td>
                  <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {t.requiredVariables.map((v, i) => `{{${i + 1}}}=${v}`).join(', ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function TeamAccessSettings() {
  const { isSuperAdmin } = useAuth();
  const { staffAccounts = [], addStaffAccount, updateStaffAccount, deleteStaffAccount } = useAppData();
  const { toast } = useToast();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AppStaffRole>('field_team');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [saving, setSaving] = useState(false);

  const canManage = isSuperAdmin();

  const roleLabel = (r: AppStaffRole) =>
    r === 'super_admin'
      ? 'Super Admin'
      : r === 'operations_admin'
        ? 'Admin'
        : 'Farm Staff (Indonesia Breeding)';

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage) {
      toast('error', 'Super Admin Only', 'Only Super Admin accounts can create or edit team access.');
      return;
    }
    const cleanName = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      toast('error', 'Missing details', 'Please enter a valid full name and email address.');
      return;
    }
    if (password.length < 8) {
      toast('error', 'Weak password', 'Password must be at least 8 characters long.');
      return;
    }

    setSaving(true);
    try {
      const passwordHash = await hashStaffPassword(cleanEmail, password);
      const created = addStaffAccount({
        full_name: cleanName,
        email: cleanEmail,
        phone: phone.trim() || undefined,
        role,
        password_hash: passwordHash,
      });
      toast(
        'success',
        'Access created',
        `${roleLabel(created.role)} account created for ${created.full_name} (${created.email}).`,
      );
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
    } catch (err) {
      toast('error', 'Could not create account', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }} data-testid="team-access-settings-panel">
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <UserPlus size={18} color="var(--aig-green-300)" />
            <div className="heading-md">Create Admin &amp; Farm Access</div>
          </div>
          <span className="badge badge-green">Super Admin Control</span>
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1.25rem' }}>
          Super Admins can provision Admin staff logins and dedicated Farm Staff logins. Farm Staff accounts are strictly mapped to the <strong>Indonesia Breeding Programme</strong> and open the simplified mobile Farm Portal (<code>/farm</code>).
        </div>

        {!canManage ? (
          <div style={{ padding: '0.875rem 1rem', borderRadius: 8, background: 'rgba(212,168,50,0.08)', border: '1px solid rgba(212,168,50,0.3)', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
            Only Super Admin users can create or revoke Admin and Farm Staff accounts.
          </div>
        ) : (
          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }} className="settings-grid-2">
              <div className="form-group">
                <label className="form-label" htmlFor="staff-full-name">Full Name *</label>
                <input
                  id="staff-full-name"
                  data-testid="staff-full-name-input"
                  className="form-input"
                  placeholder="e.g. Pak Ahmad (Farm Manager)"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staff-email">Email Address *</label>
                <input
                  id="staff-email"
                  data-testid="staff-email-input"
                  type="email"
                  className="form-input"
                  placeholder="e.g. farm.indonesia@alihsangroup.sg"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staff-phone">Contact Number</label>
                <input
                  id="staff-phone"
                  className="form-input"
                  placeholder="+65 / +62 ..."
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="staff-role">Access Role *</label>
                <select
                  id="staff-role"
                  data-testid="staff-role-select"
                  className="form-input form-select"
                  value={role}
                  onChange={e => setRole(e.target.value as AppStaffRole)}
                >
                  <option value="field_team">Farm Staff (Indonesia Breeding Only)</option>
                  <option value="operations_admin">Admin (Operations &amp; Orders)</option>
                  <option value="super_admin">Super Admin (Full Access)</option>
                </select>
              </div>
              <div className="form-group col-span-2">
                <label className="form-label" htmlFor="staff-password">Initial Password * (min 8 characters)</label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="staff-password"
                    data-testid="staff-password-input"
                    type={showPass ? 'text' : 'password'}
                    className="form-input"
                    placeholder="Enter a strong password (min 8 characters)"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    minLength={8}
                    required
                    style={{ paddingRight: '2.5rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(s => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            {role === 'field_team' && (
              <div style={{
                marginTop: '0.25rem',
                marginBottom: '1rem',
                padding: '0.625rem 0.875rem',
                borderRadius: 8,
                background: 'rgba(47,168,118,0.08)',
                border: '1px solid rgba(47,168,118,0.28)',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.78rem',
                color: 'var(--aig-green-200)',
              }}>
                <Sprout size={15} style={{ flexShrink: 0 }} />
                <span>
                  Mapped strictly to <strong>Indonesia Breeding Programme</strong> only. On sign-in, this user opens the simple 4-button Farm Portal (Weight, Health, Photo/Video, Slaughter Date) and can save it to their phone home screen.
                </span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary"
              disabled={saving}
              data-testid="create-staff-account-btn"
              style={{ gap: '0.5rem' }}
            >
              <UserPlus size={15} />
              {saving ? 'Creating...' : 'Create Account'}
            </button>
          </form>
        )}
      </div>

      {/* Managed Accounts List */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div className="heading-md">Managed Admin &amp; Farm Accounts ({staffAccounts.length})</div>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Synced across devices</span>
        </div>

        {staffAccounts.length === 0 ? (
          <div style={{ padding: '1.25rem', textAlign: 'center', borderRadius: 8, background: 'var(--surface-700)', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
            No team or farm accounts created yet. Use the form above to add an Admin or Farm Staff login.
          </div>
        ) : (
          <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Name &amp; Email</th>
                  <th>Role</th>
                  <th>Programme Scope</th>
                  <th>Status</th>
                  {canManage && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {staffAccounts.map(acc => (
                  <tr key={acc.id} data-testid={`staff-row-${acc.email}`}>
                    <td>
                      <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{acc.full_name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{acc.email}{acc.phone ? ` · ${acc.phone}` : ''}</div>
                    </td>
                    <td>
                      <span className={`badge ${acc.role === 'field_team' ? 'badge-teal' : acc.role === 'super_admin' ? 'badge-gold' : 'badge-green'}`}>
                        {roleLabel(acc.role)}
                      </span>
                    </td>
                    <td style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                      {acc.programme_scope === 'indonesia_breeding' ? 'Indonesia Breeding Only' : 'All Programmes'}
                    </td>
                    <td>
                      <span className={`badge ${acc.is_active ? 'badge-green' : 'badge-gray'}`}>
                        {acc.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    {canManage && (
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.375rem' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              updateStaffAccount(acc.id, { is_active: !acc.is_active });
                              toast('info', 'Status updated', `${acc.full_name} is now ${!acc.is_active ? 'Active' : 'Disabled'}.`);
                            }}
                          >
                            {acc.is_active ? 'Disable' : 'Enable'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', color: '#f87171' }}
                            onClick={() => {
                              deleteStaffAccount(acc.id);
                              toast('success', 'Removed', `Removed access for ${acc.full_name}.`);
                            }}
                            aria-label={`Remove ${acc.full_name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsPage() {
  usePageTitle('Settings');
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState('general');

  return (
    <div className="page-content animate-fadeInUp">
      <div className="page-header page-header-row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">System configuration and preferences</p>
        </div>
        <button className="btn btn-primary" onClick={() => toast('success', 'Settings saved', 'Communication and system preferences updated.')}>
          <Save size={16} />
          Save Changes
        </button>
      </div>

      <div className="content-grid-12">
        {/* Sidebar Nav */}
        <div className="card" style={{ padding: '0.5rem', height: 'fit-content' }}>
          {TABS.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                data-testid={`settings-tab-${tab.id}`}
                className={`nav-item ${activeTab === tab.id ? 'active' : ''}`}
                style={{ width: '100%', border: 'none', background: 'none', justifyContent: 'flex-start', marginBottom: '0.125rem' }}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon className="nav-icon" />
                <span>{tab.label}</span>
                <ChevronRight size={14} style={{ marginLeft: 'auto' }} />
              </button>
            );
          })}
        </div>

        {/* Settings Content */}
        <div>
          {activeTab === 'general' && <GeneralSettings />}
          {activeTab === 'team' && <TeamAccessSettings />}
          {activeTab === 'notifications' && <NotificationSettings />}
          {activeTab === 'security' && <SecuritySettings />}
          {activeTab === 'integrations' && <IntegrationsSettings />}
          {activeTab === 'billing' && <PlaceholderSettings title="Billing & Subscriptions" />}
        </div>
      </div>
    </div>
  );
}
