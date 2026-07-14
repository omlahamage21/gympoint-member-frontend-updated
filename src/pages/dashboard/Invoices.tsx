import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Receipt, Search, Eye, Loader2, RefreshCw, Printer, FileText } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { razorpayService, platformInvoiceService, type PlatformInvoiceSettingsDoc } from '@/services/endpoints';
import { downloadSubscriptionInvoicePdf } from '@/lib/subscriptionInvoicePdf';
import { exportToCsv, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type InvoiceRow = {
  id: string;
  order_id: string;
  payment_id: string | null;
  amount: number;
  currency: string;
  status: string;
  plan_id: string | null;
  plan_name?: string | null;
  billing_mode?: string | null;
  duration_months?: number | null;
  duration_days?: number | null;
  failure_reason?: string | null;
  created_at: string;
  paid_at: string | null;
};

function statusBadgeVariant(status: string) {
  if (status === 'paid') return 'default';
  if (status === 'failed' || status === 'cancelled') return 'destructive';
  return 'secondary';
}

function formatInr(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export default function Invoices() {
  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [viewOpen, setViewOpen] = useState(false);
  const [selected, setSelected] = useState<InvoiceRow | null>(null);
  const [pdfLoading, setPdfLoading] = useState<string | null>(null);
  const [platformSettings, setPlatformSettings] = useState<PlatformInvoiceSettingsDoc | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [invRes, settingsRes] = await Promise.allSettled([
        razorpayService.payments(),
        platformInvoiceService.get(),
      ]);
      if (invRes.status === 'fulfilled') setInvoices(invRes.value.data ?? []);
      if (settingsRes.status === 'fulfilled') setPlatformSettings(settingsRes.value.data ?? null);
    } catch {
      toast.error('Failed to load invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return invoices;
    return invoices.filter((inv) =>
      `${inv.order_id} ${inv.payment_id ?? ''} ${inv.plan_name ?? ''} ${inv.status}`.toLowerCase().includes(q),
    );
  }, [invoices, search]);

  const openView = (inv: InvoiceRow) => {
    setSelected(inv);
    setViewOpen(true);
  };

  const handleDownloadPdf = async (inv: InvoiceRow) => {
    setPdfLoading(inv.id);
    try {
      await downloadSubscriptionInvoicePdf(
        {
          gymName: 'Your Gym',
          contactPerson: null,
          customerEmail: null,
          clientPhone: null,
          clientAddress: null,
          clientGstin: null,
          planName: inv.plan_name ?? null,
          billingMode: inv.billing_mode ?? null,
          durationMonths: inv.duration_months ?? null,
          durationDays: inv.duration_days ?? null,
          orderId: inv.order_id,
          paymentId: inv.payment_id,
          amountPaise: inv.amount,
          currency: inv.currency,
          status: inv.status,
          createdAt: inv.created_at,
          paidAt: inv.paid_at,
          failureReason: inv.failure_reason ?? null,
        },
        platformSettings,
      );
      toast.success('Invoice downloaded');
    } catch {
      toast.error('Failed to generate PDF');
    } finally {
      setPdfLoading(null);
    }
  };

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Order ID', key: 'order_id' },
        { header: 'Payment ID', key: 'payment_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Billing Mode', key: 'billing_mode' },
        {
          header: 'Amount (INR)',
          key: 'amount',
          format: (v) => formatInr(Number(v)),
        },
        { header: 'Status', key: 'status' },
        {
          header: 'Date',
          key: 'paid_at',
          format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
        },
      ],
      'GymPoint_Invoices',
    );
    toast.success('CSV exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Order ID', key: 'order_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Amount', key: 'amount', format: (v) => formatInr(Number(v)) },
        { header: 'Status', key: 'status' },
        { header: 'Date', key: 'paid_at', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      { title: 'Invoices', subtitle: 'Subscription payment invoices' },
    );
  };

  return (
    <DashboardLayout>
      <div className="mb-6 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-foreground">
        <p className="font-medium flex items-center gap-2">
          <Receipt className="w-4 h-4 text-primary shrink-0" />
          Subscription invoice settings
        </p>
        <p className="text-muted-foreground mt-1">
          To edit company name, GST, notes, and logo for invoices, open{' '}
          <Link
            to="/dashboard/settings#invoice-format"
            className="text-primary font-medium underline-offset-4 hover:underline"
          >
            Settings → Platform invoice format
          </Link>
          .
        </p>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Invoices</h2>
            <Badge variant="secondary">Subscription</Badge>
          </div>
          <p className="text-muted-foreground text-sm">Download and export subscription payment invoices.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button variant="outline" size="sm" onClick={handlePrint} disabled={loading || filtered.length === 0}>
            <Printer className="w-4 h-4 mr-2" /> Print
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={loading || filtered.length === 0}>
            <Download className="w-4 h-4 mr-2" /> Export CSV
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search order ID, plan, status..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading invoices…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[860px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                      <div className="flex flex-col items-center gap-2">
                        <FileText className="w-10 h-10 opacity-40" />
                        {invoices.length === 0
                          ? 'No subscription payments found. Complete a checkout to generate invoices.'
                          : 'No results match your search.'}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {inv.order_id.slice(-16)}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">
                        {inv.plan_name ?? '—'}
                        {inv.billing_mode && (
                          <span className="ml-1 text-xs text-muted-foreground capitalize">({inv.billing_mode})</span>
                        )}
                      </TableCell>
                      <TableCell className="font-semibold">{formatInr(inv.amount)}</TableCell>
                      <TableCell>
                        <Badge variant={statusBadgeVariant(inv.status)} className={inv.status === 'paid' ? 'gradient-primary border-0 text-primary-foreground' : ''}>
                          {inv.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {inv.paid_at
                          ? new Date(inv.paid_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })
                          : inv.created_at
                            ? new Date(inv.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })
                            : '—'}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="icon" onClick={() => openView(inv)} title="View details">
                            <Eye className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDownloadPdf(inv)}
                            disabled={pdfLoading === inv.id || inv.status !== 'paid'}
                            title={inv.status !== 'paid' ? 'Only paid invoices can be downloaded' : 'Download PDF invoice'}
                          >
                            {pdfLoading === inv.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Download className="w-4 h-4" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {/* Detail Dialog */}
      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Invoice details</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="space-y-3 text-sm">
              {[
                { label: 'Order ID', value: selected.order_id },
                { label: 'Payment ID', value: selected.payment_id ?? '—' },
                { label: 'Plan', value: selected.plan_name ?? '—' },
                { label: 'Billing mode', value: selected.billing_mode ?? '—' },
                { label: 'Amount', value: formatInr(selected.amount) },
                { label: 'Currency', value: selected.currency },
                { label: 'Status', value: selected.status },
                {
                  label: 'Paid at',
                  value: selected.paid_at
                    ? new Date(selected.paid_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
                    : '—',
                },
                {
                  label: 'Created',
                  value: new Date(selected.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
                },
              ].map(({ label, value }) => (
                <div key={label} className="flex justify-between gap-4">
                  <span className="text-muted-foreground shrink-0">{label}</span>
                  <span className="font-medium text-foreground text-right break-all">{value}</span>
                </div>
              ))}
              {selected.failure_reason && (
                <div className="flex justify-between gap-4">
                  <span className="text-muted-foreground shrink-0">Failure reason</span>
                  <span className="text-destructive text-right">{selected.failure_reason}</span>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setViewOpen(false)}>
              Close
            </Button>
            {selected?.status === 'paid' && (
              <Button
                className="gradient-primary border-0 text-primary-foreground"
                onClick={() => { setViewOpen(false); handleDownloadPdf(selected); }}
                disabled={pdfLoading === selected?.id}
              >
                {pdfLoading === selected?.id ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                Download PDF
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
