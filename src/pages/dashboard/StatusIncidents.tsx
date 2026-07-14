import { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Download, Search, Loader2, RefreshCw, Printer, AlertCircle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { auditService } from '@/services/endpoints';
import { exportToCsv, printTable } from '@/lib/exportUtils';
import { toast } from 'sonner';

type IncidentRow = {
  id: string;
  incident: string;
  severity: 'critical' | 'high' | 'medium' | 'low';
  status: 'open' | 'resolved';
  started: string;
  actor: string;
  summary: string;
};

function severityVariant(s: string) {
  if (s === 'critical') return 'destructive' as const;
  if (s === 'high') return 'destructive' as const;
  if (s === 'medium') return 'secondary' as const;
  return 'outline' as const;
}

const INCIDENT_ACTIONS = new Set([
  'auth.login.failed',
  'auth.password.reset',
  'user.approval.reject',
  'user.delete',
  'gym.suspend',
  'gym.reject',
  'payment.failed',
  'member.delete',
  'trainer.delete',
]);

function mapSeverity(action: string): IncidentRow['severity'] {
  if (action.includes('delete') || action.includes('suspend') || action.includes('failed')) return 'high';
  if (action.includes('reject') || action.includes('password')) return 'medium';
  return 'low';
}

export default function StatusIncidents() {
  const [rows, setRows] = useState<IncidentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const res = await auditService.list({ limit: 200 });
      const events = res.data?.items ?? [];

      // Filter to security/incident-relevant events
      const incidents: IncidentRow[] = events
        .filter((e) => INCIDENT_ACTIONS.has(e.action))
        .slice(0, 100)
        .map((e) => ({
          id: e.id,
          incident: e.action.replace(/\./g, ' → ').replace(/_/g, ' '),
          severity: mapSeverity(e.action),
          status: 'resolved' as const,
          started: e.created_at,
          actor: e.actor_email ?? e.actor_name ?? '—',
          summary: e.summary ?? '—',
        }));

      setRows(incidents);
    } catch {
      toast.error('Failed to load incident data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.incident} ${r.actor} ${r.severity} ${r.summary}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  const handleExportCsv = () => {
    if (!filtered.length) return;
    exportToCsv(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Incident', key: 'incident' },
        { header: 'Severity', key: 'severity' },
        { header: 'Status', key: 'status' },
        { header: 'Actor', key: 'actor' },
        { header: 'Summary', key: 'summary' },
        { header: 'Date', key: 'started', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      'GymPoint_Incidents',
    );
    toast.success('CSV exported');
  };

  const handlePrint = () => {
    if (!filtered.length) return;
    printTable(
      filtered as unknown as Array<Record<string, unknown>>,
      [
        { header: 'Incident', key: 'incident' },
        { header: 'Severity', key: 'severity' },
        { header: 'Actor', key: 'actor' },
        { header: 'Summary', key: 'summary' },
        { header: 'Date', key: 'started', format: (v) => (v ? new Date(v as string).toLocaleDateString('en-IN') : '—') },
      ],
      { title: 'Status & Incidents', subtitle: 'Security and operational events' },
    );
  };

  const criticalCount = rows.filter((r) => r.severity === 'critical' || r.severity === 'high').length;

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-display text-2xl font-bold text-foreground">Status &amp; Incidents</h2>
            <Badge variant="secondary">Operations</Badge>
            {criticalCount > 0 && (
              <Badge variant="destructive">
                <ShieldAlert className="w-3 h-3 mr-1" />
                {criticalCount} high severity
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground text-sm">Security events and operational incidents from the audit log.</p>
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
              placeholder="Search incidents..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-background"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading incidents…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table className="min-w-[820px]">
              <TableHeader>
                <TableRow>
                  <TableHead>Incident</TableHead>
                  <TableHead>Severity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Actor</TableHead>
                  <TableHead>Summary</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-12">
                      <div className="flex flex-col items-center gap-2">
                        <AlertCircle className="w-10 h-10 opacity-40" />
                        {rows.length === 0
                          ? 'No incidents found. All systems appear healthy.'
                          : 'No results match your search.'}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium text-foreground capitalize">{r.incident}</TableCell>
                      <TableCell>
                        <Badge variant={severityVariant(r.severity)}>{r.severity}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-primary" />
                          <span className="text-sm text-primary font-medium">{r.status}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.actor}</TableCell>
                      <TableCell className="text-sm text-muted-foreground max-w-[220px] truncate">
                        {r.summary}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {new Date(r.started).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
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
