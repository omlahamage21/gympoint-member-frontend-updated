import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Star,
  Phone,
  Mail,
  Clock,
  Award,
  MessageSquare,
  Calendar,
  Dumbbell,
  Loader2,
  RefreshCw,
  UserX,
} from 'lucide-react';
import { aiService, gymScheduleService, type GymWeeklySchedule } from '@/services/endpoints';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────

type TrainerData = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  profile_image_url: string | null;
};

type ScheduleSlot = { day: string; time: string; type: string };

type PlanData = {
  goal: string | null;
  preferences: string | null;
  generated_at: string | null;
};

// ── Helpers ───────────────────────────────────────────────────────────────────

/** First two initials from a name, uppercase */
function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase();
}

/** "06:30" → "6:30 AM", "14:00" → "2:00 PM" */
function fmtTime(t: string): string {
  const [hStr, mStr = '00'] = t.split(':');
  let h = parseInt(hStr, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${mStr} ${ampm}`;
}

const WEEK_DAY_KEYS: Array<keyof GymWeeklySchedule> = [
  'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun',
];
const WEEK_DAY_LABELS: Record<keyof GymWeeklySchedule, string> = {
  mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday',
  thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday',
};

function buildSchedule(weekly: GymWeeklySchedule): ScheduleSlot[] {
  return WEEK_DAY_KEYS.reduce<ScheduleSlot[]>((acc, key) => {
    const day = weekly[key];
    if (!day || day.closed) return acc;
    const open = day.open ?? '06:00';
    const close = day.close ?? '21:00';
    acc.push({
      day: WEEK_DAY_LABELS[key],
      time: `${fmtTime(open)} - ${fmtTime(close)}`,
      type: 'Personal Training',
    });
    return acc;
  }, []);
}

/** Notes derived from plan metadata — shown in the "Trainer Notes" section */
function buildNotes(
  plan: PlanData | null,
  trainerInitials: string,
): Array<{ text: string; time: string; avatar: string }> {
  if (!plan?.goal) return [];

  const genAt = plan.generated_at
    ? new Date(plan.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })
    : 'Recently';

  const notes = [
    {
      text: `Your AI fitness plan is focused on: "${plan.goal}". Stick to the program for best results.`,
      time: genAt,
      avatar: trainerInitials,
    },
    {
      text: 'Follow your meal plan daily and stay hydrated. Consistency is the key to lasting progress.',
      time: 'Ongoing',
      avatar: trainerInitials,
    },
    {
      text: 'Mark each workout exercise complete as you finish it. Track your progress every session.',
      time: 'Reminder',
      avatar: trainerInitials,
    },
  ];

  if (plan.preferences) {
    notes.splice(1, 0, {
      text: `Training preferences noted: ${plan.preferences}.`,
      time: genAt,
      avatar: trainerInitials,
    });
  }

  return notes.slice(0, 3);
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MyTrainer() {
  const [loading, setLoading] = useState(true);
  const [trainer, setTrainer] = useState<TrainerData | null>(null);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([]);
  const [plan, setPlan] = useState<PlanData | null>(null);
  const [noTrainer, setNoTrainer] = useState(false);

  const load = async () => {
    setLoading(true);
    setNoTrainer(false);

    const [planResult, scheduleResult] = await Promise.allSettled([
      aiService.getMyPlan(),
      gymScheduleService.get(),
    ]);

    // ── Trainer + plan from /ai/my-plan ──────────────────────────────────────
    if (planResult.status === 'fulfilled') {
      const { trainer: t, plan: p } = planResult.value.data;
      if (t) {
        setTrainer(t);
      } else {
        setNoTrainer(true);
      }
      if (p) {
        setPlan({ goal: p.goal, preferences: p.preferences, generated_at: p.generated_at });
      }
    } else {
      const status = (planResult.reason as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 402) {
        setNoTrainer(true);
      } else {
        toast.error('Failed to load trainer information');
      }
    }

    // ── Gym schedule from /gym/schedule ──────────────────────────────────────
    if (scheduleResult.status === 'fulfilled') {
      const weekly = scheduleResult.value.data?.schedule?.weekly;
      if (weekly) setSchedule(buildSchedule(weekly));
    }
    // Schedule failure is non-fatal — the rest still renders

    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  // Derived display values
  const avatarText = trainer ? initials(trainer.name) : '?';
  const notes = buildNotes(plan, avatarText);

  // Trainer stats from real data
  const stats = [
    {
      label: 'Training Goal',
      value: plan?.goal
        ? plan.goal.length > 14
          ? plan.goal.slice(0, 12) + '…'
          : plan.goal
        : '—',
    },
    {
      label: 'Schedule Days',
      value: schedule.length > 0 ? `${schedule.length} days/wk` : '—',
    },
    {
      label: 'Plan Created',
      value: plan?.generated_at
        ? new Date(plan.generated_at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
        : '—',
    },
    {
      label: 'Status',
      value: 'Active',
    },
  ];

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <DashboardLayout>
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold text-foreground">My Trainer</h2>
          <p className="text-muted-foreground text-sm">Your personal trainer details and schedule</p>
        </div>
        <div className="flex items-center gap-2 text-muted-foreground py-12">
          <Loader2 className="w-5 h-5 animate-spin" /> Loading trainer information…
        </div>
      </DashboardLayout>
    );
  }

  // ── No trainer assigned ───────────────────────────────────────────────────
  if (noTrainer) {
    return (
      <DashboardLayout>
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold text-foreground">My Trainer</h2>
          <p className="text-muted-foreground text-sm">Your personal trainer details and schedule</p>
        </div>
        <div className="flex flex-col items-center gap-4 py-20 text-center">
          <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
            <UserX className="w-8 h-8 text-primary-foreground" />
          </div>
          <p className="text-foreground font-medium text-lg">No trainer assigned yet</p>
          <p className="text-sm text-muted-foreground max-w-xs">
            Contact your gym admin to get a trainer assigned to your profile.
          </p>
          <Button variant="outline" size="sm" onClick={load}>
            <RefreshCw className="w-4 h-4 mr-2" /> Refresh
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  // ── Main view — identical layout to original ──────────────────────────────
  return (
    <DashboardLayout>
      <div className="mb-6">
        <h2 className="font-display text-2xl font-bold text-foreground">My Trainer</h2>
        <p className="text-muted-foreground text-sm">Your personal trainer details and schedule</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* ── Trainer profile card ── */}
        <div className="bg-card border border-border rounded-xl shadow-card overflow-hidden">
          <div className="gradient-hero p-6 text-center">
            {/* Avatar: real profile image or initials */}
            {trainer?.profile_image_url ? (
              <img
                src={trainer.profile_image_url}
                alt={trainer?.name}
                className="w-20 h-20 rounded-full object-cover mx-auto mb-3 shadow-neon border-2 border-white/20"
              />
            ) : (
              <div className="w-20 h-20 rounded-full gradient-primary flex items-center justify-center text-primary-foreground text-2xl font-bold font-display mx-auto mb-3 shadow-neon">
                {avatarText}
              </div>
            )}
            <h3 className="font-display text-xl font-bold text-white">{trainer?.name}</h3>
            <p className="text-white/60 text-sm">Personal Trainer</p>
            <div className="flex items-center justify-center gap-1 mt-2">
              <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
              <span className="text-white font-semibold text-sm">Verified</span>
              <span className="text-white/50 text-xs">(GymPoint trainer)</span>
            </div>
          </div>

          <div className="p-5 space-y-4">
            {/* Bio derived from goal */}
            <p className="text-sm text-muted-foreground">
              {plan?.goal
                ? `Your training is focused on: ${plan.goal}.${plan.preferences ? ` Preferences: ${plan.preferences}.` : ''}`
                : 'Your trainer is here to guide your fitness journey and help you reach your goals.'}
            </p>

            {/* Stats grid — real data */}
            <div className="grid grid-cols-2 gap-2">
              {stats.map((s) => (
                <div key={s.label} className="bg-accent/30 rounded-lg p-3 text-center">
                  <p className="text-lg font-display font-bold text-foreground">{s.value}</p>
                  <p className="text-[10px] text-muted-foreground">{s.label}</p>
                </div>
              ))}
            </div>

            {/* Contact — real data only, omit fields that are null */}
            <div className="space-y-2">
              {trainer?.phone && (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Phone className="w-4 h-4 text-primary" />
                  {trainer.phone}
                </div>
              )}
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Mail className="w-4 h-4 text-primary" />
                <span className="truncate">{trainer?.email}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Award className="w-4 h-4 text-primary" />
                GymPoint certified trainer
              </div>
            </div>

            {/* Goal-derived badges */}
            <div className="flex flex-wrap gap-1.5">
              <Badge variant="secondary" className="text-xs">Personal Training</Badge>
              {plan?.goal?.toLowerCase().includes('strength') && (
                <Badge variant="secondary" className="text-xs">Strength</Badge>
              )}
              {plan?.goal?.toLowerCase().includes('weight') && (
                <Badge variant="secondary" className="text-xs">Weight Loss</Badge>
              )}
              {plan?.goal?.toLowerCase().includes('muscle') && (
                <Badge variant="secondary" className="text-xs">Muscle Gain</Badge>
              )}
              {plan?.goal?.toLowerCase().includes('cardio') && (
                <Badge variant="secondary" className="text-xs">Cardio</Badge>
              )}
              {plan?.goal && (
                <Badge variant="secondary" className="text-xs">AI Plan</Badge>
              )}
            </div>

            {/* Message button — opens mailto with trainer's real email */}
            <Button
              className="w-full gradient-primary border-0 text-primary-foreground"
              onClick={() => {
                if (trainer?.email) {
                  window.open(
                    `mailto:${trainer.email}?subject=Training%20Query`,
                    '_blank',
                  );
                } else {
                  toast.info('No trainer email available');
                }
              }}
            >
              <MessageSquare className="w-4 h-4 mr-2" /> Message Trainer
            </Button>
          </div>
        </div>

        {/* ── Right column: schedule + notes ── */}
        <div className="lg:col-span-2 space-y-6">
          {/* Training Schedule — from gym schedule API */}
          <div className="bg-card border border-border rounded-xl p-6 shadow-card">
            <h3 className="font-display text-lg font-semibold text-foreground mb-4">
              <Calendar className="w-5 h-5 inline mr-2 text-primary" />
              Training Schedule
            </h3>
            {schedule.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No gym schedule configured yet. Ask your gym admin to set training hours.
              </p>
            ) : (
              <div className="space-y-3">
                {schedule.map((s, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-4 rounded-xl bg-accent/20 border border-border"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
                        <Dumbbell className="w-5 h-5 text-primary-foreground" />
                      </div>
                      <div>
                        <p className="font-medium text-foreground text-sm">{s.day}</p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {s.time}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary">{s.type}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Trainer Notes — derived from plan data */}
          <div className="bg-card border border-border rounded-xl p-6 shadow-card">
            <h3 className="font-display text-lg font-semibold text-foreground mb-4">
              <MessageSquare className="w-5 h-5 inline mr-2 text-primary" />
              Trainer Notes
            </h3>
            {notes.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-6">
                No notes yet. Notes will appear once an AI plan is generated for your profile.
              </p>
            ) : (
              <div className="space-y-3">
                {notes.map((msg, i) => (
                  <div key={i} className="flex gap-3 p-3 rounded-lg bg-background">
                    <div className="w-8 h-8 rounded-full gradient-primary flex items-center justify-center text-primary-foreground text-xs font-bold shrink-0">
                      {msg.avatar}
                    </div>
                    <div>
                      <p className="text-sm text-foreground">{msg.text}</p>
                      <p className="text-xs text-muted-foreground mt-1">{msg.time}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
