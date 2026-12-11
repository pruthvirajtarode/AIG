import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShoppingCart, CreditCard, Dog, Truck, Award,
  TrendingUp, TrendingDown, AlertTriangle,
  ArrowUpRight, Activity, Radio, RefreshCw, Sprout, CheckCircle2, Clock, HeartPulse, Scale,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell,
} from 'recharts';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/contexts/ToastContext';
import { useAppData } from '@/contexts/AppDataContext';
import {
  formatDeliveryPortion,
  formatPaymentMethod,
  formatServiceType,
  isBreedingProgramme,
  isBreedingWeightOverdue,
  isBreedingHealthCheckDue,
  normaliseProgrammeMatch,
  summarizeOrderPortions,
} from '@/lib/orderRules';

// ── Mock data ────────────────────────────────────────────────
const REVENUE_DATA = [
  { month: 'May', revenue: 0 },
  { month: 'Jun', revenue: 0 },
  { month: 'Jul', revenue: 0 },
  { month: 'Aug', revenue: 0 },
  { month: 'Sep', revenue: 0 },
  { month: 'Oct', revenue: 0 },
];

const ORDER_DIST = [
  { name: 'Confirmed',   value: 0, color: '#3b82f6' },
  { name: 'In Progress', value: 0, color: '#a855f7' },
  { name: 'Completed',   value: 0, color: '#22c55e' },
  { name: 'Pending',     value: 0, color: '#eab308' },
];

const DAILY_ORDERS = [
  { day: 'Mon', orders: 0 },
  { day: 'Tue', orders: 0 },
  { day: 'Wed', orders: 0 },
  { day: 'Thu', orders: 0 },
  { day: 'Fri', orders: 0 },
  { day: 'Sat', orders: 0 },
  { day: 'Sun', orders: 0 },
];

const RECENT_ORDERS: { ref: string; participant: string; programme: string; amount: string; status: string }[] = [];

const EXCEPTIONS: { severity: string; title: string; ref: string; time: string }[] = [];

const SEVERITY_COLORS: Record<string, string> = {
  critical: 'var(--danger)',
  high: 'var(--orange)',
  medium: 'var(--warning)',
  low: 'var(--info)',
};

function StatCard({
  icon: Icon,
  iconBg,
  label,
  value,
  delta,
  deltaPositive,
  subtitle,
}: {
  icon: React.ElementType;
  iconBg: string;
  label: string;
  value: string;
  delta?: string;
  deltaPositive?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="stat-card">
      <div className="stat-icon" style={{ background: iconBg }}>
        <Icon size={20} color="#fff" />
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {delta && (
        <div className={`stat-delta ${deltaPositive ? 'positive' : 'negative'}`}>
          {deltaPositive ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
          {delta}
        </div>
      )}
      {subtitle && (
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.5rem' }}>{subtitle}</div>
      )}
    </div>
  );
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div style={{
        background: '#0d1810',
        border: '1px solid rgba(212, 168, 50, 0.35)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)',
        borderRadius: 8,
        padding: '0.5rem 0.875rem',
        fontSize: '0.8125rem',
      }}>
        {label && <div style={{ color: 'var(--text-muted)', marginBottom: 4, fontWeight: 500 }}>{label}</div>}
        {payload.map((p: any, i: number) => (
          <div key={i} style={{ color: p.color || 'var(--aig-green-300)', fontWeight: 700, fontSize: '0.875rem' }}>
            {p.name === 'revenue' ? `SGD ${p.value.toLocaleString()}` : `${p.name && p.name !== 'orders' ? `${p.name}: ` : ''}${p.value} orders`}
          </div>
        ))}
      </div>
    );
  }
  return null;
};

const PieTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    const data = payload[0];
    const color = data.payload?.color || data.color || data.fill || 'var(--gold-400)';
    return (
      <div style={{
        background: '#0d1810',
        border: '1px solid rgba(212, 168, 50, 0.4)',
        boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)',
        borderRadius: 8,
        padding: '0.5rem 0.875rem',
        fontSize: '0.8125rem',
        display: 'flex',
        alignItems: 'center',
        gap: '0.5rem',
      }}>
        <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
        <span style={{ color: '#ffffff', fontWeight: 600 }}>{data.name}:</span>
        <span style={{ color: 'var(--gold-400)', fontWeight: 700 }}>{data.value}</span>
      </div>
    );
  }
  return null;
};

export function DashboardPage() {
  usePageTitle('Dashboard');
  const { toast } = useToast();
  const { orders, animals, payments, deliveries, certificates, programmes, exceptions, refreshFromCloud, isCloudSyncing, lastCloudSync } = useAppData();
  const [liveMode, setLiveMode] = useState(false);
  const [subView, setSubView] = useState<'overview' | 'finance' | 'farm'>('overview');

  // Compute live stats from real data
  const activeOrders = orders.filter(o => o.status !== 'cancelled' && o.status !== 'refunded');
  const totalOrders = orders.filter(o => o.status !== 'cancelled').length;
  const verifiedPayments = payments.filter(p => p.status === 'verified');
  const pendingPayments = payments.filter(p => ['pending', 'submitted', 'under_review'].includes(p.status));
  const totalRevenue = verifiedPayments.reduce((s, p) => s + p.amount, 0);
  const pendingRevenue = pendingPayments.reduce((s, p) => s + p.amount, 0);
  const pendingPaymentOrders = activeOrders.filter(o =>
    ['pending_payment', 'payment_submitted', 'payment_under_review', 'payment_rejected'].includes(o.status),
  );
  const installmentPendingOrders = activeOrders.filter(
    o => o.payment_method === 'installment' && (o.installments_paid ?? 0) < (o.installment_count ?? 2),
  );
  const overdueInstallmentOrders = installmentPendingOrders.filter(o =>
    (o.installment_schedule ?? []).some(
      s => s.status === 'pending' && Date.parse(s.dueDate) < Date.now(),
    ),
  );

  // Indonesia Breeding Farm sub-dashboard metrics
  const breedingAnimals = animals.filter(a => {
    const prog = programmes.find(
      p => (a.programme_id && p.id === a.programme_id) ||
        (a.programme && normaliseProgrammeMatch(p.name) === normaliseProgrammeMatch(a.programme)),
    );
    return isBreedingProgramme(a.programme, prog?.supports_weight_timeline);
  });
  const farmOverdueWeight = breedingAnimals.filter(a => isBreedingWeightOverdue(a));
  const farmHealthDue = breedingAnimals.filter(a => isBreedingHealthCheckDue(a));
  const farmSlaughtered = breedingAnimals.filter(a =>
    ['slaughtered', 'processed', 'completed'].includes(a.status),
  );
  const reservedAnimals = animals.filter(a => a.status === 'reserved').length;
  const allocatedAnimals = animals.filter(a =>
    ['reserved', 'allocated', 'growing', 'inspection_pending', 'inspection_passed', 'qurban_ready', 'slaughtered', 'processed', 'completed'].includes(a.status)
  ).length;
  const totalDeliveries = deliveries.length;
  const totalCertificates = certificates.length;
  const openExceptions = exceptions.filter(e => e.status === 'open' || e.status === 'escalated').length;

  // Build revenue chart data from real payments (group by month)
  const revMap: Record<string, number> = {};
  payments.filter(p => p.status === 'verified' && p.submitted_at).forEach(p => {
    const month = new Date(p.submitted_at!).toLocaleString('default', { month: 'short' });
    revMap[month] = (revMap[month] || 0) + p.amount;
  });
  const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const revenueData = MONTHS.map(m => ({ month: m, revenue: revMap[m] || 0 }));

  // Order distribution pie
  const ORDER_DIST = [
    { name: 'Confirmed',   value: orders.filter(o => o.status === 'confirmed').length,   color: '#3b82f6' },
    { name: 'In Progress', value: orders.filter(o => ['animal_allocated','animal_growing','final_inspection'].includes(o.status)).length, color: '#a855f7' },
    { name: 'Completed',   value: orders.filter(o => o.status === 'completed').length,   color: '#22c55e' },
    { name: 'Pending',     value: orders.filter(o => ['draft','pending_payment','payment_submitted'].includes(o.status)).length, color: '#eab308' },
  ];

  // Recent orders (latest 5)
  const RECENT_ORDERS = orders.slice(0, 5).map(o => ({
    ref: o.order_ref,
    participant: o.participant,
    programme: o.programme,
    service: formatServiceType(o.service_type ?? 'qurban'),
    quantity: o.quantity,
    amount: `${o.currency} ${o.total_amount}`,
    status: o.status,
  }));

  // Active exceptions (latest 5)
  const EXCEPTIONS = exceptions.filter(e => e.status !== 'resolved').slice(0, 5).map(e => ({
    severity: e.severity, title: e.title, ref: e.related_entity_id, time: e.created_at,
  }));

  // Daily orders chart (last 7 days)
  const days = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const DAILY_ORDERS = days.map(day => ({
    day,
    orders: orders.filter(o => {
      const d = new Date(o.created_at);
      return days[d.getDay()] === day;
    }).length,
  }));

  // ── Export Report: real CSV download ───────────────────────
  const handleExport = useCallback(() => {
    const rows: (string | number)[][] = [
      ['Al Ihsan Group - Qurban & Aqiqah Season 2026 (1447H) Dashboard Report'],
      ['Generated', new Date().toLocaleString()],
      [],
      ['SUMMARY'],
      ['Metric', 'Value'],
      ['Total Orders', totalOrders],
      ['Revenue Collected (SGD)', totalRevenue],
      ['Animals Reserved / Allocated', allocatedAnimals],
      ['Deliveries', totalDeliveries],
      ['Certificates', totalCertificates],
      ['Open Exceptions', openExceptions],
      [],
      ['MONTHLY REVENUE'],
      ['Month', 'Revenue (SGD)'],
      ...revenueData.map(r => [r.month, r.revenue]),
      [],
      ['ORDER DISTRIBUTION'],
      ['Status', 'Count'],
      ...ORDER_DIST.map(o => [o.name, o.value]),
      [],
      ['ORDERS'],
      ['Order Ref', 'Participant', 'Contact', 'Email', 'Programme', 'Service Type', 'No. of Qurbans', 'Payment Method', 'Payment Status', 'Delivery Portion', 'Amount', 'Order Status', 'Created Date'],
      ...orders.map(o => {
        const pay = payments.find(p => p.order_ref === o.order_ref);
        const orderPortions = summarizeOrderPortions(
          animals.filter(a => a.order_ref === o.order_ref).map(a => a.delivery_portion),
          o.delivery_portion,
        );
        return [
          o.order_ref,
          o.participant,
          o.contact_number || '-',
          o.email || '-',
          o.programme,
          formatServiceType(o.service_type ?? 'qurban'),
          o.quantity,
          formatPaymentMethod(o.payment_method ?? 'paynow'),
          pay?.status ?? 'pending',
          orderPortions,
          `${o.currency} ${o.total_amount}`,
          o.status,
          o.created_at,
        ];
      }),
      [],
      ['ANIMAL STOCK'],
      ['Animal Code', 'Order Ref', 'Qurban Name Holder', 'Programme', 'Service Type', 'Delivery Portion', 'Animal Type', 'Location', 'Status'],
      ...animals.map(a => [
        a.animal_code || a.animal_ref,
        a.order_ref || '-',
        a.qurban_name_holder || '-',
        a.programme || '-',
        formatServiceType(a.service_type ?? 'qurban'),
        formatDeliveryPortion(a.delivery_portion),
        a.animal_type,
        a.location,
        a.status,
      ]),
      [],
      ['ACTIVE EXCEPTIONS'],
      ['Severity', 'Title', 'Reference', 'Time'],
      ...EXCEPTIONS.map(e => [e.severity, e.title, e.ref, e.time]),
    ];
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `AIGMS-Dashboard-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('success', 'Report exported!', 'Dashboard report downloaded as CSV file');
  }, [toast, totalOrders, totalRevenue, allocatedAnimals, totalDeliveries, totalCertificates, openExceptions, revenueData, ORDER_DIST, orders, payments, animals, EXCEPTIONS]);

  return (
    <div className="page-content animate-fadeInUp">
      {/* Header */}
      <div className="page-header page-header-row" style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-subtitle">Al Ihsan Group · Qurban &amp; Aqiqah Season 2026 (1447H)</p>
        </div>
        <div className="page-header-actions" style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          {/* Live indicator */}
          {liveMode && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem', color: 'var(--success)', fontWeight: 700 }}>
              <span className="animate-pulse" style={{
                width: 8, height: 8, borderRadius: '50%',
                background: 'var(--success)', display: 'inline-block',
              }} />
              LIVE
            </span>
          )}
          <button
            className={`btn btn-sm ${liveMode ? 'btn-primary' : 'btn-secondary'}`}
            style={liveMode ? { background: 'linear-gradient(135deg,#0f4c35,#22c55e)', boxShadow: '0 0 14px rgba(34,197,94,0.35)' } : {}}
            onClick={() => {
              const next = !liveMode;
              setLiveMode(next);
              toast(next ? 'success' : 'info',
                next ? '🟢 Live View On' : 'Live View Off',
                next ? 'Revenue chart is now updating in real-time' : 'Returned to static dashboard view'
              );
            }}
          >
            {liveMode ? <Radio size={14} /> : <Activity size={14} />}
            {liveMode ? 'Stop Live' : 'Live View'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={async () => {
              if (refreshFromCloud) {
                const ok = await refreshFromCloud();
                toast(ok ? 'success' : 'info', ok ? 'Cloud Synced' : 'Up to Date', ok ? 'Latest orders & stats loaded from cloud database' : 'All records are in sync');
              }
            }}
            disabled={isCloudSyncing}
            title={lastCloudSync ? `Last synced: ${lastCloudSync}` : 'Refresh data from Supabase'}
          >
            <RefreshCw size={14} style={{ animation: isCloudSyncing ? 'spin 1s linear infinite' : undefined }} />
            {isCloudSyncing ? 'Syncing...' : 'Sync Cloud'}
          </button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleExport}
          >
            <ArrowUpRight size={14} />
            Export Report
          </button>
        </div>
      </div>

      {/* Sub-Dashboard Switcher (Overview | Finance | Farm - Indonesia Breeding) */}
      <div
        style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}
        data-testid="dashboard-subview-tabs"
      >
        <button
          type="button"
          className={`btn btn-sm ${subView === 'overview' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('overview')}
          data-testid="dashboard-tab-overview"
        >
          Overview
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subView === 'finance' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('finance')}
          data-testid="dashboard-tab-finance"
          style={{ gap: '0.4rem' }}
        >
          <CreditCard size={14} />
          Finance Dashboard
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subView === 'farm' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setSubView('farm')}
          data-testid="dashboard-tab-farm"
          style={{ gap: '0.4rem' }}
        >
          <Sprout size={14} />
          Farm Dashboard (Indonesia Breeding)
        </button>
      </div>

      {subView === 'finance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginBottom: '1.5rem' }} data-testid="finance-subdashboard">
          <div className="stats-grid">
            <StatCard
              icon={CreditCard}
              iconBg="linear-gradient(135deg, #155f41, #22c55e)"
              label="Verified Revenue"
              value={`SGD ${totalRevenue.toLocaleString()}`}
              subtitle={`${verifiedPayments.length} verified payment${verifiedPayments.length === 1 ? '' : 's'}`}
            />
            <StatCard
              icon={Clock}
              iconBg="linear-gradient(135deg, #5f4115, #eab308)"
              label="Pending Payments"
              value={`${pendingPaymentOrders.length} orders`}
              subtitle={`SGD ${pendingRevenue.toLocaleString()} awaiting verification`}
            />
            <StatCard
              icon={CheckCircle2}
              iconBg="linear-gradient(135deg, #1e3a5f, #3b82f6)"
              label="Verified Payments"
              value={String(verifiedPayments.length)}
            />
            <StatCard
              icon={AlertTriangle}
              iconBg="linear-gradient(135deg, #4b1d1d, #f97316)"
              label="Instalment Pending"
              value={`${installmentPendingOrders.length} orders`}
              subtitle={overdueInstallmentOrders.length > 0 ? `${overdueInstallmentOrders.length} overdue instalment(s)` : 'All schedules up to date'}
            />
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
              <div>
                <div className="heading-md">Pending &amp; Instalment Payment Watchlist</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Orders awaiting payment verification or remaining instalments
                </div>
              </div>
              <Link to="/admin/payments" className="btn btn-primary btn-sm">
                Open Payments →
              </Link>
            </div>
            <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Order Ref</th>
                    <th>Participant</th>
                    <th>Programme</th>
                    <th>Method</th>
                    <th>Amount</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[...pendingPaymentOrders, ...installmentPendingOrders.filter(i => !pendingPaymentOrders.some(p => p.id === i.id))].length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        All orders are paid and verified.
                      </td>
                    </tr>
                  ) : (
                    [...pendingPaymentOrders, ...installmentPendingOrders.filter(i => !pendingPaymentOrders.some(p => p.id === i.id))].map(o => (
                      <tr key={o.id}>
                        <td style={{ fontFamily: 'monospace', color: 'var(--aig-green-300)', fontWeight: 600 }}>{o.order_ref}</td>
                        <td>{o.participant}</td>
                        <td style={{ color: 'var(--text-muted)' }}>{o.programme}</td>
                        <td>
                          {formatPaymentMethod(o.payment_method)}
                          {o.payment_method === 'installment' && o.installment_count
                            ? ` (${o.installments_paid ?? 0}/${o.installment_count})`
                            : ''}
                        </td>
                        <td style={{ fontWeight: 600 }}>{o.currency} {o.total_amount.toLocaleString()}</td>
                        <td><StatusBadge status={o.status} size="sm" /></td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subView === 'farm' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', marginBottom: '1.5rem' }} data-testid="farm-subdashboard">
          <div className="stats-grid">
            <StatCard
              icon={Sprout}
              iconBg="linear-gradient(135deg, #155f41, #22c55e)"
              label="Indonesia Breeding"
              value={String(breedingAnimals.length)}
              subtitle="Mapped strictly to Indonesia Breeding"
            />
            <StatCard
              icon={Scale}
              iconBg="linear-gradient(135deg, #5f4115, #f59e0b)"
              label="Overdue Weight"
              value={String(farmOverdueWeight.length)}
              subtitle="No weight or >30 days old"
            />
            <StatCard
              icon={HeartPulse}
              iconBg="linear-gradient(135deg, #5f2b15, #f97316)"
              label="Health Checkup Due"
              value={String(farmHealthDue.length)}
              subtitle="Pending checkup or vet attention"
            />
            <StatCard
              icon={CheckCircle2}
              iconBg="linear-gradient(135deg, #1a4a3a, #14b8a6)"
              label="Slaughtered / Done"
              value={String(farmSlaughtered.length)}
            />
          </div>

          <div className="card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1rem' }}>
              <div>
                <div className="heading-md">Indonesia Breeding Livestock Tracker</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                  Monitor overdue monthly weights, health checkups, RFID tags, and slaughter dates
                </div>
              </div>
              <Link to="/farm" className="btn btn-primary btn-sm" style={{ gap: '0.35rem' }}>
                <Sprout size={14} /> Open Farm Portal →
              </Link>
            </div>
            <div className="table-container" style={{ border: '1px solid var(--border-subtle)' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>Animal Code</th>
                    <th>Order Ref</th>
                    <th>Name Holder</th>
                    <th>Weight</th>
                    <th>Health</th>
                    <th>RFID / Tag</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {breedingAnimals.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-muted)' }}>
                        No Indonesia Breeding animals allocated yet.
                      </td>
                    </tr>
                  ) : (
                    breedingAnimals.map(a => (
                      <tr key={a.id}>
                        <td style={{ fontFamily: 'monospace', color: 'var(--aig-green-300)', fontWeight: 600 }}>{a.animal_code || a.animal_ref}</td>
                        <td style={{ fontFamily: 'monospace' }}>{a.order_ref || '-'}</td>
                        <td>{a.qurban_name_holder || '-'}</td>
                        <td>
                          {a.current_weight_kg > 0 ? `${a.current_weight_kg} kg` : 'Not recorded'}{' '}
                          {isBreedingWeightOverdue(a) && <span className="badge badge-yellow" style={{ fontSize: '0.65rem' }}>Overdue</span>}
                        </td>
                        <td>
                          {a.health_status ? a.health_status.replace(/_/g, ' ') : 'Pending'}{' '}
                          {isBreedingHealthCheckDue(a) && <span className="badge badge-orange" style={{ fontSize: '0.65rem' }}>Due</span>}
                        </td>
                        <td style={{ fontFamily: 'monospace' }}>{a.rfid_tag || a.tag_number || '-'}</td>
                        <td style={{ textTransform: 'capitalize' }}>{a.status.replace(/_/g, ' ')}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subView === 'overview' && (
      <>
      {/* KPI Stats */}
      <div className="stats-grid">
        <StatCard
          icon={ShoppingCart}
          iconBg="linear-gradient(135deg, #155f41, #1f8561)"
          label="Total Orders"
          value={String(totalOrders)}
        />
        <StatCard
          icon={CreditCard}
          iconBg="linear-gradient(135deg, #1e3a5f, #3b82f6)"
          label="Revenue Collected"
          value={`SGD ${totalRevenue.toLocaleString()}`}
        />
        <StatCard
          icon={Dog}
          iconBg="linear-gradient(135deg, #3b1f5f, #a855f7)"
          label="Animals Allocated"
          value={String(allocatedAnimals)}
          subtitle={reservedAnimals > 0 ? `${reservedAnimals} reserved from orders` : undefined}
        />
        <StatCard
          icon={Truck}
          iconBg="linear-gradient(135deg, #1a4a3a, #14b8a6)"
          label="Deliveries"
          value={String(totalDeliveries)}
        />
        <StatCard
          icon={Award}
          iconBg="linear-gradient(135deg, #3d2800, #d4a832)"
          label="Certificates"
          value={String(totalCertificates)}
        />
        <StatCard
          icon={AlertTriangle}
          iconBg="linear-gradient(135deg, #2d0d0d, #ef4444)"
          label="Open Exceptions"
          value={String(openExceptions)}
        />
      </div>

      {/* Charts Row 1 */}
      <div className="content-grid-21" style={{ marginBottom: '1.5rem' }}>
        {/* Revenue Area Chart */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
            <div>
              <div className="heading-md">Revenue Overview</div>
              <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Monthly collections (SGD)</div>
            </div>
            <span className="badge badge-green">↑ 8.4%</span>
          </div>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={revenueData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--aig-green-500)" stopOpacity={0.25} />
                  <stop offset="95%" stopColor="var(--aig-green-500)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
              <XAxis dataKey="month" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} tickFormatter={v => `${v/1000}k`} />
              <Tooltip
                content={<CustomTooltip />}
                contentStyle={{
                  background: '#0d1810',
                  border: '1px solid rgba(212, 168, 50, 0.35)',
                  borderRadius: 8,
                  color: '#ffffff',
                }}
                itemStyle={{ color: '#ffffff' }}
              />
              <Area type="monotone" dataKey="revenue" stroke="var(--aig-green-400)" strokeWidth={2} fill="url(#revGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Order Distribution Pie */}
        <div className="card">
          <div className="heading-md" style={{ marginBottom: '0.25rem' }}>Order Distribution</div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>By status</div>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie
                data={ORDER_DIST}
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={72}
                paddingAngle={3}
                dataKey="value"
              >
                {ORDER_DIST.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip
                content={<PieTooltip />}
                contentStyle={{
                  background: '#0d1810',
                  border: '1px solid rgba(212, 168, 50, 0.4)',
                  borderRadius: 8,
                  color: '#ffffff',
                  fontSize: '0.8125rem',
                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.65)',
                }}
                itemStyle={{ color: '#ffffff', fontWeight: 600 }}
                labelStyle={{ color: 'var(--gold-400)', fontWeight: 700 }}
              />
            </PieChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.75rem' }}>
            {ORDER_DIST.map(d => (
              <div key={d.name} style={{ display: 'flex', alignItems: 'center', gap: '0.375rem', fontSize: '0.75rem' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: d.color, display: 'inline-block' }} />
                <span style={{ color: 'var(--text-muted)' }}>{d.name}</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Row 2 + Exceptions */}
      <div className="content-grid-21" style={{ marginBottom: '1.5rem' }}>
        {/* Daily Orders Bar */}
        <div className="card">
          <div className="heading-md" style={{ marginBottom: '0.25rem' }}>Orders This Week</div>
          <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginBottom: '1.5rem' }}>Daily breakdown</div>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={DAILY_ORDERS} barSize={28} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis dataKey="day" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
              <Tooltip
                content={<CustomTooltip />}
                contentStyle={{
                  background: '#0d1810',
                  border: '1px solid rgba(212, 168, 50, 0.35)',
                  borderRadius: 8,
                  color: '#ffffff',
                }}
                itemStyle={{ color: '#ffffff' }}
              />
              <Bar dataKey="orders" fill="var(--aig-green-600)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Active Exceptions */}
        <div className="card">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <div className="heading-md">Active Exceptions</div>
            <span className={`badge ${openExceptions > 0 ? 'badge-red' : 'badge-gray'}`}>{openExceptions} open</span>
          </div>
          {EXCEPTIONS.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-muted)', fontSize: '0.875rem' }}>
              No active exceptions
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {EXCEPTIONS.map((ex, i) => (
                <div key={i} style={{
                  display: 'flex',
                  gap: '0.75rem',
                  padding: '0.75rem',
                  background: 'var(--surface-700)',
                  borderRadius: 8,
                  border: `1px solid ${SEVERITY_COLORS[ex.severity]}22`,
                }}>
                  <div style={{
                    width: 8, height: 8, borderRadius: '50%',
                    background: SEVERITY_COLORS[ex.severity],
                    flexShrink: 0, marginTop: 5,
                  }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.15rem' }}>
                      {ex.title}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                      {ex.ref} · {ex.time}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders Table */}
      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div>
            <div className="heading-md">Recent Orders</div>
            <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Latest 5 orders</div>
          </div>
          <Link to="/admin/orders" className="btn btn-ghost btn-sm">View All →</Link>
        </div>
        <div className="table-container">
          <table className="table">
            <thead>
              <tr>
                <th>Order Ref</th>
                <th>Participant</th>
                <th>Programme</th>
                <th>Service</th>
                <th>Qurbans</th>
                <th>Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {RECENT_ORDERS.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem', fontSize: '0.875rem' }}>
                    No orders yet
                  </td>
                </tr>
              ) : (
                RECENT_ORDERS.map((o, i) => (
                  <tr key={i}>
                    <td>
                      <span style={{ fontFamily: 'monospace', fontSize: '0.8125rem', color: 'var(--aig-green-300)' }}>
                        {o.ref}
                      </span>
                    </td>
                    <td>{o.participant}</td>
                    <td style={{ color: 'var(--text-muted)' }}>{o.programme}</td>
                    <td>
                      <span className={`badge ${o.service === 'Aqiqah' ? 'badge-blue' : 'badge-green'}`} style={{ fontSize: '0.6875rem' }}>
                        {o.service}
                      </span>
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>{o.quantity}</td>
                    <td style={{ fontWeight: 600 }}>{o.amount}</td>
                    <td><StatusBadge status={o.status} size="sm" /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
