/**
 * WeekMeals — Premium Recovery & Nutrition weekly view.
 * UI redesigned to match premium SaaS-quality of AiMeals / WeekPlans.
 *
 * Member access logic (mirrors WorkoutPlans.tsx):
 *  - role === 'member': uses getMyPlan() (self-service).
 *    • No trainer → Generate / Regenerate shown.
 *    • Trainer assigned → buttons hidden, info banner shown.
 *  - role === 'gym_admin' | 'trainer': existing member-picker flow unchanged.
 */
import { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Brain, RefreshCw, Download, Loader2, AlertCircle, Zap, Apple,
  UtensilsCrossed, Calendar, ChevronDown, ChevronUp, Heart, Droplets, Info,
} from 'lucide-react';
import { memberService, aiService, type AIPlanResponse } from '@/services/endpoints';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { exportToPdf } from '@/lib/exportUtils';

type MemberListItem = { id: string; name: string };
type MealDay = { day: string; meals: string };
const MONGO_ID_RE = /^[a-fA-F0-9]{24}$/;
const isValidId = (id: string) => MONGO_ID_RE.test(id.trim());

const DAY_SHORT_MAP: Record<string, string> = {
  Monday: 'Mon', Tuesday: 'Tue', Wednesday: 'Wed', Thursday: 'Thu',
  Friday: 'Fri', Saturday: 'Sat', Sunday: 'Sun',
};

// Day accent colors consistent with other AI pages
const DAY_ACCENT = [
  { iconBg: 'bg-violet-100', iconText: 'text-violet-700' },
  { iconBg: 'bg-blue-100',   iconText: 'text-blue-700'   },
  { iconBg: 'bg-emerald-100',iconText: 'text-emerald-700'},
  { iconBg: 'bg-amber-100',  iconText: 'text-amber-700'  },
  { iconBg: 'bg-rose-100',   iconText: 'text-rose-700'   },
  { iconBg: 'bg-indigo-100', iconText: 'text-indigo-700' },
  { iconBg: 'bg-teal-100',   iconText: 'text-teal-700'   },
];

function buildMealDaysFromStructured(plan: AIPlanResponse): MealDay[] {
  if (plan.meal_plan_parsed && plan.meal_plan_parsed.length > 0) return plan.meal_plan_parsed;
  const days = plan.plan_structured?.days ?? [];
  return days.map((d) => ({
    day: DAY_SHORT_MAP[d.day] || d.day,
    meals: `Recovery: ${d.recovery_tips || 'Rest well, stay hydrated.'} | Tip: ${d.motivation || ''}`,
  }));
}

// ── Trainer-assigned banner (member only) ────────────────────────────────────
function TrainerBanner({ trainerName }: { trainerName: string }) {
  return (
    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 dark:border-blue-800 dark:bg-blue-950/40">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" aria-hidden="true" />
      <p className="text-sm text-blue-700 dark:text-blue-300">
        Meal plan assigned by your trainer
        {trainerName ? <strong> ({trainerName})</strong> : ''}.{' '}
        AI meal generation is unavailable while you are assigned to a trainer.
      </p>
    </div>
  );
}

// ── Day recovery card ─────────────────────────────────────────────────────────
function DayRecoveryCard({ mealDay, index, isExpanded, onToggle }: {
  mealDay: MealDay; index: number; isExpanded: boolean; onToggle: () => void;
}) {
  const accent = DAY_ACCENT[index % DAY_ACCENT.length];
  const dayAbbrev = mealDay.day.slice(0, 3).toUpperCase();
  // Parse out distinct sections from the meals string
  const parts = mealDay.meals.split('|').map((p) => p.trim()).filter(Boolean);

  return (
    <div className={`bg-white border rounded-[20px] overflow-hidden transition-all duration-200 ${
      isExpanded
        ? 'border-[#10B981]/30 shadow-[0_8px_32px_-4px_rgba(16,185,129,0.12)] ring-1 ring-[#10B981]/10'
        : 'border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(17,24,39,0.06)] hover:shadow-[0_8px_28px_-4px_rgba(17,24,39,0.10)] hover:-translate-y-0.5 hover:border-[#D1D5DB]'
    }`} style={{ transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease' }}>

      <button type="button" className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 focus-visible:ring-inset"
        onClick={onToggle}>
        <div className="p-5">
          <div className="flex items-start gap-3">
            {/* Day badge */}
            <div className={`w-12 h-12 rounded-[14px] flex flex-col items-center justify-center shrink-0 ${accent.iconBg}`}>
              <span className={`text-[10px] font-extrabold leading-none ${accent.iconText}`}>{dayAbbrev}</span>
              <span className={`text-[15px] font-black leading-none mt-0.5 ${accent.iconText}`}>{index + 1}</span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[#111827] text-[15px] leading-snug">{mealDay.day}</p>
                  <p className="text-xs text-[#6B7280] mt-0.5">Recovery &amp; Nutrition guidance</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2.5 py-1">
                    <Heart className="w-2.5 h-2.5" />{parts.length} tip{parts.length !== 1 ? 's' : ''}
                  </span>
                  <div className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${isExpanded ? 'bg-[#F0FDF4] border-[#A7F3D0]' : 'bg-[#F9FAFB] border-[#E5E7EB]'}`}>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-[#10B981]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />}
                  </div>
                </div>
              </div>

              {/* Preview of first line — truncated */}
              {!isExpanded && parts[0] && (
                <p className="text-xs text-[#6B7280] mt-2 line-clamp-2 leading-relaxed">{parts[0]}</p>
              )}

              {/* Action row */}
              <div className="mt-3 flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); onToggle(); }}
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-xl py-2 hover:bg-[#DCFCE7] transition-colors">
                  <UtensilsCrossed className="w-3 h-3" />View Details
                </button>
                <button onClick={(e) => { e.stopPropagation(); onToggle(); }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3 py-2 hover:bg-[#F3F4F6] transition-colors">
                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {isExpanded ? 'Collapse' : 'Expand'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </button>

      {/* Expanded content */}
      {isExpanded && (
        <div className="border-t border-[#F3F4F6] bg-[#FAFAFA] px-5 py-5 space-y-3">
          {parts.map((part, i) => {
            const colonIdx = part.indexOf(':');
            const label = colonIdx > -1 ? part.slice(0, colonIdx).trim() : null;
            const content = colonIdx > -1 ? part.slice(colonIdx + 1).trim() : part;
            const isRecovery = label?.toLowerCase().includes('recovery');
            const isTip = label?.toLowerCase().includes('tip');

            return (
              <div key={i} className={`rounded-[16px] border p-4 ${
                isRecovery ? 'bg-emerald-50 border-emerald-100' :
                isTip      ? 'bg-amber-50 border-amber-100' :
                             'bg-white border-[#E5E7EB]'
              }`}>
                {label && (
                  <p className={`text-[11px] font-bold uppercase tracking-widest mb-2 flex items-center gap-1.5 ${
                    isRecovery ? 'text-emerald-700' :
                    isTip      ? 'text-amber-700' :
                                 'text-[#6B7280]'
                  }`}>
                    {isRecovery ? <Heart className="w-3 h-3" /> : isTip ? <Zap className="w-3 h-3" /> : <Droplets className="w-3 h-3" />}
                    {label}
                  </p>
                )}
                {content && <p className="text-sm text-[#111827] leading-relaxed">{content}</p>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function WeekMeals() {
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const isMember = user?.role === 'member';

  // ── Shared state ──────────────────────────────────────────────────────────
  const [planData, setPlanData]         = useState<AIPlanResponse | null>(null);
  const [mealDays, setMealDays]         = useState<MealDay[]>([]);
  const [loadingPlan, setLoadingPlan]   = useState(true);
  const [generating, setGenerating]     = useState(false);
  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set([0]));

  // ── Member-only state ─────────────────────────────────────────────────────
  const [memberName, setMemberName]     = useState<string | null>(null);
  const [memberId, setMemberId]         = useState<string | null>(null);
  const [trainerName, setTrainerName]   = useState<string | null>(null);
  const hasTrainer = trainerName !== null;

  // ── Admin/Trainer-only state ──────────────────────────────────────────────
  const [members, setMembers]               = useState<MemberListItem[]>([]);
  const [selectedId, setSelectedId]         = useState('');
  const [loadingMembers, setLoadingMembers] = useState(!isMember);

  // ── Member branch: load via getMyPlan ─────────────────────────────────────
  const loadMemberPlan = useCallback(async () => {
    setLoadingPlan(true);
    setPlanData(null);
    setMealDays([]);
    try {
      const res = await aiService.getMyPlan();
      const { member, trainer, plan } = res.data ?? {};

      if (member) { setMemberId(member.id); setMemberName(member.name); }
      setTrainerName(trainer?.name ?? null);

      if (!plan) return;
      setPlanData(plan as unknown as AIPlanResponse);
      const days = buildMealDaysFromStructured(plan as unknown as AIPlanResponse);
      setMealDays(days);
      if (days.length) setExpandedDays(new Set([0]));
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status !== 404 && status !== 402) toast.error('Failed to load meal plan');
    } finally { setLoadingPlan(false); }
  }, []);

  // ── Admin/Trainer branch: existing member-picker flow ─────────────────────
  useEffect(() => {
    if (isMember) { loadMemberPlan(); return; }
    memberService.list().then((res) => {
      const list = ((res.data as MemberListItem[]) ?? []).map((m) => ({
        id: String(m.id),
        name: (m as unknown as { name: string }).name ?? '(no name)',
      }));
      setMembers(list);
      const urlId = searchParams.get('member')?.trim() ?? '';
      if (urlId && list.some((m) => m.id === urlId)) setSelectedId(urlId);
      else if (list.length > 0) setSelectedId(list[0].id);
    }).catch(() => toast.error('Failed to load members')).finally(() => setLoadingMembers(false));
  }, [isMember, loadMemberPlan, searchParams]);

  const loadPlan = useCallback(async (id: string) => {
    if (!isValidId(id)) return;
    setLoadingPlan(true);
    setPlanData(null);
    setMealDays([]);
    try {
      const res = await aiService.getMemberPlan(id);
      const data = res.data;
      if (data) {
        setPlanData(data);
        const days = buildMealDaysFromStructured(data);
        setMealDays(days);
        if (days.length) setExpandedDays(new Set([0]));
      }
    } catch { setPlanData(null); }
    finally { setLoadingPlan(false); }
  }, []);

  useEffect(() => {
    if (isMember) return;
    if (isValidId(selectedId)) loadPlan(selectedId);
    else { setPlanData(null); setMealDays([]); }
  }, [isMember, selectedId, loadPlan]);

  // ── Generate (admin/trainer branch + member without trainer) ─────────────
  const handleGenerate = async () => {
    if (isMember) {
      // Member self-generate — only allowed when no trainer
      if (hasTrainer) return;
      if (!memberId) { toast.error('Member ID not found. Please refresh.'); return; }
      setGenerating(true);
      try {
        const res = await aiService.generatePlan({ member_id: memberId });
        const data = res.data;
        if (data) {
          setPlanData(data);
          const d = buildMealDaysFromStructured(data);
          setMealDays(d);
          if (d.length) setExpandedDays(new Set([0]));
        }
        toast.success('Plan generated!');
      } catch (err: unknown) {
        toast.error('Failed', { description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail });
      } finally { setGenerating(false); }
      return;
    }
    // Admin/Trainer generate
    if (!isValidId(selectedId)) { toast.error('Select a member first.'); return; }
    setGenerating(true);
    try {
      const res = await aiService.generatePlan({ member_id: selectedId.trim() });
      const data = res.data;
      if (data) {
        setPlanData(data);
        const d = buildMealDaysFromStructured(data);
        setMealDays(d);
        if (d.length) setExpandedDays(new Set([0]));
      }
      toast.success('Plan generated!');
    } catch (err: unknown) {
      toast.error('Failed', { description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail });
    } finally { setGenerating(false); }
  };

  const handleExport = () => {
    if (!mealDays.length) { toast.error('No plan to export.'); return; }
    const displayName = isMember ? (memberName || 'Me') : (members.find((m) => m.id === selectedId)?.name ?? 'Member');
    exportToPdf(mealDays, [
      { header: 'Day', key: 'day' },
      { header: 'Recovery & Nutrition', key: 'meals' },
    ], {
      title: 'Weekly Recovery & Nutrition Plan',
      subtitle: `Member: ${displayName}${isMember && hasTrainer ? ' — Trainer-assigned plan' : ''}`,
      generatedAt: planData?.generated_at ? new Date(planData.generated_at) : new Date(),
      footer: `GymPoint — ${displayName}`,
    }, `Week_Meals_${displayName.replace(/\s+/g, '_')}`);
    toast.success('Exported!');
  };

  // ── Derived display values ────────────────────────────────────────────────
  const selectedMember  = isMember
    ? (memberName ? { name: memberName } : null)
    : members.find((m) => m.id === selectedId);
  const hasPlan         = !loadingPlan && mealDays.length > 0;
  const canGenerate     = !isMember
    ? (isValidId(selectedId) && !generating && !loadingMembers)
    : (!generating && !loadingPlan && !!memberId && !hasTrainer);
  const structured      = planData?.plan_structured;
  const isLoading       = isMember ? loadingPlan : loadingMembers;

  return (
    <DashboardLayout>
      {/* ── Hero Header ─────────────────────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          {/* Left */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[16px] bg-[#10B981] flex items-center justify-center shrink-0 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.35)]">
              <UtensilsCrossed className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <h1 className="font-bold text-[#111827] text-xl leading-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  🥗 Week Meals
                </h1>
                <span className="text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">
                  Recovery &amp; Nutrition
                </span>
              </div>
              <p className="text-sm text-[#6B7280]">
                Weekly recovery tips and nutrition guidance from your AI plan.
              </p>
              {hasPlan && structured && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-full px-3 py-1">
                    <Apple className="w-3 h-3" />{structured.split_name}
                  </span>
                  {selectedMember && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      {selectedMember.name}
                    </span>
                  )}
                  {planData?.generated_at && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(planData.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                    <Heart className="w-3 h-3 text-rose-500" />{mealDays.length} days
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right: action buttons */}
          <div className="flex flex-wrap gap-2 items-start justify-end">
            {/* Member selector — admin/trainer only */}
            {!isMember && !loadingMembers && members.length > 0 && (
              <Select value={selectedId} onValueChange={setSelectedId}>
                <SelectTrigger className="w-44 bg-white border-[#E5E7EB] text-sm h-9 rounded-xl">
                  <SelectValue placeholder="Select member…" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            {/* Refresh — member only */}
            {isMember && (
              <button onClick={loadMemberPlan} disabled={loadingPlan}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50">
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPlan ? 'animate-spin' : ''}`} />Refresh
              </button>
            )}
            {/* Export PDF — always shown when plan exists */}
            {hasPlan && (
              <button onClick={handleExport}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                <Download className="w-3.5 h-3.5" />Export PDF
              </button>
            )}
            {/* Generate / Regenerate — hidden for members with a trainer */}
            {(!isMember || !hasTrainer) && (
              <button onClick={handleGenerate} disabled={!canGenerate}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-4 h-9 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {generating ? 'Generating…' : hasPlan ? 'Regenerate' : 'New Plan'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ── Trainer banner (member with trainer) ────────────────────────── */}
      {isMember && hasTrainer && <TrainerBanner trainerName={trainerName!} />}

      {/* ── Loading states ───────────────────────────────────────────────── */}
      {isLoading && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">{isMember ? 'Loading your meal plan…' : 'Loading members…'}</span>
        </div>
      )}

      {/* Admin/Trainer: no members in gym */}
      {!isMember && !loadingMembers && members.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <div className="w-16 h-16 rounded-[18px] bg-[#F3F4F6] flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-[#D1D5DB]" />
          </div>
          <p className="font-semibold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No members found</p>
          <p className="text-sm text-[#6B7280]">Add members to view recovery plans.</p>
        </div>
      )}

      {/* Admin/Trainer: plan loading */}
      {!isMember && !loadingMembers && loadingPlan && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">Loading plan…</span>
        </div>
      )}

      {/* Admin/Trainer: no plan yet for selected member */}
      {!isMember && !loadingMembers && !loadingPlan && !hasPlan && isValidId(selectedId) && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Brain className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              No plan for {selectedMember?.name}
            </p>
            <p className="text-sm text-[#6B7280] max-w-sm">
              Generate an AI plan to unlock weekly recovery and nutrition guidance.
            </p>
          </div>
          <button onClick={handleGenerate} disabled={!canGenerate}
            className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50">
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
            Generate Plan
          </button>
        </div>
      )}

      {/* Member: no plan yet */}
      {isMember && !loadingPlan && !hasPlan && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Brain className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              No meal plan yet
            </p>
            {hasTrainer ? (
              <p className="text-sm text-[#6B7280] max-w-sm">
                Your trainer <strong>{trainerName}</strong> hasn't assigned a meal plan yet. Check back later.
              </p>
            ) : (
              <p className="text-sm text-[#6B7280] max-w-sm">
                Generate an AI plan to unlock weekly recovery and nutrition guidance.
              </p>
            )}
          </div>
          {!hasTrainer && (
            <button onClick={handleGenerate} disabled={!canGenerate}
              className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50">
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
              Generate Plan
            </button>
          )}
        </div>
      )}

      {/* ── Plan content ─────────────────────────────────────────────────── */}
      {hasPlan && (
        <div className="space-y-6">

          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-[18px] px-5 py-3.5 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#ECFDF5] flex items-center justify-center text-xl shrink-0">🥗</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#111827] text-sm">{selectedMember?.name}</span>
                  <span className="text-[11px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">
                    {structured?.split_name || 'Custom plan'}
                  </span>
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {planData?.generated_at
                    ? new Date(planData.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })
                    : 'Recently generated'}{' '}
                  · {mealDays.length} days
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                disabled={expandedDays.size === 0}
                className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                onClick={() => setExpandedDays(new Set())}>
                Collapse All
              </button>
              <button
                disabled={expandedDays.size === mealDays.length}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#10B981] rounded-xl px-3 h-8 hover:bg-[#059669] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                onClick={() => setExpandedDays(new Set(mealDays.map((_, i) => i)))}>
                <Zap className="w-3 h-3" />Expand All
              </button>
            </div>
          </div>

          {/* Day cards — items-start ensures each card is independently sized */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {mealDays.map((d, i) => (
              <DayRecoveryCard
                key={d.day}
                mealDay={d}
                index={i}
                isExpanded={expandedDays.has(i)}
                onToggle={() => setExpandedDays((prev) => {
                  const n = new Set(prev);
                  n.has(i) ? n.delete(i) : n.add(i);
                  return n;
                })}
              />
            ))}
          </div>

          {/* Plan Overview sidebar card — shown below grid on mobile, alongside on xl */}
          <div className="bg-white border border-[#E5E7EB] rounded-[20px] p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Apple className="w-5 h-5 text-[#10B981]" />
              <h4 className="font-bold text-[#111827] text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Plan Overview</h4>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Member',      value: selectedMember?.name || '—' },
                { label: 'Split',       value: structured?.split_name || 'Custom' },
                { label: 'Goal',        value: planData?.goal || 'General Fitness' },
                { label: 'Days planned', value: `${mealDays.length} / 7 days` },
              ].map((item) => (
                <div key={item.label} className="rounded-[14px] border border-[#E5E7EB] bg-[#F9FAFB] p-3">
                  <p className="text-[11px] text-[#6B7280] font-medium mb-1">{item.label}</p>
                  <p className="font-bold text-sm text-[#111827] truncate">{item.value}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Bottom CTA — hidden for members with trainer */}
          {(!isMember || !hasTrainer) && (
            <div className="flex justify-center pt-2">
              <button onClick={handleGenerate} disabled={!canGenerate}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-6 py-2.5 hover:bg-[#F9FAFB] hover:border-[#10B981]/40 hover:text-[#10B981] transition-all disabled:opacity-50">
                {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                {generating ? 'Generating…' : 'Regenerate Plan'}
              </button>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
}
