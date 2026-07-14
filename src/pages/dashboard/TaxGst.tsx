import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, Receipt, IndianRupee } from 'lucide-react';
import { razorpayService, platformInvoiceService } from '@/services/endpoints';
import { exportToCsv, exportToPdf, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type TaxRow = {
  period: string;
  sortKey: string;
  taxable_paise: number;
  gst_paise: number;
  total_paise: number;
  transactions: number;
  gst_rate: number;
};

function formatInr(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export default function TaxGst() {
  const [rows, setRows] = useState<TaxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [gstEnabled, setGstEnabled] = useState(false);
  const [gstRate, setGstRate] = useState(18);

  const load = async () => {
    setLoading(true);
    try {
      const [paymentsRes, settingsRes] = await Promise.allSettled([
        razorpayService.payments(),
        platformInvoiceService.get(),
      ]);

      let gst_enabled = false;
      let gst_rate_pct = 18;
      if (settingsRes.status === 'fulfilled') {
        const s = settingsRes.value.data;
        gst_enabled = Boolean(s?.gst_enabled);
        gst_rate_pct = Number(s?.gst_rate_percent) || 18;
        setGstEnabled(gst_enabled);
        setGstRate(gst_rate_pct);
      }

      if (paymentsRes.status !== 'fulfilled') return;
      const payments = (paymentsRes.value.data ?? []).filter((p) => p.status === 'paid' && p.paid_at);

      const gstRateDecimal = gst_rate_pct / 100;
      const monthMap = new Map<string, { total_paise: number; count: number }>();

      for (const p of payments) {
        const d = new Date(p.paid_at!);
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const entry = monthMap.get(sortKey) ?? { total_paise: 0, count: 0 };
        entry.total_paise += p.amount;
        entry.count += 1;
        monthMap.set(sortKey, entry);
      }

      const taxRows: TaxRow[] = Array.from(monthMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([sortKey, data]) => {
          const [year, month] = sortKey.split('-');
          const period = new Date(Number(year), Number(month) - 1).toLocaleDateString('en-IN', {
            month: 'short',
            year: 'numeric',
          });

          let taxable_paise = data.total_paise;
          let gst_paise = 0;

          if (gst_enabled && gstRateDecimal > 0) {
            taxable_paise = Math.round(data.total_paise / (1 + gstRateDecimal));
            gst_paise = Math.max(0, data.total_paise - taxable_paise);
          }

          return {
            period,
            sortKey,
            taxable_paise,
            gst_paise,
            total_paise: data.total_paise,
            transactions: data.count,
            gst_rate: gst_rate_pct,
          };
        });

      setRows(taxRows);
    } catch {
      toast.error('Failed to load tax data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.period.toLowerCase().includes(q));
  }, [rows, search]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Taxable Amount', key: 'taxable_paise', format: (v) => formatInr(Number(v)) },
        { header: `GST (${gstRate}%)`, key: 'gst_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Total (incl. GST)', key: 'total_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Transactions', key: 'transactions' },
      ],
      'GymPoint_Tax_GST',
    );
    toast.success('CSV exported');
  };

  const handleExportPdf = () => {
    if (!filtered.length) return;
    exportToPdf(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Taxable Amount', key: 'taxable_paise', format: (v) => formatInr(Number(v)) },
        { header: `GST (${gstRate}%)`, key: 'gst_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Total (incl. GST)', key: 'total_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Transactions', key: 'transactions' },
      ],
      {
        title: 'Tax & GST Report',
        subtitle: `GST Rate: ${gstRate}% ${gstEnabled ? '(enabled)' : '(disabled in settings)'}`,
        generatedAt: new Date(),
        footer: 'GymPoint Tax & GST Report — Confidential',
      },
      'GymPoint_Tax_GST_Report',
    );
    toast.success('PDF exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Taxable', key: 'taxable_paise', format: (v) => formatInr(Number(v)) },
        { header: `GST ${gstRate}%`, key: 'gst_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Total', key: 'total_paise', format: (v) => formatInr(Number(v)) },
        { header: 'Transactions', key: 'transactions' },
      ],
      { title: 'Tax & GST Report' },
    );
  };

  const totals = useMemo(() => ({
    taxable: filtered.reduce((s, r) => s + r.taxable_paise, 0),
    gst: filtered.reduce((s, r) => s + r.gst_paise, 0),
    total: filtered.reduce((s, r) => s + r.total_paise, 0),
    count: filtered.reduce((s, r) => s + r.transactions, 0),
  }), [filtered]);

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Tax &amp; GST</h2>
            <Badge variant="secondary">Finance</Badge>
            {gstEnabled ? (
              <Badge className="gradient-primary border-0 text-primary-foreground">
                GST {gstRate}% enabled
              </Badge>
            ) : (
              <Badge variant="outline">GST disabled</Badge>
            )}
          </div>
          <p className="text-muted-foreground text-sm">
            Monthly tax summaries from subscription payments.
            {!gstEnabled && ' Enable GST in Settings → Invoice Format.'}
          </p>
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
            <Download className="w-4 h-4 mr-2" /> CSV
          </Button>
          <Button
            size="sm"
            className="gradient-primary border-0 text-primary-foreground"
            onClick={handleExportPdf}
            disabled={loading || filtered.length === 0}
          >
            <Download className="w-4 h-4 mr-2" /> Export PDF
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      {!loading && rows.length > 0 && (
        <div className="grid sm:grid-cols-3 gap-4 mb-6">
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <IndianRupee className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total Taxable</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">
              {formatInr(rows.reduce((s, r) => s + r.taxable_paise, 0))}
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <Receipt className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total GST ({gstRate}%)</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">
              {formatInr(rows.reduce((s, r) => s + r.gst_paise, 0))}
            </p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <IndianRupee className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total (incl. GST)</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">
              {formatInr(rows.reduce((s, r) => s + r.total_paise, 0))}
            </p>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search period..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading tax data…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[700px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Taxable Amount</TableHead>
                  <TableHead>GST ({gstRate}%)</TableHead>
                  <TableHead>Total (incl. GST)</TableHead>
                  <TableHead>Transactions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-12">
                      {rows.length === 0
                        ? 'No paid subscription payments found yet.'
                        : 'No results match your search.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  <>
                    {filtered.map((r) => (
                      <TableRow key={r.sortKey}>
                        <TableCell className="font-medium text-foreground">{r.period}</TableCell>
                        <TableCell>{formatInr(r.taxable_paise)}</TableCell>
                        <TableCell className="text-primary font-medium">
                          {formatInr(r.gst_paise)}
                        </TableCell>
                        <TableCell className="font-semibold">{formatInr(r.total_paise)}</TableCell>
                        <TableCell className="text-muted-foreground">{r.transactions}</TableCell>
                      </TableRow>
                    ))}
                    <TableRow className="bg-muted/30 font-bold border-t-2 border-border">
                      <TableCell className="font-bold text-foreground">Total</TableCell>
                      <TableCell className="font-bold">{formatInr(totals.taxable)}</TableCell>
                      <TableCell className="font-bold text-primary">{formatInr(totals.gst)}</TableCell>
                      <TableCell className="font-bold">{formatInr(totals.total)}</TableCell>
                      <TableCell className="font-bold">{totals.count}</TableCell>
                    </TableRow>
                  </>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
