import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AuthProvider } from '@/contexts/AuthContext';
import { ToastProvider } from '@/contexts/ToastContext';
import { LoginPage } from '@/pages/auth/LoginPage';
import {
  escapeHtml,
  sanitizePortalUrl,
  generateOrderInvoiceEmailHtml,
  generateCertificateReadyEmailHtml,
} from '@/services/notificationService';
import { CertificateDesign, type Certificate } from '@/components/ui/CertificateDesign';

const ROOT_DIR = path.resolve(__dirname, '../..');

function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules') continue;
      walkFiles(full, acc);
    } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

describe('AIGMS Security Penetration & Hardening Suite', () => {
  it('escapes HTML and blocks XSS payloads in email templates and URLs', () => {
    const xssPayload = '<script>alert("xss")</script><img src=x onerror=alert(1)>';
    expect(escapeHtml(xssPayload)).not.toContain('<script>');
    expect(escapeHtml(xssPayload)).not.toContain('<img');
    expect(escapeHtml(xssPayload)).toContain('&lt;script&gt;');

    expect(sanitizePortalUrl('javascript:alert(1)')).toBe('https://www.aigsuite.com/portal');
    expect(sanitizePortalUrl('data:text/html,<script>alert(1)</script>')).toBe('https://www.aigsuite.com/portal');
    expect(sanitizePortalUrl('https://www.aigsuite.com/portal?order=ORD-10001')).toBe(
      'https://www.aigsuite.com/portal?order=ORD-10001',
    );

    const invoiceHtml = generateOrderInvoiceEmailHtml({
      participantName: xssPayload,
      orderRef: 'ORD-99999',
      programme: '<b>Injected</b>',
      quantity: 1,
      totalFormatted: 'SGD 345.00',
      paymentMethodLabel: 'PayNow',
      serviceTypeLabel: 'Qurban',
      portalUrl: 'javascript:alert(1)',
    });
    expect(invoiceHtml).not.toContain('<script>');
    expect(invoiceHtml).not.toContain('<img');
    expect(invoiceHtml).not.toContain('javascript:alert');
    expect(invoiceHtml).toContain('&lt;script&gt;');
    expect(invoiceHtml).toContain('&lt;img');

    const certHtml = generateCertificateReadyEmailHtml({
      participantName: xssPayload,
      orderRef: 'ORD-99999',
      certificateRef: 'CERT-2026-99999',
      programme: '<svg onload=alert(1)>',
      portalCertUrl: 'javascript:void(0)',
    });
    expect(certHtml).not.toContain('<script>');
    expect(certHtml).not.toContain('<svg onload');
    expect(certHtml).not.toContain('javascript:void');
  });

  it('never exposes admin passwords or auto-login bypasses in LoginPage markup', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/login']}>
        <AuthProvider>
          <ToastProvider>
            <LoginPage />
          </ToastProvider>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(html).not.toContain('Official Master Password');
    expect(html).not.toContain('Auto-Fill &amp; Sign In as Admin');
    expect(html).not.toContain('Admin@AIG2026!');
  });

  it('enforces strict HTTP security headers including Content-Security-Policy in vercel.json', () => {
    const vercelConfig = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'vercel.json'), 'utf8'));
    const headers: Array<{ key: string; value: string }> = vercelConfig.headers?.[0]?.headers ?? [];
    const headerMap = Object.fromEntries(headers.map(h => [h.key, h.value]));

    expect(headerMap['X-Content-Type-Options']).toBe('nosniff');
    expect(headerMap['X-Frame-Options']).toBe('SAMEORIGIN');
    expect(headerMap['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
    expect(headerMap['Permissions-Policy']).toContain('camera=()');
    expect(headerMap['Content-Security-Policy']).toBeDefined();
    expect(headerMap['Content-Security-Policy']).toContain("object-src 'none'");
    expect(headerMap['Content-Security-Policy']).toContain("frame-ancestors 'self'");
    expect(headerMap['Content-Security-Policy']).toContain("base-uri 'self'");
  });

  it('contains zero plaintext API secrets, admin passwords, or unsafe DOM sinks in src/', () => {
    const files = walkFiles(path.join(ROOT_DIR, 'src'));
    const forbiddenPatterns: Array<[string, RegExp]> = [
      ['Resend API key', /\bre_[A-Za-z0-9_]{12,}\b/],
      ['Meta WhatsApp token', /\bEAA[A-Za-z0-9]{20,}\b/],
      ['Plaintext master admin password', /Admin@AIG2026!/],
      ['dangerouslySetInnerHTML', /dangerouslySetInnerHTML/],
      ['eval() call', /\beval\s*\(/],
      ['innerHTML assignment', /\.innerHTML\s*=/],
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      for (const [label, regex] of forbiddenPatterns) {
        expect(regex.test(content), `${label} found in ${path.relative(ROOT_DIR, file)}`).toBe(false);
      }
    }
  });

  it('renders 1:1 authentic client certificate artwork backgrounds for Option 1 (Indonesia) and Option 2 (Standard)', () => {
    const baseCert: Certificate = {
      id: 'sec-cert-1',
      certificate_ref: 'CERT-2026-3050',
      order_ref: 'ORD-10005',
      participant_name: 'Kathija Nachiar',
      qurban_name_holder: 'Kathija Nachiar',
      programme_name: 'Indonesia - Breeding Programme',
      country: 'Indonesia',
      animal_ref: 'ANM-10005-01',
      animal_type: 'sheep',
      animal_label: 'Sheep',
      qurban_date: '2026-06-06',
      status: 'generated',
      generated_at: '2026-06-06T00:00:00Z',
      sent_at: null,
      verification_code: 'AIGCERT-TEST-3050',
      year: '2026',
      template_type: 'breeding_programme',
      service_type: 'qurban',
      animal_photo_url: '/cert-breeding-photo.png',
    };

    const opt1Html = renderToStaticMarkup(<CertificateDesign cert={baseCert} />);
    expect(opt1Html).toContain('/cert-bg-breeding.png');
    expect(opt1Html).toContain('/cert-breeding-photo.png');
    expect(opt1Html).toContain('/logo-aig-gold.png');
    expect(opt1Html).toContain('/signature-ust-khidr.png');

    const opt2Html = renderToStaticMarkup(
      <CertificateDesign cert={{ ...baseCert, template_type: 'standard', country: 'Australia' }} />,
    );
    expect(opt2Html).toContain('/cert-bg-standard.png');
    expect(opt2Html).toContain('/gold-rosette-seal.png');
    expect(opt2Html).toContain('certificate-standard-bottom-border');
  });
});
