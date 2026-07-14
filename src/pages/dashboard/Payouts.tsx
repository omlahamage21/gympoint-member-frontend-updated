import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, ArrowUpRight, IndianRupee } from 'lucide-react';
import { razorpayService, gymService } from '@/services/endpoints';
import { exportToCsv, exportToPdf, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type PayoutRow = {
  id: string;
  gym_name: string;
  order_id: string;
  payment_id: string | null;
  amount: number;
  plan_name: string | null;
  status: string;
  paid_at: string | null;
  created_at: string;
};

function formatInr(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export default function Payouts() {
  const [rows, setRows] = useState<PayoutRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [paymentsRes, gymRes] = await Promise.allSettled([
        razorpayService.payments(),
        gymService.me(),
      ]);

      let gymName = 'Your Gym';
      if (gymRes.status === 'fulfilled' && gymRes.value.data?.name) {
        gymName = gymRes.value.data.name;
      }

      if (paymentsRes.status === 'fulfilled') {
        // Payouts = paid subscription payments destined for the gym
        const paidPayments = (paymentsRes.value.data ?? []).filter((p) => p.status === 'paid');
        setRows(
          paidPayments.map((p) => ({
            id: p.id,
            gym_name: gymName,
            order_id: p.order_id,
            payment_id: p.payment_id,
            amount: p.amount,
            plan_name: p.plan_name ?? null,
            status: 'settled',
            paid_at: p.paid_at,
            created_at: p.created_at,
          })),
        );
      }
    } catch {
      toast.error('Failed to load payout data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.gym_name} ${r.order_id} ${r.plan_name ?? ''} ${r.status}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const totalPayout = useMemo(() => filtered.reduce((s, r) => s + r.amount, 0), [filtered]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Gym', key: 'gym_name' },
        { header: 'Order ID', key: 'order_id' },
        { header: 'Payment ID', key: 'payment_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Amount', key: 'amount', format: (v) => formatInr(Number(v)) },
        { header: 'Status', key: 'status' },
        {
          header: 'Settled On',
          key: 'paid_at',
          format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
        },
      ],
      'GymPoint_Payouts',
    );
    toast.success('CSV exported');
  };

  const handleExportPdf = () => {
    if (!filtered.length) return;
    exportToPdf(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Gym', key: 'gym_name' },
        { header: 'Order ID', key: 'order_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Amount', key: 'amount', format: (v) => formatInr(Number(v)) },
        { header: 'Status', key: 'status' },
        { header: 'Settled', key: 'paid_at', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      {
        title: 'Payouts Report',
        subtitle: 'Settled subscription payments',
        generatedAt: new Date(),
      },
      'GymPoint_Payouts_Report',
    );
    toast.success('PDF exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Gym', key: 'gym_name' },
        { header: 'Order ID', key: 'order_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Amount', key: 'amount', format: (v) => formatInr(Number(v)) },
        { header: 'Status', key: 'status' },
        { header: 'Date', key: 'paid_at', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      { title: 'Payouts', subtitle: 'Settled subscription payments' },
    );
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Payouts</h2>
            <Badge variant="secondary">Finance</Badge>
          </div>
          <p className="text-muted-foreground text-sm">Settled subscription payment records.</p>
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

      {/* Summary */}
      {!loading && rows.length > 0 && (
        <div className="grid sm:grid-cols-2 gap-4 mb-6">
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <IndianRupee className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Total Payouts</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">{formatInr(totalPayout)}</p>
          </div>
          <div className="bg-card border border-border rounded-xl p-5 shadow-card">
            <div className="flex items-center gap-2 mb-1">
              <ArrowUpRight className="w-4 h-4 text-primary" />
              <span className="text-sm text-muted-foreground">Transactions</span>
            </div>
            <p className="text-2xl font-display font-bold text-foreground">{rows.length}</p>
          </div>
        </div>
      )}

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search gym, order ID, plan..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading payouts…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Gym</TableHead>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Settled On</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                      {rows.length === 0
                        ? 'No settled payments found yet. Payouts will appear after successful subscriptions.'
                        : 'No results match your search.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-foreground">{r.gym_name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.order_id.slice(-16)}
                      </TableCell>
                      <TableCell>{r.plan_name ?? '—'}</TableCell>
                      <TableCell className="font-semibold text-primary">{formatInr(r.amount)}</TableCell>
                      <TableCell>
                        <Badge className="gradient-primary border-0 text-primary-foreground">
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm">
                        {r.paid_at
                          ? new Date(r.paid_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })
                          : '—'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
