import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, TrendingUp, IndianRupee } from 'lucide-react';
import { razorpayService } from '@/services/endpoints';
import { exportToCsv, exportToPdf, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type MonthRow = {
  period: string;        // e.g. "Jan 2025"
  sortKey: string;       // e.g. "2025-01"
  gross: number;         // paise
  refunds: number;       // paise (future)
  net: number;           // paise
  top_plan: string;
  count: number;
};

function formatInr(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(paise / 100);
}

export default function RevenueReports() {
  const [rows, setRows] = useState<MonthRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await razorpayService.payments();
      const payments = (res.data ?? []).filter((p) => p.status === 'paid' && p.paid_at);

      // Aggregate by month
      const monthMap = new Map<string, { gross: number; plans: Map<string, number>; count: number }>();
      for (const p of payments) {
        const d = new Date(p.paid_at!);
        const sortKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const entry = monthMap.get(sortKey) ?? { gross: 0, plans: new Map(), count: 0 };
        entry.gross += p.amount;
        entry.count += 1;
        const planKey = p.plan_name ?? 'Unknown';
        entry.plans.set(planKey, (entry.plans.get(planKey) ?? 0) + 1);
        monthMap.set(sortKey, entry);
      }

      const monthRows: MonthRow[] = Array.from(monthMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([sortKey, data]) => {
          const [year, month] = sortKey.split('-');
          const period = new Date(Number(year), Number(month) - 1).toLocaleDateString('en-IN', {
            month: 'short',
            year: 'numeric',
          });
          // Top plan by count
          let topPlan = '—';
          let topCount = 0;
          data.plans.forEach((count, name) => {
            if (count > topCount) { topCount = count; topPlan = name; }
          });
          return {
            period,
            sortKey,
            gross: data.gross,
            refunds: 0,
            net: data.gross,
            top_plan: topPlan,
            count: data.count,
          };
        });

      setRows(monthRows);
    } catch {
      toast.error('Failed to load revenue data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.period} ${r.top_plan}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const totalGross = useMemo(() => filtered.reduce((s, r) => s + r.gross, 0), [filtered]);
  const totalNet = useMemo(() => filtered.reduce((s, r) => s + r.net, 0), [filtered]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Gross Revenue', key: 'gross', format: (v) => formatInr(Number(v)) },
        { header: 'Refunds', key: 'refunds', format: (v) => formatInr(Number(v)) },
        { header: 'Net Revenue', key: 'net', format: (v) => formatInr(Number(v)) },
        { header: 'Top Plan', key: 'top_plan' },
        { header: 'Transactions', key: 'count' },
      ],
      'GymPoint_Revenue_Report',
    );
    toast.success('CSV exported');
  };

  const handleExportPdf = () => {
    if (!filtered.length) return;
    exportToPdf(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Gross Revenue', key: 'gross', format: (v) => formatInr(Number(v)) },
        { header: 'Refunds', key: 'refunds', format: (v) => formatInr(Number(v)) },
        { header: 'Net Revenue', key: 'net', format: (v) => formatInr(Number(v)) },
        { header: 'Top Plan', key: 'top_plan' },
        { header: 'Transactions', key: 'count' },
      ],
      {
        title: 'Revenue Report',
        subtitle: 'Monthly subscription revenue breakdown',
        generatedAt: new Date(),
        footer: 'GymPoint Revenue Report — Confidential',
      },
      'GymPoint_Revenue_Report',
    );
    toast.success('PDF exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Period', key: 'period' },
        { header: 'Gross Revenue', key: 'gross', format: (v) => formatInr(Number(v)) },
        { header: 'Net Revenue', key: 'net', format: (v) => formatInr(Number(v)) },
        { header: 'Top Plan', key: 'top_plan' },
        { header: 'Transactions', key: 'count' },
      ],
      { title: 'Revenue Report', subtitle: 'Monthly subscription revenue' },
    );
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Revenue Reports</h2>
            <Badge variant="secondary">Finance</Badge>
          </div>
          <p className="text-muted-foreground text-sm">Monthly revenue breakdown from subscription payments.</p>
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
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <IndianRupee className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total Gross Revenue</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">{formatInr(rows.reduce((s, r) => s + r.gross, 0))}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total Net Revenue</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">{formatInr(rows.reduce((s, r) => s + r.net, 0))}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total Transactions</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">
              {rows.reduce((s, r) => s + r.count, 0)}
            </p>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by period or plan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading revenue data…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[760px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead>Gross Revenue</TableHead>
                  <TableHead>Refunds</TableHead>
                  <TableHead>Net Revenue</TableHead>
                  <TableHead>Top Plan</TableHead>
                  <TableHead>Transactions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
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
                        <TableCell className="font-semibold text-primary">{formatInr(r.gross)}</TableCell>
                        <TableCell className="text-muted-foreground">{formatInr(r.refunds)}</TableCell>
                        <TableCell className="font-semibold">{formatInr(r.net)}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">{r.top_plan}</Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground">{r.count}</TableCell>
                      </TableRow>
                    ))}
                    {/* Totals row */}
                    <TableRow className="bg-muted/30 font-bold border-t-2 border-border">
                      <TableCell className="font-bold text-foreground">Total ({filtered.length} months)</TableCell>
                      <TableCell className="font-bold text-primary">{formatInr(totalGross)}</TableCell>
                      <TableCell className="font-bold">₹0</TableCell>
                      <TableCell className="font-bold">{formatInr(totalNet)}</TableCell>
                      <TableCell>—</TableCell>
                      <TableCell className="font-bold">{filtered.reduce((s, r) => s + r.count, 0)}</TableCell>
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
