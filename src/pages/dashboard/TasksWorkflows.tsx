import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, Zap, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { approvalsService, memberService, trainerService, membershipService } from '@/services/endpoints';
import { exportToCsv, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type WorkflowRow = {
  id: string;
  workflow: string;
  owner: string;
  status: 'pending' | 'completed' | 'active';
  last_run: string;
  details: string;
};

function statusIcon(status: string) {
  if (status === 'completed') return <CheckCircle2 className="w-4 h-4 text-primary" />;
  if (status === 'pending') return <Clock className="w-4 h-4 text-amber-500" />;
  return <AlertCircle className="w-4 h-4 text-muted-foreground" />;
}

function statusVariant(status: string) {
  if (status === 'completed') return 'default' as const;
  if (status === 'pending') return 'secondary' as const;
  return 'outline' as const;
}

export default function TasksWorkflows() {
  const [rows, setRows] = useState<WorkflowRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [approvalsRes, membersRes, trainersRes, membershipsRes] = await Promise.allSettled([
        approvalsService.list({ status: 'pending', limit: 100 }),
        memberService.list(),
        trainerService.list(),
        membershipService.list(),
      ]);

      const tasks: WorkflowRow[] = [];
      const now = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

      // Pending approvals
      if (approvalsRes.status === 'fulfilled') {
        const pendingCount = approvalsRes.value.data?.total ?? 0;
        tasks.push({
          id: 'approvals',
          workflow: 'Member/Trainer Approvals',
          owner: 'Gym Admin',
          status: pendingCount > 0 ? 'pending' : 'completed',
          last_run: now,
          details: `${pendingCount} pending approval${pendingCount !== 1 ? 's' : ''}`,
        });
      }

      // Active members check
      if (membersRes.status === 'fulfilled') {
        const members = membersRes.value.data ?? [];
        const activeCount = members.filter((m: any) => (m.status ?? 'active') === 'active').length;
        const inactiveCount = members.length - activeCount;
        tasks.push({
          id: 'members',
          workflow: 'Member Status Review',
          owner: 'Gym Admin',
          status: inactiveCount > 0 ? 'pending' : 'completed',
          last_run: now,
          details: `${activeCount} active, ${inactiveCount} inactive`,
        });

        // Expiry check
        const expiring = members.filter((m: any) => {
          if (!m.access_expires_at) return false;
          const exp = new Date(m.access_expires_at);
          const in7 = new Date();
          in7.setDate(in7.getDate() + 7);
          return exp > new Date() && exp <= in7;
        }).length;
        tasks.push({
          id: 'expiry',
          workflow: 'Member Expiry Alerts',
          owner: 'System',
          status: expiring > 0 ? 'pending' : 'completed',
          last_run: now,
          details: `${expiring} member${expiring !== 1 ? 's' : ''} expiring within 7 days`,
        });
      }

      // Trainers
      if (trainersRes.status === 'fulfilled') {
        const trainers = trainersRes.value.data ?? [];
        const activeTrainers = trainers.filter((t: any) => t.is_active !== false).length;
        tasks.push({
          id: 'trainers',
          workflow: 'Trainer Active Status',
          owner: 'Gym Admin',
          status: 'active',
          last_run: now,
          details: `${activeTrainers} of ${trainers.length} trainers active`,
        });
      }

      // Memberships
      if (membershipsRes.status === 'fulfilled') {
        const memberships = (membershipsRes.value.data ?? []) as any[];
        const activeMS = memberships.filter((m) => (m.status ?? '') !== 'cancelled').length;
        tasks.push({
          id: 'memberships',
          workflow: 'Membership Renewals',
          owner: 'System',
          status: 'active',
          last_run: now,
          details: `${activeMS} active membership${activeMS !== 1 ? 's' : ''}`,
        });
      }

      setRows(tasks);
    } catch {
      toast.error('Failed to load workflow data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.workflow} ${r.owner} ${r.status} ${r.details}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Workflow', key: 'workflow' },
        { header: 'Owner', key: 'owner' },
        { header: 'Status', key: 'status' },
        { header: 'Details', key: 'details' },
        { header: 'Last Run', key: 'last_run' },
      ],
      'GymPoint_Tasks_Workflows',
    );
    toast.success('CSV exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Workflow', key: 'workflow' },
        { header: 'Owner', key: 'owner' },
        { header: 'Status', key: 'status' },
        { header: 'Details', key: 'details' },
        { header: 'Last Run', key: 'last_run' },
      ],
      { title: 'Tasks & Workflows', subtitle: 'Gym operations status' },
    );
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Tasks &amp; Workflows</h2>
            <Badge variant="secondary">Operations</Badge>
          </div>
          <p className="text-muted-foreground text-sm">Live operational task status across your gym.</p>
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
            <Download className="w-4 h-4 mr-2" /> Export
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="relative max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search tasks..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading workflow data…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[700px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Workflow</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Details</TableHead>
                  <TableHead>Last Run</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-12">
                      <div className="flex flex-col items-center gap-2">
                        <Zap className="w-10 h-10 opacity-40" />
                        No workflow data available.
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          {statusIcon(r.status)}
                          {r.workflow}
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{r.owner}</TableCell>
                      <TableCell>
                        <Badge
                          variant={statusVariant(r.status)}
                          className={r.status === 'completed' ? 'gradient-primary border-0 text-primary-foreground' : ''}
                        >
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.details}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.last_run}</TableCell>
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
