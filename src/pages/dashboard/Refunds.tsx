import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, RotateCcw } from 'lucide-react';
import { razorpayService } from '@/services/endpoints';
import { exportToCsv, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type RefundRow = {
  id: string;
  order_id: string;
  payment_id: string | null;
  amount: number;
  plan_name?: string | null;
  status: string;
  failure_reason?: string | null;
  created_at: string;
  paid_at: string | null;
};

function formatInr(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(paise / 100);
}

export default function Refunds() {
  const [rows, setRows] = useState<RefundRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await razorpayService.payments();
      // Refunds = failed/cancelled payments (represent failed charges that may be refunded)
      const refundCandidates = (res.data ?? []).filter(
        (p) => p.status === 'failed' || p.status === 'cancelled',
      );
      setRows(refundCandidates);
    } catch {
      toast.error('Failed to load refund data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.order_id} ${r.payment_id ?? ''} ${r.plan_name ?? ''} ${r.status}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Order ID', key: 'order_id' },
        { header: 'Payment ID', key: 'payment_id' },
        { header: 'Plan', key: 'plan_name' },
        { header: 'Amount', key: 'amount', format: (v) => formatInr(Number(v)) },
        { header: 'Status', key: 'status' },
        { header: 'Reason', key: 'failure_reason' },
        {
          header: 'Date',
          key: 'created_at',
          format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—'),
        },
      ],
      'GymPoint_Refunds',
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
        { header: 'Reason', key: 'failure_reason' },
        { header: 'Date', key: 'created_at', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      { title: 'Refunds & Failed Payments', subtitle: 'Failed and cancelled transactions' },
    );
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Refunds</h2>
            <Badge variant="secondary">Finance</Badge>
          </div>
          <p className="text-muted-foreground text-sm">Failed and cancelled subscription payment transactions.</p>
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
            <Loader2 className="w-5 h-5 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[800px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Order ID</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Reason</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                      <div className="flex flex-col items-center gap-2">
                        <RotateCcw className="w-10 h-10 opacity-40" />
                        {rows.length === 0
                          ? 'No failed or cancelled payments found. All transactions are healthy.'
                          : 'No results match your search.'}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {r.order_id.slice(-16)}
                      </TableCell>
                      <TableCell className="font-medium text-foreground">{r.plan_name ?? '—'}</TableCell>
                      <TableCell className="font-semibold">{formatInr(r.amount)}</TableCell>
                      <TableCell>
                        <Badge variant="destructive">{r.status}</Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[200px] truncate">
                        {r.failure_reason ?? '—'}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'}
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
