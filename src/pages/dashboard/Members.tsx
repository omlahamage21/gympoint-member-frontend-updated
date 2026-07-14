import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Plus, Search, Edit, Trash2, Loader2, Eye, Download, Copy, UserCheck, UserX, UserRoundCog, CheckCircle2 } from 'lucide-react';
import { authService, gymService, memberService, trainerService, userService, type Gym } from '@/services/endpoints';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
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

type Member = {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  profile_image_url?: string | null;
  access_expires_at?: string | null;
  status?: string | null;
  created_at?: string;
  trainer_id?: string | null;
  trainer_name?: string | null;
  trainer_email?: string | null;
};

export default function Members() {
  const { user } = useAuth();
  const [members, setMembers] = useState<Member[]>([]);
  const [trainers, setTrainers] = useState<Array<{ id: string; name: string; email?: string }>>([]);
  const [gyms, setGyms] = useState<Gym[]>([]);
  const [selectedGymId, setSelectedGymId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Member | null>(null);
  const [selected, setSelected] = useState<Member | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', status: 'active' as 'active' | 'inactive' | 'cancelled' });
  const [editExpiresAt, setEditExpiresAt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [addTrainerId, setAddTrainerId] = useState<'unassigned' | string>('unassigned');
  const [addExpiresAt, setAddExpiresAt] = useState('');
  const [addJoiningDate, setAddJoiningDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sendCredentialsEmail, setSendCredentialsEmail] = useState(true);
  const [createLoginAccount, setCreateLoginAccount] = useState(true);

  // Admin-created member credentials (OTP + generated password)
  const [emailCheckStatus, setEmailCheckStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpSent, setOtpSent] = useState(false);
  const [generatedPassword, setGeneratedPassword] = useState('');
  const emailCheckRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => setOtpCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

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
    setGeneratedPassword(chars.join(''));
  };

  const checkEmailAvailability = (value: string) => {
    const email = value.trim().toLowerCase();
    setOtpVerified(false);
    setOtpSent(false);
    setOtpCode('');
    setGeneratedPassword('');
    if (!email) {
      setEmailCheckStatus('idle');
      return;
    }

    setEmailCheckStatus('checking');
    if (emailCheckRef.current) clearTimeout(emailCheckRef.current);
    emailCheckRef.current = setTimeout(async () => {
      try {
        const res = await authService.checkEmail(email);
        setEmailCheckStatus(res.data?.available ? 'available' : 'taken');
      } catch {
        setEmailCheckStatus('idle');
      }
    }, 400);
  };

  const sendOtp = async () => {
    const email = form.email.trim().toLowerCase();
    if (!email) return;
    if (emailCheckStatus !== 'available') {
      toast.error('Use a new email', { description: 'This email is already registered or not checked yet.' });
      return;
    }
    setOtpSending(true);
    try {
      const res = await userService.sendEmailOtp({ email });
      const retry = res.data?.retry_after_seconds ?? 0;
      setOtpCooldown(Math.max(30, retry));
      setOtpSent(true);
      toast.success('OTP sent', { description: `We sent a verification code to ${email}.` });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string; retry_after_seconds?: number } } })?.response?.data?.detail ?? 'Failed to send OTP';
      const retry = (err as { response?: { data?: { retry_after_seconds?: number } } })?.response?.data?.retry_after_seconds;
      if (typeof retry === 'number' && retry > 0) setOtpCooldown(Math.max(15, retry));
      toast.error(msg);
    } finally {
      setOtpSending(false);
    }
  };

  const verifyOtp = async () => {
    const email = form.email.trim().toLowerCase();
    if (!email || !otpCode.trim()) return;
    setOtpVerifying(true);
    try {
      const res = await userService.verifyEmailOtp({ email, code: otpCode.trim() });
      if (res.data?.verified) {
        setOtpVerified(true);
        setOtpSent(false);
        toast.success('Email verified');
      } else {
        setOtpVerified(false);
        toast.error('Invalid code');
      }
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed to verify code';
      toast.error(msg);
      setOtpVerified(false);
    } finally {
      setOtpVerifying(false);
    }
  };

  // Professional controls
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'cancelled'>('all');
  const [trainerFilter, setTrainerFilter] = useState<'all' | 'unassigned' | string>('all');
  const [sort, setSort] = useState<'name' | 'newest' | 'oldest'>('name');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);
  const [assignTrainerId, setAssignTrainerId] = useState<'unassigned' | string>('unassigned');

  const isMaster = user?.role === 'master_admin';
  const canAssignTrainer = user?.role === 'gym_admin' || user?.role === 'master_admin';
  const [searchParams] = useSearchParams();

  useEffect(() => {
    if (!isMaster) return;
    gymService
      .list()
      .then((res) => {
        const list = res.data ?? [];
        setGyms(list);
        const q = searchParams.get('gym');
        if (q && list.some((g) => g.id === q)) {
          setSelectedGymId(q);
        } else if (list.length > 0) {
          setSelectedGymId((prev) => (prev && list.some((g) => g.id === prev) ? prev : list[0].id));
        }
      })
      .catch(() => setGyms([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMaster, searchParams]);

  const load = () => {
    setLoading(true);
    memberService
      .list(isMaster ? { gym_id: selectedGymId || undefined } : undefined)
      .then((res) => setMembers(res.data ?? []))
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (isMaster && !selectedGymId) return;
    load();
  }, [isMaster, selectedGymId]);

  useEffect(() => {
    if (!canAssignTrainer) return;
    trainerService
      .list(isMaster ? { gym_id: selectedGymId || undefined } : undefined)
      .then((res) => setTrainers(res.data ?? []))
      .catch(() => setTrainers([]));
  }, [canAssignTrainer, isMaster, selectedGymId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = members;
    if (q) {
      list = list.filter((m) =>
        `${m.name} ${(m.email || '')} ${(m.phone || '')}`.toLowerCase().includes(q)
      );
    }
    if (statusFilter !== 'all') {
      list = list.filter((m) => (m.status || 'active') === statusFilter);
    }
    if (trainerFilter !== 'all') {
      if (trainerFilter === 'unassigned') list = list.filter((m) => !m.trainer_id);
      else list = list.filter((m) => (m.trainer_id || '') === trainerFilter);
    }
    const byCreated = (m: Member) => (m.created_at ? new Date(m.created_at).getTime() : 0);
    if (sort === 'newest') return [...list].sort((a, b) => byCreated(b) - byCreated(a));
    if (sort === 'oldest') return [...list].sort((a, b) => byCreated(a) - byCreated(b));
    return [...list].sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [members, search, statusFilter, trainerFilter, sort]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, trainerFilter, sort, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paged = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  const exportCsv = () => {
    const rows = filtered.map((m) => ({
      id: m.id,
      name: m.name,
      email: m.email ?? '',
      phone: m.phone ?? '',
      status: m.status ?? 'active',
      trainer: m.trainer_name ?? '',
      trainer_email: m.trainer_email ?? '',
      created_at: m.created_at ?? '',
    }));
    const header = Object.keys(rows[0] || { id: '' }).join(',');
    const esc = (v: unknown) => `"${String(v ?? '').split('"').join('""')}"`;
    const lines = rows.map((r) => Object.values(r).map(esc).join(','));
    const csv = [header, ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `members-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatDate = (s?: string) =>
    s ? new Date(s).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const email = form.email.trim().toLowerCase();
      const creatingLogin = createLoginAccount;
      if (creatingLogin && !email) {
        toast.error('Email is required', { description: 'To create a login account, please enter an email.' });
        return;
      }
      if (creatingLogin && !otpVerified) {
        toast.error('Verify email OTP first');
        return;
      }
      if (creatingLogin && !generatedPassword) {
        toast.error('Generate password', { description: 'Please generate a password before creating the account.' });
        return;
      }
      // Frontend joining_date validation
      if (addJoiningDate) {
        const todayStr = new Date().toISOString().slice(0, 10);
        if (addJoiningDate < todayStr) {
          toast.error('Invalid joining date', { description: 'Joining date cannot be in the past.' });
          return;
        }
      }
      // Phone validation
      if (form.phone && !PHONE_RE.test(form.phone)) {
        toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
        return;
      }
      await memberService.add({
        name: form.name,
        email: creatingLogin ? email : undefined,
        phone: form.phone || undefined,
        password: creatingLogin ? generatedPassword : null,
        send_credentials: creatingLogin ? sendCredentialsEmail : false,
        access_expires_at: creatingLogin && addExpiresAt ? new Date(addExpiresAt).toISOString() : null,
        status: form.status,
        trainer_id: canAssignTrainer ? (addTrainerId === 'unassigned' ? null : addTrainerId) : undefined,
        joining_date: addJoiningDate || undefined,
        ...(isMaster ? { gym_id: selectedGymId || undefined } : {}),
      });
      toast.success('Member added', {
        description: creatingLogin && sendCredentialsEmail
          ? 'Credentials email will be sent (check SMTP config in production).'
          : undefined,
      });
      setAddOpen(false);
      setForm({ name: '', email: '', phone: '', status: 'active' });
      setAddTrainerId('unassigned');
      setOtpCode('');
      setOtpVerified(false);
      setOtpSent(false);
      setGeneratedPassword('');
      setAddExpiresAt('');
      setAddJoiningDate(new Date().toISOString().slice(0, 10));
      setSendCredentialsEmail(true);
      setCreateLoginAccount(true);
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed to add member';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (form.phone && !PHONE_RE.test(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setSubmitting(true);
    try {
      await memberService.update(editing.id, { name: form.name, email: form.email || undefined, phone: form.phone || undefined, status: form.status });
      if (form.email?.trim()) {
        await userService.updateAccessExpiryByEmail({
          email: form.email.trim().toLowerCase(),
          expires_at: editExpiresAt ? new Date(editExpiresAt).toISOString() : null,
        });
      }
      toast.success('Member updated');
      setEditOpen(false);
      setEditing(null);
      setForm({ name: '', email: '', phone: '', status: 'active' });
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed to update';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    setSubmitting(true);
    try {
      await memberService.delete(id);
      toast.success('Member removed');
      setDeleteId(null);
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed to delete';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const openEdit = (m: Member) => {
    setEditing(m);
    setForm({ name: m.name, email: m.email ?? '', phone: m.phone ?? '', status: (m.status || 'active') as any });
    setEditExpiresAt(m.access_expires_at ? new Date(m.access_expires_at).toISOString().slice(0, 16) : '');
    setEditOpen(true);
  };

  const openView = (m: Member) => {
    setSelected(m);
    setViewOpen(true);
  };

  const openAssign = (m: Member) => {
    setSelected(m);
    setAssignTrainerId(m.trainer_id ?? 'unassigned');
    setAssignOpen(true);
  };

  const assignTrainer = async () => {
    if (!selected) return;
    setSubmitting(true);
    try {
      await memberService.assignTrainer(selected.id, assignTrainerId === 'unassigned' ? null : assignTrainerId);
      toast.success('Trainer assignment updated');
      setAssignOpen(false);
      setSelected(null);
      load();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Failed to assign trainer';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const trainerOptions = useMemo(() => {
    return (trainers ?? []).map((t) => ({ id: t.id, name: t.name || 'Trainer', email: t.email ?? null }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [trainers]);

  const copyMemberInfo = (m: Member) => {
    const text = `Member ID: ${m.id}\nName: ${m.name}\nEmail: ${m.email ?? '—'}\nPhone: ${m.phone ?? '—'}\nStatus: ${m.status ?? 'active'}\nCreated: ${formatDate(m.created_at)}`;
    navigator.clipboard.writeText(text).then(() => toast.success('Member details copied'));
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Members</h2>
          <p className="text-muted-foreground text-sm">Manage your gym members</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={loading || filtered.length === 0}>
            <Download className="w-4 h-4 mr-2" /> Export
          </Button>
          <Button className="gradient-primary border-0 text-primary-foreground" onClick={() => setAddOpen(true)}>
            <Plus className="w-4 h-4 mr-2" /> Add Member
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-xl shadow-card">
        <div className="p-4 border-b border-border">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center">
            <div className="relative max-w-sm flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="Search members..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 bg-background w-full" />
            </div>
            <div className="flex flex-col sm:flex-row gap-3">
              {isMaster && (
                <Select value={selectedGymId || 'none'} onValueChange={(v) => setSelectedGymId(v === 'none' ? '' : v)}>
                  <SelectTrigger className="w-full sm:w-[220px] bg-background">
                    <SelectValue placeholder="Select gym" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Select a gym…</SelectItem>
                    {gyms.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as any)}>
                <SelectTrigger className="w-full sm:w-[150px] bg-background"><SelectValue placeholder="Status" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              <Select value={trainerFilter} onValueChange={(v) => setTrainerFilter(v as any)}>
                <SelectTrigger className="w-full sm:w-[200px] bg-background"><SelectValue placeholder="Trainer" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All trainers</SelectItem>
                  <SelectItem value="unassigned">Unassigned</SelectItem>
                  {trainerOptions.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sort} onValueChange={(v) => setSort(v as any)}>
                <SelectTrigger className="w-full sm:w-[170px] bg-background"><SelectValue placeholder="Sort" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Name (A–Z)</SelectItem>
                  <SelectItem value="newest">Newest</SelectItem>
                  <SelectItem value="oldest">Oldest</SelectItem>
                </SelectContent>
              </Select>
              <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v) as 10 | 20 | 50)}>
                <SelectTrigger className="w-full sm:w-[140px] bg-background"><SelectValue placeholder="Page size" /></SelectTrigger>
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
                  <TableHead>Member</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Phone</TableHead>
                  <TableHead>Trainer</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                      No members yet. Add one to get started.
                    </TableCell>
                  </TableRow>
                ) : (
                  paged.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="min-w-[260px]">
                        <div className="flex items-center gap-3">
                          <Avatar className="h-10 w-10 border border-border">
                            <AvatarImage src={m.profile_image_url || ''} alt={m.name ? `${m.name} avatar` : 'Member avatar'} />
                            <AvatarFallback className="text-xs font-semibold">
                              {(m.name || m.email || 'M').trim().slice(0, 1).toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-medium text-foreground truncate">{m.name}</div>
                            <div className="text-xs text-muted-foreground truncate">{m.created_at ? `Joined ${formatDate(m.created_at)}` : '—'}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-muted-foreground">{m.email ?? '—'}</TableCell>
                      <TableCell>{m.phone ?? '—'}</TableCell>
                      <TableCell>
                        {m.trainer_id ? (
                          <div className="flex flex-col">
                            <span className="text-foreground">{m.trainer_name ?? 'Trainer'}</span>
                            <span className="text-xs text-muted-foreground">{m.trainer_email ?? ''}</span>
                          </div>
                        ) : (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={(m.status || 'active') === 'active' ? 'default' : 'secondary'} className={(m.status || 'active') === 'active' ? 'gradient-primary border-0 text-primary-foreground' : ''}>
                          {m.status || 'active'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="outline" size="sm">Actions</Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openView(m)}>
                              <Eye className="w-4 h-4 mr-2" /> View
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openEdit(m)}>
                              <Edit className="w-4 h-4 mr-2" /> Edit
                            </DropdownMenuItem>
                            {canAssignTrainer ? (
                              <DropdownMenuItem onClick={() => openAssign(m)}>
                                <UserRoundCog className="w-4 h-4 mr-2" /> Assign trainer
                              </DropdownMenuItem>
                            ) : null}
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setDeleteId(m.id)}>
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
            <Button variant="outline" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
              Next
            </Button>
          </div>
        </div>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-lg max-h-[80vh] h-[80vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Add member</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdd} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
            {isMaster && (
              <div>
                <Label>Gym</Label>
                <Select value={selectedGymId || 'none'} onValueChange={(v) => setSelectedGymId(v === 'none' ? '' : v)}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Select a gym" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Select a gym…</SelectItem>
                    {gyms.map((g) => (
                      <SelectItem key={g.id} value={g.id}>
                        {g.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-2">Members and trainers are always scoped to a gym.</p>
              </div>
            )}
            {!isMaster && (
              <div className="rounded-xl border border-border bg-muted/10 p-4">
                <div className="text-xs text-muted-foreground">Gym</div>
                <div className="mt-1 font-medium text-foreground">{user?.gym_name || 'Your gym'}</div>
                <div className="mt-1 text-xs text-muted-foreground">This member will be created under your gym automatically.</div>
              </div>
            )}

            <div className="rounded-xl border border-border bg-card p-4 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-foreground">Member details</div>
                  <div className="text-xs text-muted-foreground">Basic profile information used across the gym.</div>
                </div>
                <Badge variant="secondary" className="whitespace-nowrap">Created by admin</Badge>
              </div>
              <Separator />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required className="mt-1" />
                </div>
                <div>
                  <Label>Joining date</Label>
                  <Input
                    type="date"
                    value={addJoiningDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(e) => setAddJoiningDate(e.target.value)}
                    className="mt-1 bg-background"
                    required
                  />
                  <p className="text-xs text-muted-foreground mt-1">Cannot be in the past.</p>
                </div>
                <div>
                  <Label>Phone (optional)</Label>
                  <Input
                    inputMode="numeric"
                    value={form.phone}
                    maxLength={10}
                    onChange={(e) => setForm((f) => ({ ...f, phone: sanitizePhone(e.target.value) }))}
                    onPaste={(e) => {
                      e.preventDefault();
                      setForm((f) => ({ ...f, phone: sanitizePhone(e.clipboardData.getData('text')) }));
                    }}
                    placeholder="10-digit mobile number"
                    className="mt-1"
                  />
                  {form.phone !== '' && !isPhoneValid(form.phone) && (
                    <p className="text-xs text-destructive mt-1">Mobile number must contain exactly 10 digits.</p>
                  )}
                </div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v as any }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card p-4 space-y-4 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-foreground">Account access</div>
                  <div className="text-xs text-muted-foreground">Create a login account and send credentials securely.</div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="text-xs text-muted-foreground">Create login</div>
                  <Checkbox
                    checked={createLoginAccount}
                    onCheckedChange={(v) => {
                      const next = Boolean(v);
                      setCreateLoginAccount(next);
                      if (!next) {
                        setForm((f) => ({ ...f, email: '' }));
                        setEmailCheckStatus('idle');
                        setOtpCode('');
                        setOtpVerified(false);
                        setGeneratedPassword('');
                        setAddExpiresAt('');
                        setSendCredentialsEmail(true);
                      }
                    }}
                  />
                </div>
              </div>

              {createLoginAccount ? (
                <>
                  <Separator />
                  <div>
                    <Label>Email</Label>
                    <div className="relative mt-1">
                      <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => {
                          const v = e.target.value;
                          setForm((f) => ({ ...f, email: v }));
                          checkEmailAvailability(v);
                        }}
                        className="pr-9"
                        placeholder="member@example.com"
                        required
                        disabled={otpVerified}
                      />
                      {otpVerified ? (
                        <span className="absolute right-3 top-1/2 -translate-y-1/2">
                          <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-500" />
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 text-xs text-muted-foreground">
                      Status: <span className="font-medium text-foreground">
                        {emailCheckStatus === 'checking'
                          ? 'Checking…'
                          : emailCheckStatus === 'available'
                          ? 'Available'
                          : emailCheckStatus === 'taken'
                          ? 'Already registered'
                          : '—'}
                      </span>
                    </div>
                  </div>

                  {!otpVerified && (
                    <div className="rounded-lg border border-border bg-muted/20 p-3 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs text-muted-foreground">Email verification (OTP)</div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={sendOtp}
                          disabled={otpVerified || otpSending || otpCooldown > 0 || emailCheckStatus !== 'available'}
                        >
                          {otpSending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                          {otpCooldown > 0 ? `Resend in ${otpCooldown}s` : 'Send OTP'}
                        </Button>
                      </div>

                      {otpSent ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="sm:col-span-2">
                            <Label className="text-xs">OTP</Label>
                            <Input
                              value={otpCode}
                              onChange={(e) => {
                                setOtpCode(e.target.value);
                              }}
                              placeholder="Enter code"
                              className="mt-1 bg-background"
                              inputMode="numeric"
                            />
                          </div>
                          <div className="sm:col-span-1 flex items-end">
                            <Button
                              type="button"
                              className="w-full"
                              variant="secondary"
                              onClick={verifyOtp}
                              disabled={otpVerifying || !otpCode.trim() || emailCheckStatus !== 'available'}
                            >
                              {otpVerifying ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                              Verify
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs text-muted-foreground">
                          Enter email and click “Send OTP” to verify ownership.
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                      <div className="text-xs text-muted-foreground">
                        Password is generated by admin. Credentials can be emailed automatically.
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={generateStrongPassword}
                        disabled={!otpVerified}
                      >
                        Generate password
                      </Button>
                    </div>

                    <div className="sm:col-span-2">
                      <Label>Temporary password</Label>
                      <Input value={generatedPassword} readOnly placeholder="Generate password after OTP verification" className="mt-1 bg-background" />
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between gap-3 rounded-lg border border-border bg-muted/20 p-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-medium text-foreground">Send credentials email</div>
                        <div className="text-xs text-muted-foreground">Emails login link + password to the member.</div>
                      </div>
                      <Checkbox
                        checked={sendCredentialsEmail}
                        onCheckedChange={(v) => setSendCredentialsEmail(Boolean(v))}
                        disabled={!otpVerified}
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <Label>Access expiry (optional)</Label>
                      <Input
                        type="datetime-local"
                        value={addExpiresAt}
                        onChange={(e) => setAddExpiresAt(e.target.value)}
                        className="mt-1 bg-background"
                      />
                      <p className="text-xs text-muted-foreground mt-2">
                        After expiry, the member can’t access the dashboard until you extend it.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <div className="text-xs text-muted-foreground">
                  This member will be created without a login account. You can add an email later to link a login and manage expiry.
                </div>
              )}
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v as any }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {canAssignTrainer && (
              <div>
                <Label>Assign trainer (optional)</Label>
                <Select value={addTrainerId} onValueChange={(v) => setAddTrainerId(v as any)}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {trainers.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground mt-2">
                  You can change trainer assignment later from the “Assign trainer” action.
                </p>
              </div>
            )}
            </div>
            <DialogFooter>
              <div className="px-6 py-4 border-t border-border bg-muted/20 w-full flex items-center justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
                <Button type="submit" disabled={submitting || (form.phone !== '' && !isPhoneValid(form.phone))} className="gradient-primary border-0 text-primary-foreground">
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Add member'}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={viewOpen} onOpenChange={(v) => { setViewOpen(v); if (!v) setSelected(null); }}>
        <DialogContent className="sm:max-w-2xl max-h-[85vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Member profile</DialogTitle>
          </DialogHeader>
          {selected && (
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              <div className="flex items-center gap-4 rounded-xl border border-border bg-muted/20 p-4">
                <Avatar className="h-14 w-14 border border-border">
                  <AvatarImage src={selected.profile_image_url || ''} alt={selected.name ? `${selected.name} avatar` : 'Member avatar'} />
                  <AvatarFallback className="text-sm font-semibold">
                    {(selected.name || selected.email || 'M').trim().slice(0, 1).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="font-display text-lg font-semibold text-foreground truncate">{selected.name}</div>
                  <div className="text-sm text-muted-foreground truncate">{selected.email ?? '—'}</div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge variant={(selected.status || 'active') === 'active' ? 'default' : 'secondary'} className={(selected.status || 'active') === 'active' ? 'gradient-primary border-0 text-primary-foreground' : ''}>
                      {selected.status || 'active'}
                    </Badge>
                    {selected.trainer_name ? <Badge variant="outline">Trainer: {selected.trainer_name}</Badge> : <Badge variant="secondary">Unassigned</Badge>}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 text-sm">
                <div className="rounded-lg border border-border bg-background p-3">
                  <div className="text-xs text-muted-foreground">Member ID</div>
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
                  <div className="text-xs text-muted-foreground">Assigned trainer</div>
                  <div className="font-medium text-foreground mt-1">{selected.trainer_name ?? 'Unassigned'}</div>
                  {selected.trainer_email ? (
                    <div className="text-xs text-muted-foreground mt-1 break-all">{selected.trainer_email}</div>
                  ) : null}
                </div>
                <div className="rounded-lg border border-border bg-background p-3 sm:col-span-2">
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
            <Button variant="outline" onClick={() => setViewOpen(false)}>Close</Button>
            {selected && (
              <>
                <Button variant="outline" onClick={() => copyMemberInfo(selected)}>
                  <Copy className="w-4 h-4 mr-2" /> Copy
                </Button>
                <Button variant="outline" onClick={() => {
                  const next = (selected.status || 'active') === 'active' ? 'inactive' : 'active';
                  setEditing(selected);
                  setForm({ name: selected.name, email: selected.email ?? '', phone: selected.phone ?? '', status: next as any });
                  setEditOpen(true);
                  setViewOpen(false);
                }}>
                  {(selected.status || 'active') === 'active' ? <><UserX className="w-4 h-4 mr-2" /> Deactivate</> : <><UserCheck className="w-4 h-4 mr-2" /> Activate</>}
                </Button>
                {canAssignTrainer && (
                  <Button variant="outline" onClick={() => { setViewOpen(false); openAssign(selected); }}>
                    <UserRoundCog className="w-4 h-4 mr-2" /> Assign trainer
                  </Button>
                )}
                <Button className="gradient-primary border-0 text-primary-foreground" onClick={() => { openEdit(selected); setViewOpen(false); }}>
                  <Edit className="w-4 h-4 mr-2" /> Edit
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={(v) => { setAssignOpen(v); if (!v) setSelected(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign trainer</DialogTitle></DialogHeader>
          {selected && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Assign a trainer to <span className="font-medium text-foreground">{selected.name}</span>.
              </p>
              <div>
                <Label>Trainer</Label>
                <Select value={assignTrainerId} onValueChange={(v) => setAssignTrainerId(v as any)}>
                  <SelectTrigger className="mt-1 bg-background"><SelectValue placeholder="Select trainer" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {trainerOptions.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {trainerOptions.length === 0 && (
                  <p className="text-xs text-muted-foreground mt-2">
                    No assigned trainers found yet. Add trainers first from the Trainers page.
                  </p>
                )}
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignOpen(false)} disabled={submitting}>Cancel</Button>
            <Button onClick={assignTrainer} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={(v) => { setEditOpen(v); if (!v) setEditing(null); }}>
        <DialogContent className="sm:max-w-xl max-h-[85vh] p-0 overflow-hidden flex flex-col">
          <DialogHeader className="px-6 pt-6 pb-4 border-b border-border shrink-0">
            <DialogTitle>Edit member</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleEdit} className="flex-1 min-h-0 flex flex-col">
            <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Label>Name</Label>
                  <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required className="mt-1" />
                </div>
                <div>
                  <Label>Email (optional)</Label>
                  <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} className="mt-1" />
                </div>
                <div>
                  <Label>Phone (optional)</Label>
                  <Input
                    inputMode="numeric"
                    value={form.phone}
                    maxLength={10}
                    onChange={(e) => setForm((f) => ({ ...f, phone: sanitizePhone(e.target.value) }))}
                    onPaste={(e) => {
                      e.preventDefault();
                      setForm((f) => ({ ...f, phone: sanitizePhone(e.clipboardData.getData('text')) }));
                    }}
                    placeholder="10-digit mobile number"
                    className="mt-1"
                  />
                  {form.phone !== '' && !isPhoneValid(form.phone) && (
                    <p className="text-xs text-destructive mt-1">Mobile number must contain exactly 10 digits.</p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm((f) => ({ ...f, status: v as any }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">Active</SelectItem>
                      <SelectItem value="inactive">Inactive</SelectItem>
                      <SelectItem value="cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="sm:col-span-2">
                  <Label>Access expiry (optional)</Label>
                  <Input
                    type="datetime-local"
                    value={editExpiresAt}
                    onChange={(e) => setEditExpiresAt(e.target.value)}
                    className="mt-1 bg-background"
                    disabled={!form.email?.trim()}
                  />
                  <p className="text-xs text-muted-foreground mt-2">
                    {form.email?.trim()
                      ? 'After expiry, member access is blocked until you extend the expiry.'
                      : 'Add an email to link this member to a login account and manage access expiry.'}
                  </p>
                </div>
                {editing?.trainer_name ? (
                  <div className="sm:col-span-2 rounded-lg border border-border bg-muted/20 p-3 text-sm text-muted-foreground">
                    Trainer assignment is managed from <span className="font-medium text-foreground">Actions → Assign trainer</span>.
                  </div>
                ) : null}
              </div>
            </div>
            <DialogFooter className="shrink-0 border-t border-border bg-muted/20 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={submitting || (form.phone !== '' && !isPhoneValid(form.phone))} className="gradient-primary border-0 text-primary-foreground">
                {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Save changes'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteId} onOpenChange={() => !submitting && setDeleteId(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Remove member</DialogTitle></DialogHeader>
          <p className="text-muted-foreground text-sm">Are you sure? This cannot be undone.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)} disabled={submitting}>Cancel</Button>
            <Button variant="destructive" onClick={() => deleteId && handleDelete(deleteId)} disabled={submitting}>
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
