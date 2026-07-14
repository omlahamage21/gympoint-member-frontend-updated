/**
 * exportUtils.ts
 * Production-ready export utilities for GymPoint dashboard.
 * Provides CSV, PDF, and print functionality for all dashboard pages.
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ExportColumn<T = Record<string, unknown>> = {
  header: string;
  key: keyof T | string;
  /** Optional formatter — returns string for CSV/PDF */
  format?: (value: unknown, row: T) => string;
  /** Width hint for PDF (relative, default 1) */
  width?: number;
};

export type PdfReportOptions = {
  title: string;
  subtitle?: string;
  generatedAt?: Date;
  footer?: string;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function getCellValue<T extends Record<string, unknown>>(
  row: T,
  col: ExportColumn<T>,
): string {
  const raw = (row as Record<string, unknown>)[col.key as string];
  if (col.format) return col.format(raw, row);
  if (raw === null || raw === undefined) return '—';
  if (typeof raw === 'boolean') return raw ? 'Yes' : 'No';
  if (raw instanceof Date) return raw.toLocaleDateString('en-IN');
  return String(raw);
}

function formatDate(d?: Date | null): string {
  const dt = d ?? new Date();
  try {
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return dt.toISOString().slice(0, 10);
  }
}

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9_\- ]/g, '').replace(/\s+/g, '_').slice(0, 80);
}

// ── CSV Export ────────────────────────────────────────────────────────────────

/**
 * Export data as a CSV file and trigger browser download.
 *
 * @example
 * exportToCsv(members, [
 *   { header: 'Name', key: 'name' },
 *   { header: 'Email', key: 'email' },
 * ], 'members');
 */
export function exportToCsv<T extends Record<string, unknown>>(
  data: T[],
  columns: ExportColumn<T>[],
  filename: string,
): void {
  if (!data.length) return;

  const header = columns.map((c) => `"${c.header.replace(/"/g, '""')}"`).join(',');
  const rows = data.map((row) =>
    columns
      .map((col) => {
        const val = getCellValue(row, col);
        return `"${val.replace(/"/g, '""')}"`;
      })
      .join(','),
  );

  const csv = [header, ...rows].join('\r\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFilename(filename)}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── PDF Export ────────────────────────────────────────────────────────────────

/**
 * GymPoint brand colors
 */
const BRAND = {
  primary: [22, 163, 74] as [number, number, number],      // #16A34A
  primaryDark: [20, 83, 45] as [number, number, number],   // #14532D
  headerBg: [15, 23, 42] as [number, number, number],      // #0F172A
  text: [15, 23, 42] as [number, number, number],          // #0F172A
  textSecond: [71, 85, 105] as [number, number, number],   // #475569
  textMuted: [148, 163, 184] as [number, number, number],  // #94A3B8
  white: [255, 255, 255] as [number, number, number],
  border: [226, 232, 240] as [number, number, number],     // #E2E8F0
  greenBg: [240, 253, 244] as [number, number, number],    // #F0FDF4
  greenBorder: [187, 247, 208] as [number, number, number], // #BBF7D0
};

/**
 * Draw the GymPoint header band on a PDF page.
 */
function drawPdfHeader(
  doc: jsPDF,
  title: string,
  subtitle?: string,
  generatedAt?: Date,
): void {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;

  // Dark header band
  doc.setFillColor(...BRAND.headerBg);
  doc.rect(0, 0, pageW, 72, 'F');

  // Green accent bar
  doc.setFillColor(...BRAND.primary);
  doc.rect(0, 0, 6, 72, 'F');

  // GymPoint logo text
  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('GymPoint', margin, 28);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.textMuted);
  doc.text('Manage • Train • Grow', margin, 40);

  // Title on right
  doc.setTextColor(...BRAND.white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(title, pageW - margin, 28, { align: 'right' });

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(...BRAND.textMuted);
    doc.text(subtitle, pageW - margin, 42, { align: 'right' });
  }

  const dateStr = `Generated: ${formatDate(generatedAt)}`;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.textMuted);
  doc.text(dateStr, pageW - margin, 55, { align: 'right' });
}

/**
 * Draw page footer on each page.
 */
function drawPdfFooter(doc: jsPDF, pageNumber: number, totalPages: number, footerText?: string): void {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;

  doc.setFillColor(...BRAND.border);
  doc.rect(margin, pageH - 28, pageW - 2 * margin, 0.5, 'F');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND.textMuted);

  const left = footerText || '© ' + new Date().getFullYear() + ' GymPoint. Confidential.';
  doc.text(left, margin, pageH - 14);
  doc.text(`Page ${pageNumber} of ${totalPages}`, pageW - margin, pageH - 14, { align: 'right' });
}

/**
 * Export data as a branded PDF report and trigger browser download.
 *
 * @example
 * exportToPdf(members, [
 *   { header: 'Name', key: 'name' },
 *   { header: 'Email', key: 'email' },
 *   { header: 'Status', key: 'status' },
 * ], { title: 'Members Report', subtitle: 'All active members' }, 'members_report');
 */
export function exportToPdf<T extends Record<string, unknown>>(
  data: T[],
  columns: ExportColumn<T>[],
  options: PdfReportOptions,
  filename: string,
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'portrait' });
  const docExt = doc as jsPDF & { lastAutoTable?: { finalY: number }; internal: { getNumberOfPages(): number } };
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 40;

  drawPdfHeader(doc, options.title, options.subtitle, options.generatedAt);

  let y = 88;

  // Summary row
  doc.setFillColor(...BRAND.greenBg);
  doc.roundedRect(margin, y, pageW - 2 * margin, 28, 4, 4, 'F');
  doc.setFillColor(...BRAND.greenBorder);
  doc.roundedRect(margin, y, pageW - 2 * margin, 28, 4, 4, 'S');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...BRAND.primaryDark);
  doc.text(`Total records: ${data.length}`, margin + 12, y + 18);
  y += 44;

  // Table
  const heads = [columns.map((c) => c.header)];
  const body = data.map((row) => columns.map((col) => getCellValue(row, col)));

  autoTable(doc, {
    startY: y,
    head: heads,
    body: body,
    styles: {
      fontSize: 8.5,
      cellPadding: 6,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: BRAND.primary,
      textColor: BRAND.white,
      fontStyle: 'bold',
      fontSize: 9,
    },
    alternateRowStyles: {
      fillColor: [249, 250, 251],
    },
    margin: { left: margin, right: margin },
    tableLineColor: BRAND.border,
    tableLineWidth: 0.5,
    didDrawPage: (hookData) => {
      // Redraw header on subsequent pages
      if (hookData.pageNumber > 1) {
        drawPdfHeader(doc, options.title, options.subtitle, options.generatedAt);
      }
    },
  });

  // Add footer to all pages
  const totalPages = docExt.internal.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawPdfFooter(doc, i, totalPages, options.footer);
  }

  doc.save(`${sanitizeFilename(filename)}_${new Date().toISOString().slice(0, 10)}.pdf`);
}

// ── Print ─────────────────────────────────────────────────────────────────────

/**
 * Open print dialog with a print-friendly HTML table layout.
 * Does not reload the page — opens in a new window.
 */
export function printTable<T extends Record<string, unknown>>(
  data: T[],
  columns: ExportColumn<T>[],
  options: {
    title: string;
    subtitle?: string;
  },
): void {
  const rows = data
    .map(
      (row) =>
        `<tr>${columns.map((col) => `<td>${getCellValue(row, col)}</td>`).join('')}</tr>`,
    )
    .join('');

  const headers = columns.map((c) => `<th>${c.header}</th>`).join('');
  const now = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"/>
  <meta name="viewport" content="width=device-width,initial-scale=1"/>
  <title>${options.title} — GymPoint</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Inter', Arial, sans-serif; color: #0F172A; background: #fff; padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; padding-bottom: 16px; border-bottom: 2px solid #16A34A; }
    .brand { font-size: 22px; font-weight: 800; color: #14532D; letter-spacing: -0.03em; }
    .brand-sub { font-size: 11px; color: #94A3B8; margin-top: 2px; }
    .report-title { font-size: 18px; font-weight: 700; color: #0F172A; text-align: right; }
    .report-sub { font-size: 12px; color: #475569; text-align: right; margin-top: 4px; }
    .meta { font-size: 11px; color: #94A3B8; text-align: right; margin-top: 4px; }
    .summary { background: #F0FDF4; border: 1px solid #BBF7D0; border-radius: 8px; padding: 10px 16px; margin-bottom: 20px; font-size: 12px; color: #14532D; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    thead tr { background: #16A34A; color: #fff; }
    thead th { padding: 10px 12px; text-align: left; font-weight: 600; font-size: 11px; letter-spacing: 0.03em; }
    tbody tr:nth-child(even) { background: #F9FAFB; }
    tbody td { padding: 9px 12px; border-bottom: 1px solid #E2E8F0; color: #334155; }
    .footer { margin-top: 24px; padding-top: 16px; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-between; font-size: 11px; color: #94A3B8; }
    @media print {
      body { padding: 16px; }
      .header { page-break-after: avoid; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      thead { display: table-header-group; }
    }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">GymPoint</div>
      <div class="brand-sub">Manage • Train • Grow</div>
    </div>
    <div>
      <div class="report-title">${options.title}</div>
      ${options.subtitle ? `<div class="report-sub">${options.subtitle}</div>` : ''}
      <div class="meta">Generated: ${now}</div>
    </div>
  </div>

  <div class="summary">Total records: ${data.length}</div>

  <table>
    <thead><tr>${headers}</tr></thead>
    <tbody>${rows}</tbody>
  </table>

  <div class="footer">
    <span>© ${new Date().getFullYear()} GymPoint. Confidential.</span>
    <span>Powered by Rudransh Infotech Private Limited</span>
  </div>

  <script>window.onload = () => { window.print(); };<\/script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) return;
  win.document.write(html);
  win.document.close();
}

// ── Convenience wrappers ──────────────────────────────────────────────────────

/**
 * Export members list to CSV.
 */
export function exportMembersCsv(members: Array<Record<string, unknown>>): void {
  exportToCsv(
    members,
    [
      { header: 'Name', key: 'name' },
      { header: 'Email', key: 'email' },
      { header: 'Phone', key: 'phone' },
      { header: 'Status', key: 'status' },
      {
        header: 'Joined',
        key: 'created_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
      {
        header: 'Access Expires',
        key: 'access_expires_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : 'No expiry'),
      },
    ],
    'GymPoint_Members',
  );
}

/**
 * Export members list to PDF.
 */
export function exportMembersPdf(members: Array<Record<string, unknown>>): void {
  exportToPdf(
    members,
    [
      { header: 'Name', key: 'name' },
      { header: 'Email', key: 'email' },
      { header: 'Phone', key: 'phone' },
      { header: 'Status', key: 'status' },
      {
        header: 'Joined',
        key: 'created_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
    ],
    {
      title: 'Members Report',
      subtitle: 'All gym members',
      generatedAt: new Date(),
    },
    'GymPoint_Members_Report',
  );
}

/**
 * Export trainers list to CSV.
 */
export function exportTrainersCsv(trainers: Array<Record<string, unknown>>): void {
  exportToCsv(
    trainers,
    [
      { header: 'Name', key: 'name' },
      { header: 'Email', key: 'email' },
      { header: 'Phone', key: 'phone' },
      { header: 'Status', key: 'is_active', format: (v) => (v ? 'Active' : 'Inactive') },
      {
        header: 'Joined',
        key: 'created_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
    ],
    'GymPoint_Trainers',
  );
}

/**
 * Export payments list to CSV.
 */
export function exportPaymentsCsv(payments: Array<Record<string, unknown>>): void {
  exportToCsv(
    payments,
    [
      { header: 'Order ID', key: 'order_id' },
      { header: 'Payment ID', key: 'payment_id' },
      {
        header: 'Amount (INR)',
        key: 'amount',
        format: (v) => {
          const n = Number(v);
          if (!isFinite(n)) return '—';
          return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n / 100);
        },
      },
      { header: 'Plan', key: 'plan_name' },
      { header: 'Status', key: 'status' },
      {
        header: 'Date',
        key: 'paid_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
    ],
    'GymPoint_Payments',
  );
}

/**
 * Export payments list to PDF.
 */
export function exportPaymentsPdf(payments: Array<Record<string, unknown>>): void {
  exportToPdf(
    payments,
    [
      { header: 'Order ID', key: 'order_id' },
      { header: 'Payment ID', key: 'payment_id' },
      {
        header: 'Amount (INR)',
        key: 'amount',
        format: (v) => {
          const n = Number(v);
          if (!isFinite(n)) return '—';
          return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(n / 100);
        },
      },
      { header: 'Plan', key: 'plan_name' },
      { header: 'Status', key: 'status' },
      {
        header: 'Date',
        key: 'paid_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
    ],
    {
      title: 'Payments Report',
      subtitle: 'Subscription payment history',
      generatedAt: new Date(),
    },
    'GymPoint_Payments_Report',
  );
}

/**
 * Export audit log to CSV.
 */
export function exportAuditCsv(events: Array<Record<string, unknown>>): void {
  exportToCsv(
    events,
    [
      { header: 'Action', key: 'action' },
      { header: 'Actor', key: 'actor_email' },
      { header: 'Role', key: 'actor_role' },
      { header: 'Entity', key: 'entity_type' },
      { header: 'Summary', key: 'summary' },
      { header: 'IP', key: 'ip' },
      {
        header: 'Date',
        key: 'created_at',
        format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
      },
    ],
    'GymPoint_AuditLog',
  );
}
