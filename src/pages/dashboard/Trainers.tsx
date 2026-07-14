import { useEffect, useMemo, useRef, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Separator } from '@/components/ui/separator';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { authService, gymService, trainerService, userService, type Gym } from '@/services/endpoints';
import { toast } from 'sonner';
import { CheckCircle, Copy, Download, Edit, Eye, Loader2, Mail, Plus, Search, Trash2, UserCheck, UserX, XCircle, CheckCircle2 } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
/** Strip non-digits and cap at 10 characters */
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

type Trainer = {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  profile_image_url?: string | null;
  access_expires_at?: string | null;
  gym_id?: string | null;
  is_active?: boolean;
  created_at?: string;
};

export default function Trainers() {
  const { user } = useAuth();
  const [trainers, setTrainers] = useState<Trainer[]>([]);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [selectedGymId, setSelectedGymId] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sort, setSort] = useState<'name' | 'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);

  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Trainer | null>(null);
  const [selected, setSelected] = useState<Trainer | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [addForm, setAddForm] = useState({ name: '', email: '', phone: '', password: '', access_expires_at: '' });
  const [editForm, setEditForm] = useState({ name: '', email: '', is_active: true, access_expires_at: '' });

  // OTP verification (admin-created trainer)
  const [emailCheckStatus, setEmailCheckStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const emailCheckRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Gym selector is useful for master admin; gym admins are already scoped by backend.

  const load = () => {
    setLoading(true);
    trainerService
      .list(selectedGymId ? { gym_id: selectedGymId } : undefined)
      .then((res) => setTrainers(res.data ?? []))
      .catch(() => toast.error('Failed to load trainers'))
      .finally(() => setLoading(false));
  };

  const isMaster = user?.role === 'master_admin';

  useEffect(() => {
    if (!isMaster) return;
    gymService
      .list()
      .then((res) => {
        const list = res.data ?? [];
        setGyms(list);
        if (!selectedGymId && list.length > 0) setSelectedGymId(list[0].id);
      })
      .catch(() => setGyms([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMaster]);

  useEffect(() => {
    if (isMaster && !selectedGymId) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMaster, selectedGymId]);

  useEffect(() => {
    if (!addOpen) return;
    if (emailCheckRef.current) clearTimeout(emailCheckRef.current);
    setEmailCheckStatus('idle');
    setOtpVerified(false);
    setOtpSent(false);
    setOtpCode('');
    const email = addForm.email.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    emailCheckRef.current = setTimeout(async () => {
      setEmailCheckStatus('checking');
      try {
        const { data } = await authService.checkEmail(email.trim().toLowerCase());
        setEmailCheckStatus(data.available ? 'available' : 'taken');
      } catch {
        setEmailCheckStatus('idle');
      }
    }, 450);
    return () => {
      if (emailCheckRef.current) clearTimeout(emailCheckRef.current);
    };
  }, [addForm.email, addOpen]);

  useEffect(() => {
    if (!addOpen) return;
    if (otpCooldown <= 0) return;
    const t = setInterval(() => setOtpCooldown((s) => (s <= 1 ? 0 : s - 1)), 1000);
    return () => clearInterval(t);
  }, [otpCooldown, addOpen]);

  const generateStrongPassword = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const symbols = '!@#$%^&*';
    const pick = (set: string) => set[Math.floor(Math.random() * set.length)];
    const chars = Array.from({ length: 12 }, () => pick(alphabet));
    chars[0] = pick('ABCDEFGHJKLMNPQRSTUVWXYZ');
    chars[1] = pick('abcdefghijkmnopqrstuvwxyz');
    chars[2] = pick('23456789');
    chars[3] = pick(symbols);
    for (let i = chars.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    setAddForm((f) => ({ ...f, password: chars.join('') }));
  };

  const sendOtp = async () => {
    const email = addForm.email.trim().toLowerCase();
    if (!email) return;
    if (emailCheckStatus !== 'available') {
      return toast.error('Use a new email', { description: 'This email is already registered or not checked yet.' });
    }
    setOtpSending(true);
    try {
      const { data } = await userService.sendEmailOtp({ email });
      toast.success('Code sent', { description: data.detail });
      if (data.retry_after_seconds) setOtpCooldown(Math.max(30, data.retry_after_seconds));
      else setOtpCooldown(30);
      setOtpSent(true);
    } catch (err: unknown) {
      const retryAfter = (err as { response?: { data?: { retry_after_seconds?: number } } })?.response?.data?.retry_after_seconds;
      if (retryAfter) setOtpCooldown(Math.max(30, retryAfter));
      toast.error('Could not send code', { description: (err as any)?.response?.data?.detail ?? 'Try again.' });
    } finally {
      setOtpSending(false);
    }
  };

  const verifyOtp = async () => {
    const email = addForm.email.trim().toLowerCase();
    if (!email || otpCode.trim().length !== 6) return;
    if (emailCheckStatus !== 'available') return;
    setOtpVerifying(true);
    try {
      const { data } = await userService.verifyEmailOtp({ email, code: otpCode.trim() });
      setOtpVerified(Boolean(data.verified));
      if (data.verified) setOtpSent(false);
      toast.success('Email verified');
    } catch (err: unknown) {
      setOtpVerified(false);
      toast.error('Verification failed', { description: (err as any)?.response?.data?.detail ?? 'Invalid/expired code.' });
    } finally {
      setOtpVerifying(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = trainers;
    if (q) {
      list = list.filter((t) => `${t.name} ${t.email}`.toLowerCase().includes(q));
    }
    if (statusFilter !== 'all') {
      list = list.filter((t) => (t.is_active !== false ? 'active' : 'inactive') === statusFilter);
    }
    const byCreated = (t: Trainer) => (t.created_at ? new Date(t.created_at).getTime() : 0);
    if (sort === 'newest') return [...list].sort((a, b) => byCreated(b) - byCreated(a));
    if (sort === 'oldest') return [...list].sort((a, b) => byCreated(a) - byCreated(b));
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [trainers, search, statusFilter, sort]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const formatDate = (s?: string) =>
    s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

  const exportCsv = () => {
    const rows = filtered.map((t) => ({
      id: t.id,
      name: t.name,
      email: t.email,
      status: t.is_active !== false ? 'active' : 'inactive',
      created_at: t.created_at ?? '',
    }));
    const header = Object.keys(rows[0] || { id: '' }).join(',');
    const esc = (v: unknown) => `"${String(v ?? '').split('"').join('""')}"`;
    const lines = rows.map((r) => Object.values(r).map(esc).join(','));
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trainers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openView = (t: Trainer) => {
    setSelected(t);
    setViewOpen(true);
  };

  const openEdit = (t: Trainer) => {
    setEditing(t);
    setEditForm({
      name: t.name,
      email: t.email,
      is_active: t.is_active !== false,
      access_expires_at: t.access_expires_at ? new Date(t.access_expires_at).toISOString().slice(0, 16) : '',
    });
    setEditOpen(true);
  };

  const copyTrainerInfo = (t: Trainer) => {
    const text = `Trainer ID: ${t.id}\nName: ${t.name}\nEmail: ${t.email}\nPhone: ${t.phone || '—'}\nStatus: ${t.is_active !== false ? 'active' : 'inactive'}\nCreated: ${formatDate(t.created_at)}\nAccess expires: ${t.access_expires_at ? new Date(t.access_expires_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}`;
    navigator.clipboard.writeText(text).then(() => toast.success('Trainer details copied'));
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpVerified) {
      toast.error('Verify email OTP first');
      return;
    }
    if (addForm.phone && !PHONE_RE.test(addForm.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setSubmitting(true);
    try {
      await trainerService.add({
        name: addForm.name,
        email: addForm.email.trim().toLowerCase(),
        phone: addForm.phone || null,
        password: addForm.password,
        send_credentials: true,
        access_expires_at: addForm.access_expires_at ? new Date(addForm.access_expires_at).toISOString() : null,
        ...(selectedGymId ? { gym_id: selectedGymId } : {}),
      });
      toast.success('Trainer added');
      setAddOpen(false);
      setAddForm({ name: '', email: '', phone: '', password: '', access_expires_at: '' });
      setOtpCode('');
      setOtpVerified(false);
      setOtpSent(false);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        'Failed to add trainer';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    try {
      await trainerService.update(editing.id, {
        name: editForm.name,
        email: editForm.email,
        is_active: editForm.is_active,
        access_expires_at: editForm.access_expires_at ? new Date(editForm.access_expires_at).toISOString() : null,
      });
      toast.success('Trainer updated');
      setEditOpen(false);
      setEditing(null);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        'Failed to update trainer';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSubmitting(true);
    try {
      await trainerService.delete(id);
      toast.success('Trainer removed');
      setDeleteId(null);
      load();
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ??
        'Failed to delete trainer';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Trainers</h2>
          <p className="text-muted-foreground text-sm">Manage your gym trainers</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={loading || filtered.length === 0}>
            <Download className="w-4 h-4 mr-2" /> Export
          </Button>
          <Button className="gradient-primary border-0 text-primary-foreground" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4 mr-2" /> Add Trainer
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative max-w-sm flex-1">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                placeholder="Search trainers..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 bg-background w-full"
              />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              {isMaster && gyms.length > 0 && (
                <Select value={selectedGymId || 'all'} onValueChange={(v) => setSelectedGymId(v === 'all' ? '' : v)}>
                  <SelectTrigger className="w-full sm:w-[220px] bg-background">
                    <SelectValue placeholder="Select gym" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All gyms</SelectItem>
                    {gyms.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                <SelectTrigger className="w-full sm:w-[150px] bg-background">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as any)}>
                <SelectTrigger className="w-full sm:w-[170px] bg-background">
                  <SelectValue placeholder="Sort" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="oldest">Oldest</SelectItem>
                  <SelectItem value="name">Name (A–Z)</SelectItem>
                </SelectContent>
              </Select>
              <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v) as 10 | 20 | 50)}>
                <SelectTrigger className="w-full sm:w-[140px] bg-background">
                  <SelectValue placeholder="Page size" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10 / page</SelectItem>
                  <SelectItem value="20">20 / page</SelectItem>
                  <SelectItem value="50">50 / page</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-8 flex items-center justify-center gap-2 text-muted-foreground">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading…
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Trainer</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                      No trainers found.
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="min-w-[260px]">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10 border border-border">
                            <AvatarImage src={t.profile_image_url || ''} alt={t.name ? `${t.name} avatar` : 'Trainer avatar'} />
                            <AvatarFallback className="text-xs font-semibold">
                              {(t.name || t.email || 'T').trim().slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">{t.name}</div>
                            <div className="text-xs text-muted-foreground truncate">{t.created_at ? `Joined ${formatDate(t.created_at)}` : '—'}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{t.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant={t.is_active !== false ? 'default' : 'secondary'}
                          className={t.is_active !== false ? 'gradient-primary border-0 text-primary-foreground' : ''}
                        >
                          {t.is_active !== false ? 'active' : 'inactive'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">Actions</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openView(t)}>
                              <Eye className="w-4 h-4 mr-2" /> View
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEdit(t)}>
                              <Edit className="w-4 h-4 mr-2" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteId(t.id)}>
                              <Trash2 className="w-4 h-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      {!loading && filtered.length > 0 && (
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="text-sm text-muted-foreground">
            Page <span className="font-medium text-foreground">{page}</span> of{' '}
            <span className="font-medium text-foreground">{totalPages}</span> •{' '}
            <span className="font-medium text-foreground">{filtered.length}</span> total
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
              Prev
            </Button>
            <Button
              variant="outline"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Add trainer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              {!isMaster && (
                <div className="rounded-xl border border-border bg-muted/10 p-4">
                  <div className="text-xs text-muted-foreground">Gym</div>
                  <div className="mt-1 font-medium text-foreground">{user?.gym_name || 'Your gym'}</div>
                  <div className="mt-1 text-xs text-muted-foreground">This trainer will be created under your gym automatically.</div>
                </div>
              )}

              {isMaster && gyms.length > 0 && (
                <div className="rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-sm font-semibold text-foreground">Gym</div>
                      <div className="text-xs text-muted-foreground">Trainers are always created under a gym.</div>
                    </div>
                    <Badge variant="secondary">Created by admin</Badge>
                  </div>
                  <Separator />
                  <div>
                    <Label>Gym</Label>
                    <Select value={selectedGymId || 'none'} onValueChange={(v) => setSelectedGymId(v === 'none' ? '' : v)}>
                      <SelectTrigger className="mt-1"><SelectValue placeholder="Select gym" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Select a gym…</SelectItem>
                        {gyms.map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            {g.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              )}

              <div className="rounded-xl border border-border bg-card p-4 space-y-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-foreground">Trainer details</div>
                    <div className="text-xs text-muted-foreground">Basic profile information used across the gym.</div>
                  </div>
                  <Badge variant="secondary" className="whitespace-nowrap">Created by admin</Badge>
                </div>
                <Separator />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <Label>Name</Label>
                    <Input value={addForm.name} onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))} required className="mt-1" />
                  </div>
                  <div>
                    <Label>Phone (optional)</Label>
                    <Input
                      value={addForm.phone}
                      onChange={(e) => setAddForm((f) => ({ ...f, phone: sanitizePhone(e.target.value) }))}
                      onPaste={(e) => {
                        e.preventDefault();
                        const pasted = e.clipboardData.getData('text');
                        setAddForm((f) => ({ ...f, phone: sanitizePhone(pasted) }));
                      }}
                      maxLength={10}
                      inputMode="numeric"
                      placeholder="98xxxxxxxx"
                      className="mt-1"
                    />
                    {addForm.phone && !isPhoneValid(addForm.phone) && (
                      <p className="text-xs text-destructive mt-1">Mobile number must contain exactly 10 digits.</p>
                    )}
                  </div>
                  <div>
                    <Label>Access expiry (optional)</Label>
                    <Input
                      type="datetime-local"
                      value={addForm.access_expires_at}
                      onChange={(e) => setAddForm((f) => ({ ...f, access_expires_at: e.target.value }))}
                      className="mt-1 bg-background"
                    />
                    <p className="text-xs text-muted-foreground mt-2">
                      After expiry, trainer access is blocked until you extend it.
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card p-4 space-y-4 shadow-sm">
                <div>
                  <div className="text-sm font-semibold text-foreground">Account access</div>
                  <div className="text-xs text-muted-foreground">Verify email, generate password, and email credentials automatically.</div>
                </div>
                <Separator />

                <div>
                  <Label>Email</Label>
                  <div className="relative mt-1">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      type="email"
                      value={addForm.email}
                      onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                      required
                      className="pl-9 pr-9"
                      placeholder="trainer@example.com"
                      disabled={otpVerified}
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2">
                      {emailCheckStatus === 'checking' && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                      {otpVerified && <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-500" />}
                      {!otpVerified && emailCheckStatus === 'available' && <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-500" />}
                      {emailCheckStatus === 'taken' && <XCircle className="w-4 h-4 text-destructive" />}
                    </span>
                  </div>
                </div>

                {!otpVerified && (
                  <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-muted-foreground">Email verification (OTP)</div>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={sendOtp}
                        disabled={otpSending || otpCooldown > 0 || !addForm.email.trim() || emailCheckStatus !== 'available'}
                      >
                        {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Send OTP'}
                      </Button>
                    </div>

                    {otpSent ? (
                      <div className="flex flex-col sm:flex-row gap-2">
                        <Input
                          value={otpCode}
                          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="000000"
                          inputMode="numeric"
                          maxLength={6}
                          className="tracking-[0.35em] text-center font-semibold"
                        />
                        <Button
                          type="button"
                          onClick={verifyOtp}
                          disabled={otpVerifying || otpCode.length !== 6}
                          className="gradient-primary border-0 text-primary-foreground"
                        >
                          {otpVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Verify'}
                        </Button>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Enter email and click “Send OTP” to verify ownership.
                      </div>
                    )}
                  </div>
                )}

              <div>
                  <Label>Temporary password</Label>
                  <Input
                    type="password"
                    value={addForm.password}
                    onChange={(e) => setAddForm((f) => ({ ...f, password: e.target.value }))}
                    required
                    className="mt-1"
                  />
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="text-xs text-muted-foreground">
                      Credentials email is sent automatically after you create the trainer.
                    </div>
                    <Button type="button" size="sm" variant="outline" onClick={generateStrongPassword} disabled={!otpVerified}>
                      Generate password
                    </Button>
                  </div>
                </div>
              </div>
            </div>
            <DialogFooter>
              <div className="px-6 py-4 border-t border-border bg-muted/20 w-full flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting || !otpVerified || !isPhoneValid(addForm.phone)} className="gradient-primary border-0 text-primary-foreground">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add trainer'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={viewOpen} onOpenChange={(v) => { setViewOpen(v); if (!v) setSelected(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Trainer profile</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/20 p-4">
                <Avatar className="h-14 w-14 border border-border">
                  <AvatarImage src={selected.profile_image_url || ''} alt={selected.name ? `${selected.name} avatar` : 'Trainer avatar'} />
                  <AvatarFallback className="text-sm font-semibold">
                    {(selected.name || selected.email || 'T').trim().slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="font-display text-lg font-semibold text-foreground truncate">{selected.name}</div>
                  <div className="text-sm text-muted-foreground truncate">{selected.email}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge
                      variant={selected.is_active !== false ? 'default' : 'secondary'}
                      className={selected.is_active !== false ? 'gradient-primary border-0 text-primary-foreground' : ''}
                    >
                      {selected.is_active !== false ? 'active' : 'inactive'}
                    </Badge>
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Trainer ID</div>
                  <div className="font-medium text-foreground mt-1 break-all">{selected.id}</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Mobile</div>
                  <div className="font-medium text-foreground mt-1 break-words">{selected.phone ?? '—'}</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Registration</div>
                  <div className="font-medium text-foreground mt-1">{formatDate(selected.created_at)}</div>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Access expires</div>
                  <div className="font-medium text-foreground mt-1">
                    {selected.access_expires_at ? new Date(selected.access_expires_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                  </div>
                  <div className="text-xs text-muted-foreground mt-1">
                    After expiry, trainer/member accounts are blocked from accessing their dashboard/profile.
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-6 py-4">
            <Button variant="outline" onClick={() => setViewOpen(false)}>
              Close
            </Button>
            {selected && (
              <>
                <Button variant="outline" onClick={() => copyTrainerInfo(selected)}>
                  <Copy className="w-4 h-4 mr-2" /> Copy
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setEditing(selected);
                    setEditForm({
                      name: selected.name,
                      email: selected.email,
                      is_active: !(selected.is_active !== false),
                    });
                    setEditOpen(true);
                    setViewOpen(false);
                  }}
                >
                  {selected.is_active !== false ? (
                    <>
                      <UserX className="w-4 h-4 mr-2" /> Deactivate
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-4 h-4 mr-2" /> Activate
                    </>
                  )}
                </Button>
                <Button className="gradient-primary border-0 text-primary-foreground" onClick={() => { openEdit(selected); setViewOpen(false); }}>
                  <Edit className="w-4 h-4 mr-2" /> Edit
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={(v) => { setEditOpen(v); if (!v) setEditing(null); }}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Edit trainer</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Name</Label>
                  <Input
                    value={editForm.name}
                    onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))}
                    required
                    className="mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                    required
                    className="mt-1"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Label>Status</Label>
                  <Select
                    value={editForm.is_active ? 'active' : 'inactive'}
                    onValueChange={(v) => setEditForm((f) => ({ ...f, is_active: v === 'active' }))}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label>Access expiry (optional)</Label>
                  <Input
                    type="datetime-local"
                    value={editForm.access_expires_at}
                    onChange={(e) => setEditForm((f) => ({ ...f, access_expires_at: e.target.value }))}
                    className="mt-1 bg-background"
                  />
                  <p className="text-xs text-muted-foreground mt-2">
                    After expiry, trainer/member access is blocked until you extend the expiry.
                  </p>
                </div>
                {editing?.access_expires_at ? (
                  <div className="sm:col-span-2 rounded-lg border border-border bg-muted/20 p-3 text-sm text-muted-foreground">
                    Gym access expires on{' '}
                    <span className="font-medium text-foreground">
                      {new Date(editing.access_expires_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                    .
                  </div>
                ) : null}
          </div>
      </div>
            <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submitting} className="gradient-primary border-0 text-primary-foreground">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteId} onOpenChange={() => !submitting && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove trainer</DialogTitle>
          </DialogHeader>
          <p className="text-muted-foreground text-sm">Are you sure? This cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)} disabled={submitting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => deleteId && handleDelete(deleteId)} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
