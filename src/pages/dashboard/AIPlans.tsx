import { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Brain, RefreshCw, Download, Loader2, AlertCircle, ChevronDown, ChevronUp,
  Flame, Clock, Dumbbell, Zap, Heart, Wind, Sparkles, Target, Trophy,
  User, Activity, History, Calendar, Play, Info,
} from 'lucide-react';
import { memberService, aiService, type AIPlanResponse, type StructuredPlan, type WorkoutDay, type FitnessProfile } from '@/services/endpoints';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { exportToPdf } from '@/lib/exportUtils';
import FitnessProfileForm from '@/components/ai/FitnessProfileForm';

// ── Types ─────────────────────────────────────────────────────────────────────
type MemberListItem = { id: string; name: string; email?: string | null };
const MONGO_ID_RE = /^[a-fA-F0-9]{24}$/;
const isValidId = (id: string) => MONGO_ID_RE.test(id.trim());

const DIFFICULTY_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  Beginner:     { bg: 'bg-emerald-50',  text: 'text-emerald-700',  dot: 'bg-emerald-500' },
  Moderate:     { bg: 'bg-sky-50',      text: 'text-sky-700',      dot: 'bg-sky-500' },
  Intermediate: { bg: 'bg-amber-50',    text: 'text-amber-700',    dot: 'bg-amber-500' },
  Challenging:  { bg: 'bg-orange-50',   text: 'text-orange-700',   dot: 'bg-orange-500' },
  Advanced:     { bg: 'bg-rose-50',     text: 'text-rose-700',     dot: 'bg-rose-500' },
};

const DAY_ACCENT_COLORS = [
  { ring: 'ring-violet-200',  iconBg: 'bg-violet-100',  iconText: 'text-violet-700'  },
  { ring: 'ring-blue-200',    iconBg: 'bg-blue-100',    iconText: 'text-blue-700'    },
  { ring: 'ring-emerald-200', iconBg: 'bg-emerald-100', iconText: 'text-emerald-700' },
  { ring: 'ring-amber-200',   iconBg: 'bg-amber-100',   iconText: 'text-amber-700'   },
  { ring: 'ring-rose-200',    iconBg: 'bg-rose-100',    iconText: 'text-rose-700'    },
  { ring: 'ring-indigo-200',  iconBg: 'bg-indigo-100',  iconText: 'text-indigo-700'  },
  { ring: 'ring-teal-200',    iconBg: 'bg-teal-100',    iconText: 'text-teal-700'    },
];

const MUSCLE_CHIP_COLORS = [
  'bg-violet-50 text-violet-700 border border-violet-100',
  'bg-blue-50 text-blue-700 border border-blue-100',
  'bg-emerald-50 text-emerald-700 border border-emerald-100',
  'bg-amber-50 text-amber-700 border border-amber-100',
  'bg-rose-50 text-rose-700 border border-rose-100',
  'bg-teal-50 text-teal-700 border border-teal-100',
  'bg-indigo-50 text-indigo-700 border border-indigo-100',
];

// ── Stat Square Card ─────────────────────────────────────────────────────────
function StatCard({ icon, value, label, iconBg }: {
  icon: React.ReactNode; value: string | number; label: string; iconBg: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 bg-white border border-[#E5E7EB] rounded-[18px] p-4 shadow-sm min-w-[90px] aspect-square">
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>{icon}</span>
      <p className="text-lg font-bold text-[#111827] leading-none">{value}</p>
      <p className="text-[11px] text-[#6B7280] font-medium leading-none">{label}</p>
    </div>
  );
}

// ── Difficulty Chip ───────────────────────────────────────────────────────────
function DifficultyChip({ difficulty }: { difficulty: string }) {
  const s = DIFFICULTY_STYLES[difficulty] || DIFFICULTY_STYLES.Moderate;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${s.bg} ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {difficulty}
    </span>
  );
}

// ── Muscle Pill ───────────────────────────────────────────────────────────────
function MusclePill({ label, colorIdx }: { label: string; colorIdx: number }) {
  const c = MUSCLE_CHIP_COLORS[colorIdx % MUSCLE_CHIP_COLORS.length];
  return (
    <span className={`inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full ${c}`}>
      {label}
    </span>
  );
}

// ── Exercise Card (inside expanded day) ──────────────────────────────────────
function ExerciseCard({ ex, index }: { ex: { name: string; sets: number; reps: string; rest_seconds: number; tips?: string; technique?: string; target_muscle?: string }, index: number }) {
  const iconBg = MUSCLE_CHIP_COLORS[index % MUSCLE_CHIP_COLORS.length];
  return (
    <div className="group bg-white border border-[#E5E7EB] rounded-[18px] p-4 hover:border-[#10B981]/40 hover:shadow-md transition-all duration-200">
      <div className="flex items-start gap-3">
        {/* Index badge — fixed size */}
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 font-bold text-sm ${iconBg}`}>
          {index + 1}
        </div>
        <div className="flex-1 min-w-0">
          {/* Name row: name on left, sets×reps badge on right — name wraps, badge never overlaps */}
          <div className="flex items-start justify-between gap-3 mb-2">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-[#111827] text-sm leading-snug break-words">{ex.name}</p>
              {ex.technique && (
                <span className="text-[11px] text-[#6B7280] bg-[#F3F4F6] rounded px-1.5 py-0.5 mt-1 inline-block">{ex.technique}</span>
              )}
            </div>
            {/* Badges — shrink-0 so they stay compact */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="text-xs font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-2.5 py-1.5 whitespace-nowrap">
                {ex.sets}×{ex.reps}
              </span>
              <span className="text-xs text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-2 py-1.5 hidden sm:flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3 h-3 shrink-0" />{ex.rest_seconds}s
              </span>
            </div>
          </div>
          {ex.tips && (
            <p className="text-xs text-[#6B7280] flex items-start gap-1.5 leading-relaxed bg-[#FFFBEB] border border-amber-100 rounded-lg px-2.5 py-1.5">
              <span className="shrink-0 text-base leading-none">💡</span>{ex.tips}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Day Card ──────────────────────────────────────────────────────────────────
function DayCard({ day, index, isExpanded, onToggle }: {
  day: WorkoutDay; index: number; isExpanded: boolean; onToggle: () => void;
}) {
  const accent = DAY_ACCENT_COLORS[index % DAY_ACCENT_COLORS.length];
  const dayAbbrev = day.day.slice(0, 3).toUpperCase();
  const caloriesPct = Math.min(100, Math.round((day.estimated_calories / 600) * 100));
  // Parse muscle groups from focus text
  const focusParts = day.focus.split(/[,\/·]/).map((s) => s.trim()).filter(Boolean);
  const focusTitle = focusParts[0] || day.focus;
  const muscleGroups = focusParts.slice(1);

  return (
    <div
      className={`bg-white border rounded-[20px] overflow-hidden transition-all duration-300 ${
        isExpanded
          ? 'border-[#10B981]/30 shadow-[0_8px_32px_-4px_rgba(16,185,129,0.12)] ring-1 ring-[#10B981]/10'
          : 'border-[#E5E7EB] shadow-[0_2px_12px_-2px_rgba(17,24,39,0.06)] hover:shadow-[0_8px_28px_-4px_rgba(17,24,39,0.12)] hover:border-[#D1D5DB] hover:-translate-y-0.5'
      } `}
      style={{ transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease' }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 focus-visible:ring-offset-2"
      >
        <div className="p-5 pb-4">
          {/* Top row: Day badge + Day name + Difficulty */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-12 h-12 rounded-[14px] flex flex-col items-center justify-center shrink-0 ${accent.iconBg}`}>
                <span className={`text-[11px] font-extrabold leading-none ${accent.iconText}`}>{dayAbbrev}</span>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#111827] text-[15px] leading-snug">{day.day}</p>
                <p className="text-sm text-[#6B7280] truncate mt-0.5">{focusTitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 pt-0.5">
              <DifficultyChip difficulty={day.difficulty} />
              <div className={`w-7 h-7 rounded-lg border border-[#E5E7EB] flex items-center justify-center transition-transform duration-200 ${isExpanded ? 'bg-[#F0FDF4] border-[#10B981]/30' : 'bg-[#F9FAFB]'}`}>
                {isExpanded
                  ? <ChevronUp className="w-3.5 h-3.5 text-[#10B981]" />
                  : <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />}
              </div>
            </div>
          </div>

          {/* Muscle group pills */}
          {muscleGroups.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {muscleGroups.map((m, i) => <MusclePill key={i} label={m} colorIdx={i + index} />)}
            </div>
          )}

          {/* Workout summary stats */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Flame className="w-3.5 h-3.5 text-orange-500 shrink-0" />
              <span className="font-semibold text-[#111827]">{day.estimated_calories}</span> kcal
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Clock className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span className="font-semibold text-[#111827]">{day.duration_minutes}</span> mins
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Dumbbell className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
              <span className="font-semibold text-[#111827]">{day.exercises?.length || 0}</span> exercises
            </div>
            {day.cardio && (
              <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
                <Heart className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span className="font-semibold text-[#111827]">Cardio</span>
              </div>
            )}
          </div>

          {/* Compact inline completion badge – no full-width bar */}
          <div className="mt-3 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              {caloriesPct}% intensity
            </span>
          </div>

          {/* Bottom action row */}
          <div className="mt-4 flex items-center gap-2">
            <button className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-xl py-2 hover:bg-[#DCFCE7] transition-colors duration-150">
              <Play className="w-3 h-3 fill-[#10B981]" />View Workout
            </button>
            <button
              onClick={(e) => { e.stopPropagation(); onToggle(); }}
              className="flex items-center justify-center gap-1 text-xs font-semibold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3 py-2 hover:bg-[#F3F4F6] transition-colors duration-150"
            >
              {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              {isExpanded ? 'Collapse' : 'Expand'}
            </button>
          </div>
        </div>
      </button>

      {/* Expandable content */}
      {isExpanded && (
        <div className="border-t border-[#F3F4F6] bg-[#FAFAFA] px-5 py-5 space-y-5">
          {/* Warm-up */}
          {day.warm_up?.length > 0 && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />Warm-Up
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {day.warm_up.map((w, i) => (
                  <span key={i} className="text-xs bg-rose-50 text-rose-700 border border-rose-100 rounded-full px-3 py-1">{w}</span>
                ))}
              </div>
            </div>
          )}

          {/* Exercises */}
          {day.exercises?.length > 0 && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-3 flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5 text-[#10B981]" />Main Workout
              </h4>
              <div className="grid gap-2.5">
                {day.exercises.map((ex, i) => <ExerciseCard key={i} ex={ex} index={i} />)}
              </div>
            </div>
          )}

          {/* Cardio */}
          {day.cardio && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-teal-500" />Cardio
              </h4>
              <p className="text-sm text-[#111827] bg-teal-50 border border-teal-100 rounded-[14px] px-4 py-3 leading-relaxed">{day.cardio}</p>
            </div>
          )}

          {/* Cool-down */}
          {(day.cool_down?.length > 0 || day.stretching?.length > 0) && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-blue-400" />Cool-Down & Stretching
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {[...(day.cool_down || []), ...(day.stretching || [])].map((c, i) => (
                  <span key={i} className="text-xs bg-blue-50 text-blue-700 border border-blue-100 rounded-full px-3 py-1">{c}</span>
                ))}
              </div>
            </div>
          )}

          {/* Motivation + Recovery */}
          <div className="grid sm:grid-cols-2 gap-3">
            {day.motivation && (
              <div className="bg-gradient-to-br from-[#F0FDF4] to-[#ECFDF5] border border-[#A7F3D0] rounded-[18px] p-4">
                <p className="text-[11px] font-bold text-[#10B981] mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                  <Sparkles className="w-3.5 h-3.5" />Motivation
                </p>
                <p className="text-sm text-[#111827] italic leading-relaxed">"{day.motivation}"</p>
              </div>
            )}
            {day.recovery_tips && (
              <div className="bg-white border border-[#E5E7EB] rounded-[18px] p-4">
                <p className="text-[11px] font-bold text-[#6B7280] mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                  <Zap className="w-3.5 h-3.5 text-amber-500" />Recovery Tips
                </p>
                <p className="text-sm text-[#6B7280] leading-relaxed">{day.recovery_tips}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Trainer-assigned banner (member only) ────────────────────────────────────
function TrainerBanner({ trainerName }: { trainerName: string }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/40">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" aria-hidden="true" />
      <p className="text-sm text-blue-700 dark:text-blue-300">
        Workout plan assigned by your trainer
        {trainerName ? <strong> ({trainerName})</strong> : ''}.{' '}
        AI plan generation is unavailable while you are assigned to a trainer.
      </p>
    </div>
  );
}

// ── Generating Overlay ────────────────────────────────────────────────────────
function GeneratingOverlay() {
  const [msgIndex, setMsgIndex] = useState(0);
  const messages = [
    'Analysing member profile…',
    'Calculating BMI and fitness metrics…',
    'Designing optimal workout split…',
    'Selecting exercises for your goals…',
    'Calibrating sets, reps & rest times…',
    'Adding warm-up and cool-down routines…',
    'Programming cardio intervals…',
    'Finalising your 7-day program…',
  ];
  useEffect(() => {
    const t = setInterval(() => setMsgIndex((i) => (i + 1) % messages.length), 1800);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center gap-6">
      <div className="w-20 h-20 rounded-[22px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
        <Brain className="w-10 h-10 text-white animate-pulse" />
      </div>
      <div className="text-center space-y-2">
        <h3 className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>AI Personal Trainer</h3>
        <p className="text-[#6B7280] text-sm max-w-xs">{messages[msgIndex]}</p>
      </div>
      <div className="flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="w-2 h-2 rounded-full bg-[#10B981] animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function AIPlans() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isMember = user?.role === 'member';

  // ── Shared state ─────────────────────────────────────────────────────────
  const [planData, setPlanData]             = useState<AIPlanResponse | null>(null);
  const [history, setHistory]               = useState<Array<{ plan_id: string; split_name: string; goal: string | null; generated_at: string | null }>>([]);
  const [loadingPlan, setLoadingPlan]       = useState(false);
  const [generating, setGenerating]         = useState(false);
  const [expandedDays, setExpandedDays]     = useState<Set<number>>(new Set([0]));
  const [showProfile, setShowProfile]       = useState(false);
  const [showHistory, setShowHistory]       = useState(false);
  const [fitnessProfile, setFitnessProfile] = useState<FitnessProfile>({});
  const planRef = useRef<HTMLDivElement>(null);

  // ── Member-only state ─────────────────────────────────────────────────────
  const [memberName, setMemberName]   = useState<string | null>(null);
  const [memberId, setMemberId]       = useState<string | null>(null);
  const [trainerName, setTrainerName] = useState<string | null>(null);
  const hasTrainer = trainerName !== null;

  // ── Admin/Trainer-only state ──────────────────────────────────────────────
  const [members, setMembers]               = useState<MemberListItem[]>([]);
  const [selectedId, setSelectedId]         = useState('');
  const [loadingMembers, setLoadingMembers] = useState(!isMember);

  // ── Member branch: load own plan via getMyPlan ───────────────────────────
  const loadMemberPlan = useCallback(async () => {
    setLoadingPlan(true);
    setPlanData(null);
    try {
      const res = await aiService.getMyPlan();
      const { member, trainer, plan } = res.data ?? {};
      if (member) { setMemberId(member.id); setMemberName(member.name); }
      setTrainerName(trainer?.name ?? null);
      if (plan?.fitness_data) setFitnessProfile(plan.fitness_data);
      setPlanData(plan as unknown as AIPlanResponse ?? null);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 404 && status !== 402) toast.error('Failed to load plan');
    } finally { setLoadingPlan(false); }
  }, []);

  // ── Admin/Trainer branch: member list → getMemberPlan ────────────────────
  useEffect(() => {
    if (isMember) { loadMemberPlan(); return; }
    memberService.list()
      .then((res) => {
        const list = ((res.data as MemberListItem[]) ?? []).map((m) => ({
          id: String(m.id), name: m.name ?? '(no name)', email: m.email ?? null,
        }));
        setMembers(list);
        const urlId = searchParams.get('member')?.trim() ?? '';
        if (urlId && list.some((m) => m.id === urlId)) setSelectedId(urlId);
        else if (list.length > 0) setSelectedId(list[0].id);
      })
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoadingMembers(false));
  }, [isMember, loadMemberPlan, searchParams]);

  const loadPlan = useCallback(async (mid: string) => {
    if (!isValidId(mid)) return;
    setLoadingPlan(true);
    setPlanData(null);
    try {
      const res = await aiService.getMemberPlan(mid);
      setPlanData(res.data ?? null);
      const prof = res.data?.fitness_data;
      if (prof) setFitnessProfile(prof);
    } catch { setPlanData(null); }
    finally { setLoadingPlan(false); }
  }, []);

  const loadHistory = useCallback(async (mid: string) => {
    if (!isValidId(mid)) return;
    try {
      const res = await aiService.getPlanHistory(mid);
      setHistory(res.data ?? []);
    } catch { setHistory([]); }
  }, []);

  useEffect(() => {
    if (isMember) return;
    if (isValidId(selectedId)) { loadPlan(selectedId); loadHistory(selectedId); }
    else { setPlanData(null); setHistory([]); }
  }, [isMember, selectedId, loadPlan, loadHistory]);

  // ── Generate ─────────────────────────────────────────────────────────────
  const handleGenerate = async () => {
    if (isMember) {
      if (hasTrainer) return; // guard
      if (!memberId) { toast.error('Member ID not found. Please refresh.'); return; }
      setGenerating(true);
      try {
        const res = await aiService.generatePlan({ member_id: memberId, fitness_profile: fitnessProfile });
        setPlanData(res.data ?? null);
        setExpandedDays(new Set([0]));
        toast.success('AI plan generated!', { description: `Split: ${res.data?.plan_structured?.split_name || 'Custom'}` });
        setTimeout(() => planRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
      } catch (err: unknown) {
        const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Unknown error';
        toast.error('Failed to generate plan', { description: detail });
      } finally { setGenerating(false); }
      return;
    }
    // Admin/Trainer path
    if (!isValidId(selectedId)) { toast.error('Select a member first.'); return; }
    setGenerating(true);
    try {
      const res = await aiService.generatePlan({ member_id: selectedId.trim(), fitness_profile: fitnessProfile });
      setPlanData(res.data ?? null);
      setExpandedDays(new Set([0]));
      await loadHistory(selectedId);
      toast.success('AI plan generated!', { description: `Split: ${res.data?.plan_structured?.split_name || 'Custom'}` });
      setTimeout(() => planRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Unknown error';
      toast.error('Failed to generate plan', { description: detail });
    } finally { setGenerating(false); }
  };

  // ── Export ────────────────────────────────────────────────────────────────
  const handleExport = () => {
    if (!planData?.plan_structured) { toast.error('No plan to export.'); return; }
    const displayName = isMember
      ? (memberName || 'Me')
      : (members.find((m) => m.id === selectedId)?.name ?? 'Member');
    const rows = planData.plan_structured.days.flatMap((d) => [
      { day: d.day, section: 'Focus', detail: d.focus },
      ...(d.exercises || []).map((e) => ({
        day: d.day, section: e.name, detail: `${e.sets}×${e.reps} | ${e.rest_seconds}s rest | ${e.tips}`,
      })),
      { day: d.day, section: 'Cardio', detail: d.cardio || 'None' },
      { day: d.day, section: 'Recovery', detail: d.recovery_tips || '' },
    ]);
    exportToPdf(rows, [
      { header: 'Day', key: 'day' },
      { header: 'Section', key: 'section' },
      { header: 'Details', key: 'detail' },
    ], {
      title: `AI Personal Training Plan — ${planData.plan_structured.split_name}`,
      subtitle: `Member: ${displayName} • Goal: ${planData.goal || 'General Fitness'}`,
      generatedAt: planData.generated_at ? new Date(planData.generated_at) : new Date(),
      footer: `GymPoint AI Personal Trainer — ${displayName}`,
    }, `AI_Plan_${displayName.replace(/\s+/g, '_')}`);
    toast.success('PDF exported!');
  };

  // ── Derived values ────────────────────────────────────────────────────────
  const structured: StructuredPlan | null = planData?.plan_structured ?? null;
  const selectedMember = isMember
    ? (memberName ? { name: memberName } : null)
    : members.find((m) => m.id === selectedId);
  const hasPlan     = !loadingPlan && !!structured;
  const canGenerate = isMember
    ? (!generating && !loadingPlan && !!memberId && !hasTrainer)
    : (isValidId(selectedId) && !generating && !loadingMembers);
  const totalCalories  = structured ? structured.days.reduce((s, d) => s + (d.estimated_calories || 0), 0) : 0;
  const totalExercises = structured ? structured.days.reduce((s, d) => s + (d.exercises?.length || 0), 0) : 0;
  const avgDuration    = structured && structured.days.length > 0
    ? Math.round(structured.days.reduce((s, d) => s + (d.duration_minutes || 0), 0) / structured.days.length)
    : 0;

  return (
    <DashboardLayout>
      {generating && <GeneratingOverlay />}

      {/* ── Compact AI Header ───────────────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          {/* Left: Identity + meta */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[16px] bg-[#10B981] flex items-center justify-center shrink-0 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.35)]">
              <Brain className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <h1 className="font-bold text-[#111827] text-xl leading-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  🤖 AI Personal Trainer
                </h1>
                <span className="text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">
                  AI Powered
                </span>
              </div>
              {selectedMember ? (
                <p className="text-sm text-[#6B7280]">
                  Personalized AI workout generated for{' '}
                  <span className="font-semibold text-[#111827]">{selectedMember.name}</span>
                </p>
              ) : (
                <p className="text-sm text-[#6B7280]">Professional 7-day workout programs powered by AI</p>
              )}

              {/* Plan meta pills – only if plan loaded */}
              {hasPlan && structured && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-full px-3 py-1">
                    <Trophy className="w-3 h-3" />{structured.split_name}
                  </span>
                  {planData?.goal && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      <Target className="w-3 h-3 text-[#10B981]" />{planData.goal}
                    </span>
                  )}
                  {planData?.generated_at && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(planData.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </span>
                  )}
                  {structured.days[0]?.difficulty && (
                    <DifficultyChip difficulty={structured.days[0].difficulty} />
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Right: Stat cards + action buttons */}
          <div className="flex flex-col items-end gap-4">
            {/* Stat cards – shown when plan exists */}
            {hasPlan && structured && (
              <div className="flex gap-2.5">
                <StatCard
                  icon={<Calendar className="w-4 h-4 text-[#10B981]" />}
                  value={structured.days.length}
                  label="Days"
                  iconBg="bg-[#ECFDF5]"
                />
                <StatCard
                  icon={<Dumbbell className="w-4 h-4 text-violet-600" />}
                  value={totalExercises}
                  label="Exercises"
                  iconBg="bg-violet-50"
                />
                <StatCard
                  icon={<Flame className="w-4 h-4 text-orange-500" />}
                  value={`${(totalCalories / 1000).toFixed(1)}k`}
                  label="Calories"
                  iconBg="bg-orange-50"
                />
                <StatCard
                  icon={<Clock className="w-4 h-4 text-blue-500" />}
                  value={`${avgDuration}m`}
                  label="Duration"
                  iconBg="bg-blue-50"
                />
              </div>
            )}

            {/* Action buttons */}
            <div className="flex flex-wrap gap-2 justify-end">
              {/* Member selector — admin/trainer only */}
              {!isMember && !loadingMembers && members.length > 0 && (
                <Select value={selectedId} onValueChange={setSelectedId}>
                  <SelectTrigger className="w-44 bg-white border-[#E5E7EB] text-sm h-9 rounded-xl">
                    <SelectValue placeholder="Select member…" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => (
                      <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              {/* Profile toggle — hidden for members with trainer */}
              {(!isMember ? isValidId(selectedId) : (!hasTrainer && !!memberId)) && (
                <button
                  onClick={() => setShowProfile(!showProfile)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors"
                >
                  <User className="w-3.5 h-3.5" />Profile
                </button>
              )}
              {hasPlan && (
                <>
                  <button
                    onClick={() => setShowHistory(!showHistory)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors"
                  >
                    <History className="w-3.5 h-3.5" />History
                    {history.length > 0 && (
                      <span className="ml-0.5 w-4 h-4 rounded-full bg-[#F3F4F6] text-[10px] font-bold text-[#6B7280] flex items-center justify-center">{history.length}</span>
                    )}
                  </button>
                  <button
                    onClick={handleExport}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />Export PDF
                  </button>
                </>
              )}
              {/* Generate / Regenerate — hidden for members with trainer */}
              {(!isMember || !hasTrainer) && (
                <button
                  onClick={handleGenerate}
                  disabled={!canGenerate}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-4 h-9 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {generating
                    ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    : <RefreshCw className="w-3.5 h-3.5" />}
                  {hasPlan ? 'Regenerate' : 'Generate Plan'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ── Trainer banner (member with trainer) ────────────────────────── */}
      {isMember && hasTrainer && <TrainerBanner trainerName={trainerName!} />}

      {/* ── Fitness Profile Form ─────────────────────────────────────────── */}
      {showProfile && (!isMember ? isValidId(selectedId) : (!hasTrainer && !!memberId)) && (
        <div className="mb-6">
          <FitnessProfileForm
            profile={fitnessProfile}
            onChange={setFitnessProfile}
            onClose={() => setShowProfile(false)}
          />
        </div>
      )}

      {/* ── History panel ────────────────────────────────────────────────── */}
      {showHistory && history.length > 0 && (
        <div className="mb-6 bg-white border border-[#E5E7EB] rounded-[20px] p-5 shadow-sm">
          <h3 className="font-semibold text-[#111827] mb-3 flex items-center gap-2 text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
            <History className="w-4 h-4 text-[#10B981]" />
            Generation History
            <span className="text-xs text-[#6B7280] font-normal">({history.length} plans)</span>
          </h3>
          <div className="flex flex-wrap gap-2">
            {history.map((h, i) => (
              <div key={h.plan_id} className="flex items-center gap-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3 py-2 text-sm">
                <span className="w-5 h-5 rounded-full bg-[#ECFDF5] text-[#10B981] text-[10px] font-bold flex items-center justify-center">
                  #{i + 1}
                </span>
                <span className="font-medium text-[#111827]">{h.split_name}</span>
                {h.generated_at && (
                  <span className="text-xs text-[#6B7280]">
                    {new Date(h.generated_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Loading: members (admin/trainer only) ────────────────────────── */}
      {!isMember && loadingMembers && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">Loading members…</span>
        </div>
      )}

      {/* ── Loading: plan ────────────────────────────────────────────────── */}
      {(!isMember ? !loadingMembers : true) && loadingPlan && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">Loading plan…</span>
        </div>
      )}

      {/* ── Empty: no members (admin/trainer only) ───────────────────────── */}
      {!isMember && !loadingMembers && members.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <div className="w-16 h-16 rounded-[18px] bg-[#F3F4F6] flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-[#D1D5DB]" />
          </div>
          <div>
            <p className="font-semibold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No members found</p>
            <p className="text-sm text-[#6B7280] mt-1">Add members to the gym before generating AI plans.</p>
          </div>
        </div>
      )}

      {/* ── Empty: no plan (admin/trainer — member selected but no plan) ─── */}
      {!isMember && !loadingMembers && !loadingPlan && !hasPlan && isValidId(selectedId) && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Brain className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              No plan yet for {selectedMember?.name}
            </p>
            <p className="text-sm text-[#6B7280] max-w-sm">
              Fill in the fitness profile for maximum personalisation, then click Generate Plan.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-4 py-2.5 hover:bg-[#F9FAFB] transition-colors"
            >
              <User className="w-4 h-4" />Setup Profile
            </button>
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50"
            >
              <Brain className="w-4 h-4" />Generate Plan
            </button>
          </div>
        </div>
      )}

      {/* ── Empty: no plan (member — no trainer, no plan yet) ────────────── */}
      {isMember && !loadingPlan && !hasPlan && !hasTrainer && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Brain className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              No plan yet
            </p>
            <p className="text-sm text-[#6B7280] max-w-sm">
              Fill in the fitness profile for maximum personalisation, then click Generate Plan.
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-4 py-2.5 hover:bg-[#F9FAFB] transition-colors"
            >
              <User className="w-4 h-4" />Setup Profile
            </button>
            <button
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50"
            >
              <Brain className="w-4 h-4" />Generate Plan
            </button>
          </div>
        </div>
      )}

      {/* ── Empty: no plan (member — trainer assigned, no plan yet) ─────── */}
      {isMember && !loadingPlan && !hasPlan && hasTrainer && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <div className="w-16 h-16 rounded-[18px] bg-[#F3F4F6] flex items-center justify-center">
            <Brain className="w-8 h-8 text-[#D1D5DB]" />
          </div>
          <div>
            <p className="font-semibold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No plan assigned yet</p>
            <p className="text-sm text-[#6B7280] mt-1">
              Your trainer <strong>{trainerName}</strong> hasn't assigned a workout plan yet. Check back later.
            </p>
          </div>
        </div>
      )}

      {/* ── Plan content ─────────────────────────────────────────────────── */}
      {hasPlan && structured && (
        <div ref={planRef} className="space-y-6">

          {/* Expand / collapse controls */}
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#111827] text-base" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              7-Day Program
              <span className="ml-2 text-sm font-normal text-[#6B7280]">· {structured.days.length} sessions</span>
            </h2>
            <div className="flex gap-1">
              <button
                disabled={expandedDays.size === structured.days.length}
                className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                onClick={() => setExpandedDays(new Set(structured.days.map((_, i) => i)))}
              >
                Expand all
              </button>
              <button
                disabled={expandedDays.size === 0}
                className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                onClick={() => setExpandedDays(new Set())}
              >
                Collapse all
              </button>
            </div>
          </div>

          {/* Responsive 2-col grid — items-start prevents expanded cards from stretching siblings */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {structured.days.map((day, i) => (
              <DayCard
                key={day.day}
                day={day}
                index={i}
                isExpanded={expandedDays.has(i)}
                onToggle={() =>
                  setExpandedDays((prev) => {
                    const next = new Set(prev);
                    if (next.has(i)) next.delete(i); else next.add(i);
                    return next;
                  })
                }
              />
            ))}
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
