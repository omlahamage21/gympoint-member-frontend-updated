import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  Dumbbell, Clock, Flame, ChevronRight, Play, CheckCircle2,
  Loader2, Brain, RefreshCw, Wind, Zap, Target, User, Info,
} from 'lucide-react';
import { aiService, type WorkoutDay } from '@/services/endpoints';
import { toast } from 'sonner';
import { exportToPdf } from '@/lib/exportUtils';
import FitnessProfileForm from '@/components/ai/FitnessProfileForm';
import type { FitnessProfile } from '@/services/endpoints';

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_SHORT_MAP: Record<string, string> = {
  Monday:'Mon',Tuesday:'Tue',Wednesday:'Wed',Thursday:'Thu',Friday:'Fri',Saturday:'Sat',Sunday:'Sun',
};
const DAY_GRAD = [
  'from-violet-500 to-purple-600','from-blue-500 to-cyan-600','from-emerald-500 to-teal-600',
  'from-amber-500 to-orange-600','from-rose-500 to-pink-600','from-indigo-500 to-blue-600','from-slate-500 to-gray-600',
];
const DIFF_COLOR: Record<string, string> = {
  Beginner:'bg-emerald-100 text-emerald-700',Moderate:'bg-sky-100 text-sky-700',
  Intermediate:'bg-amber-100 text-amber-700',Challenging:'bg-orange-100 text-orange-700',Advanced:'bg-rose-100 text-rose-700',
};

// ── Trainer-assigned banner ───────────────────────────────────────────────────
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

export default function WorkoutPlans() {
  const [days, setDays]                     = useState<WorkoutDay[]>([]);
  const [splitName, setSplitName]           = useState('');
  const [goal, setGoal]                     = useState<string | null>(null);
  const [generatedAt, setGeneratedAt]       = useState<string | null>(null);
  const [loading, setLoading]               = useState(true);
  const [noPlan, setNoPlan]                 = useState(false);
  const [generating, setGenerating]         = useState(false);
  const [selectedDay, setSelectedDay]       = useState('');
  const [completedExercises, setCompletedExercises] = useState<Set<string>>(new Set());
  const [showProfile, setShowProfile]       = useState(false);
  const [fitnessProfile, setFitnessProfile] = useState<FitnessProfile>({});
  const [memberId, setMemberId]             = useState<string | null>(null);
  const [memberName, setMemberName]         = useState<string | null>(null);

  // trainer_id — null means no trainer, non-null means a trainer is assigned
  const [trainerName, setTrainerName]       = useState<string | null>(null);
  const hasTrainer = trainerName !== null;

  const load = async () => {
    setLoading(true); setNoPlan(false);
    try {
      const res = await aiService.getMyPlan();
      const { member, trainer, plan } = res.data ?? {};

      // Store member info
      if (member) {
        setMemberId(member.id);
        setMemberName(member.name);
      }

      // Determine trainer assignment — trainer object present ⇒ trainer is assigned
      setTrainerName(trainer?.name ?? null);

      // Store fitness data from plan if available
      if (plan?.fitness_data) setFitnessProfile(plan.fitness_data);

      if (!plan) { setNoPlan(true); return; }

      const structured = plan.plan_structured;
      if (structured?.days && structured.days.length > 0) {
        setDays(structured.days);
        setSplitName(structured.split_name || '');
        setGoal(plan.goal);
        setGeneratedAt(plan.generated_at);
        setCompletedExercises(new Set());
        const todayShort = DAY_SHORT[new Date().getDay()];
        const todayEntry = structured.days.find((d) => (DAY_SHORT_MAP[d.day] || d.day.slice(0,3)) === todayShort);
        setSelectedDay(todayEntry ? todayEntry.day : structured.days[0].day);
      } else if (plan.workout_plan_parsed && plan.workout_plan_parsed.length > 0) {
        // Legacy fallback
        const fallbackDays: WorkoutDay[] = plan.workout_plan_parsed.map((d) => ({
          day: d.day, focus: d.routine.split('\n')[0] || d.day,
          estimated_calories: 350, duration_minutes: 60, difficulty: 'Moderate',
          warm_up: [], exercises: d.routine.split(/[,;\n]/).filter(Boolean).map((ex) => ({
            name: ex.trim(), sets: 3, reps: '10-12', rest_seconds: 60, tips: '', technique: 'Standard',
          })),
          cardio: null, cool_down: [], stretching: [], motivation: '', recovery_tips: '',
        }));
        setDays(fallbackDays); setGoal(plan.goal); setGeneratedAt(plan.generated_at);
        if (fallbackDays.length) setSelectedDay(fallbackDays[0].day);
      } else {
        setNoPlan(true);
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 402) setNoPlan(true);
      else toast.error('Failed to load workout plan');
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const activeDay = days.find((d) => d.day === selectedDay) ?? days[0] ?? null;
  const todayShort = DAY_SHORT[new Date().getDay()];
  const completedCount = activeDay
    ? (activeDay.exercises || []).filter((_, i) => completedExercises.has(`${activeDay.day}_${i}`)).length
    : 0;
  const totalCount = activeDay?.exercises?.length || 0;
  const progress = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const toggleExercise = (dayKey: string, idx: number) => {
    const key = `${dayKey}_${idx}`;
    setCompletedExercises((prev) => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  };

  // Generate / Regenerate — only available when no trainer is assigned
  const handleGenerate = async () => {
    if (!memberId) { toast.error('Member ID not found. Please refresh.'); return; }
    if (hasTrainer) return; // guard: should never reach here via UI
    setGenerating(true);
    try {
      const res = await aiService.generatePlan({ member_id: memberId, fitness_profile: fitnessProfile });
      const plan = res.data;
      const structured = plan?.plan_structured;
      if (structured?.days && structured.days.length > 0) {
        setDays(structured.days);
        setSplitName(structured.split_name || '');
        setGoal(plan.goal ?? null);
        setGeneratedAt(plan.generated_at ?? null);
        setCompletedExercises(new Set());
        setNoPlan(false);
        const todayShort2 = DAY_SHORT[new Date().getDay()];
        const todayEntry = structured.days.find((d) => (DAY_SHORT_MAP[d.day] || d.day.slice(0,3)) === todayShort2);
        setSelectedDay(todayEntry ? todayEntry.day : structured.days[0].day);
      }
      toast.success('AI plan generated!', { description: `Split: ${structured?.split_name || 'Custom'}` });
    } catch (err: unknown) {
      const detail = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ?? 'Unknown error';
      toast.error('Failed to generate plan', { description: detail });
    } finally { setGenerating(false); }
  };

  const handleExport = () => {
    if (!days.length) { toast.error('No plan to export.'); return; }
    const rows = days.flatMap((d) => [
      { day: d.day, section: 'Focus', detail: d.focus },
      ...(d.exercises || []).map((e) => ({
        day: d.day, section: e.name, detail: `${e.sets}×${e.reps} | ${e.rest_seconds}s rest | ${e.tips || ''}`,
      })),
      { day: d.day, section: 'Cardio', detail: d.cardio || 'None' },
      { day: d.day, section: 'Recovery', detail: d.recovery_tips || '' },
    ]);
    exportToPdf(rows, [
      { header: 'Day',     key: 'day'     },
      { header: 'Section', key: 'section' },
      { header: 'Details', key: 'detail'  },
    ], {
      title: `Workout Plan — ${splitName || 'My Plan'}`,
      subtitle: `Member: ${memberName || 'Me'} • Goal: ${goal || 'General Fitness'}`,
      generatedAt: generatedAt ? new Date(generatedAt) : new Date(),
      footer: `GymPoint${hasTrainer ? ' — Trainer-Assigned Plan' : ' AI Personal Trainer'} — ${memberName || 'Me'}`,
    }, `Workout_Plan_${(memberName || 'Member').replace(/\s+/g, '_')}`);
    toast.success('PDF exported!');
  };

  const hasPlan = !loading && days.length > 0;

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="font-display text-2xl font-bold text-foreground">My Workout Plan</h2>
            {splitName && <Badge className="gradient-primary border-0 text-primary-foreground">{splitName}</Badge>}
            {hasTrainer && (
              <Badge variant="outline" className="flex items-center gap-1 border-blue-200 text-blue-600">
                <User className="w-3 h-3" />Trainer
              </Badge>
            )}
          </div>
          <p className="text-muted-foreground text-sm">
            {goal ? `Goal: ${goal}` : 'Your personalised training program'}
          </p>
        </div>

        {/* Action buttons */}
        <div className="flex items-center gap-2">
          {/* Fitness Profile toggle — only available without a trainer */}
          {!hasTrainer && !loading && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowProfile((v) => !v)}
            >
              <User className="w-4 h-4 mr-2" />Profile
            </Button>
          )}

          {/* Export PDF — available for all */}
          {hasPlan && (
            <Button variant="outline" size="sm" onClick={handleExport}>
              Export PDF
            </Button>
          )}

          {/* Refresh */}
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />Refresh
          </Button>

          {/* Generate / Regenerate — ONLY shown when no trainer assigned */}
          {!hasTrainer && (
            <Button
              size="sm"
              className="gradient-primary border-0 text-primary-foreground"
              onClick={handleGenerate}
              disabled={generating || loading}
            >
              {generating
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : <Brain className="w-4 h-4 mr-2" />}
              {hasPlan ? 'Regenerate' : 'Generate Plan'}
            </Button>
          )}
        </div>
      </div>

      {/* ── Trainer-assigned banner ─────────────────────────────────────── */}
      {hasTrainer && <TrainerBanner trainerName={trainerName!} />}

      {/* ── Fitness Profile form (no-trainer members only) ──────────────── */}
      {showProfile && !hasTrainer && (
        <div className="mb-6">
          <FitnessProfileForm
            profile={fitnessProfile}
            onChange={setFitnessProfile}
            onClose={() => setShowProfile(false)}
          />
        </div>
      )}

      {/* ── Loading state ───────────────────────────────────────────────── */}
      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground py-12">
          <Loader2 className="w-5 h-5 animate-spin" />Loading your workout plan…
        </div>
      )}

      {/* ── No plan — different messaging per case ──────────────────────── */}
      {!loading && noPlan && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
            <Brain className="w-8 h-8 text-primary-foreground" />
          </div>
          <p className="font-medium text-lg text-foreground">No workout plan yet</p>
          {hasTrainer ? (
            <p className="text-sm text-muted-foreground max-w-xs">
              Your trainer <strong>{trainerName}</strong> hasn't assigned a workout plan yet. Check back later.
            </p>
          ) : (
            <>
              <p className="text-sm text-muted-foreground max-w-xs">
                Set up your fitness profile for a personalised plan, then click Generate.
              </p>
              <div className="flex gap-3">
                <Button variant="outline" size="sm" onClick={() => setShowProfile(true)}>
                  <User className="w-4 h-4 mr-2" />Setup Profile
                </Button>
                <Button
                  size="sm"
                  className="gradient-primary border-0 text-primary-foreground"
                  onClick={handleGenerate}
                  disabled={generating}
                >
                  {generating
                    ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    : <Brain className="w-4 h-4 mr-2" />}
                  Generate Plan
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── Plan content ────────────────────────────────────────────────── */}
      {!loading && !noPlan && days.length > 0 && (
        <>
          {/* Day selector strip */}
          <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
            {days.map((d, i) => {
              const shortDay = DAY_SHORT_MAP[d.day] || d.day.slice(0,3);
              const isToday = shortDay === todayShort;
              const active = d.day === selectedDay;
              return (
                <div key={d.day} onClick={() => setSelectedDay(d.day)}
                  className={`rounded-xl p-3 text-center border cursor-pointer transition-all min-w-[4.5rem] flex-1 ${
                    active ? `bg-gradient-to-b ${DAY_GRAD[i % DAY_GRAD.length]} text-white border-transparent shadow-lg`
                           : 'bg-card border-border text-foreground hover:bg-accent/30'}`}>
                  <p className="text-xs font-bold uppercase">{shortDay}</p>
                  <p className={`text-xs font-medium mt-0.5 ${active ? 'opacity-90' : 'text-muted-foreground'}`}>{d.focus.split(' ')[0]}</p>
                  {isToday && <div className={`w-1.5 h-1.5 rounded-full mx-auto mt-1 ${active ? 'bg-white' : 'bg-primary'}`} />}
                </div>
              );
            })}
          </div>

          <div className="grid lg:grid-cols-3 gap-6">
            {/* Active day */}
            <div className="lg:col-span-2 bg-card border border-border rounded-2xl shadow-card overflow-hidden">
              {activeDay && (() => {
                const idx = days.findIndex((d) => d.day === activeDay.day);
                return (
                  <>
                    <div className={`h-1.5 bg-gradient-to-r ${DAY_GRAD[idx % DAY_GRAD.length]}`} />
                    <div className="p-5 border-b border-border">
                      <div className="flex items-start justify-between gap-3 mb-3">
                        <div>
                          <h3 className="font-display font-bold text-foreground text-lg">{activeDay.day} — {activeDay.focus}</h3>
                          <div className="flex gap-3 mt-1 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-blue-500" />{activeDay.duration_minutes} min</span>
                            <span className="flex items-center gap-1"><Flame className="w-3.5 h-3.5 text-orange-500" />{activeDay.estimated_calories} kcal</span>
                            <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${DIFF_COLOR[activeDay.difficulty] || DIFF_COLOR.Moderate}`}>{activeDay.difficulty}</span>
                          </div>
                        </div>
                        <Button size="sm" className="gradient-primary border-0 text-primary-foreground shrink-0"
                          onClick={() => {
                            if (completedCount === totalCount && totalCount > 0) {
                              setCompletedExercises((p) => { const n = new Set(p); (activeDay.exercises||[]).forEach((_,i) => n.delete(`${activeDay.day}_${i}`)); return n; });
                              toast.success('Workout reset');
                            } else {
                              setCompletedExercises((p) => { const n = new Set(p); (activeDay.exercises||[]).forEach((_,i) => n.add(`${activeDay.day}_${i}`)); return n; });
                              toast.success('Workout complete! 🎉');
                            }
                          }}>
                          <Play className="w-4 h-4 mr-1" />
                          {completedCount === totalCount && totalCount > 0 ? 'Reset' : 'Start'}
                        </Button>
                      </div>
                      {totalCount > 0 && (
                        <div className="flex items-center gap-3">
                          <Progress value={progress} className="flex-1 h-2" />
                          <span className="text-xs text-muted-foreground">{completedCount}/{totalCount}</span>
                        </div>
                      )}
                    </div>

                    {/* Warm-up */}
                    {activeDay.warm_up?.length > 0 && (
                      <div className="px-5 py-3 bg-rose-50/50 dark:bg-rose-900/10 border-b border-border">
                        <p className="text-xs font-bold text-rose-600 dark:text-rose-400 mb-2 uppercase tracking-wide">Warm-Up</p>
                        <div className="flex flex-wrap gap-1.5">{activeDay.warm_up.map((w, i) => <span key={i} className="text-xs bg-rose-100 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 rounded-full px-3 py-1">{w}</span>)}</div>
                      </div>
                    )}

                    {/* Exercises */}
                    <div className="divide-y divide-border">
                      {(activeDay.exercises || []).length === 0 ? (
                        <div className="p-6 text-center text-muted-foreground text-sm">Rest day — enjoy your recovery!</div>
                      ) : (
                        (activeDay.exercises || []).map((ex, i) => {
                          const done = completedExercises.has(`${activeDay.day}_${i}`);
                          return (
                            <button key={i} type="button" onClick={() => toggleExercise(activeDay.day, i)}
                              className={`w-full flex items-center gap-4 p-4 text-left transition-colors hover:bg-accent/20 ${done ? 'bg-accent/30' : ''}`}>
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-all ${done ? 'bg-primary text-primary-foreground' : 'border-2 border-border text-muted-foreground'}`}>
                                {done ? <CheckCircle2 className="w-4 h-4" /> : <span className="text-xs font-bold">{i + 1}</span>}
                              </div>
                              <div className="flex-1 min-w-0">
                                <p className={`text-sm font-semibold ${done ? 'line-through text-muted-foreground' : 'text-foreground'}`}>{ex.name}</p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs text-muted-foreground">{ex.sets}×{ex.reps}</span>
                                  <span className="text-xs text-muted-foreground">Rest {ex.rest_seconds}s</span>
                                  {ex.technique && <span className="text-xs bg-accent rounded px-1.5 py-0.5 text-muted-foreground">{ex.technique}</span>}
                                </div>
                                {ex.tips && <p className="text-xs text-muted-foreground mt-0.5">💡 {ex.tips}</p>}
                              </div>
                              <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                            </button>
                          );
                        })
                      )}
                    </div>

                    {/* Cardio + Motivation */}
                    {(activeDay.cardio || activeDay.motivation) && (
                      <div className="p-5 space-y-3 border-t border-border">
                        {activeDay.cardio && (
                          <div className="bg-teal-50 dark:bg-teal-900/20 rounded-xl p-3 border border-teal-100 dark:border-teal-800">
                            <p className="text-xs font-bold text-teal-600 dark:text-teal-400 mb-1 flex items-center gap-1"><Wind className="w-3 h-3" />Cardio</p>
                            <p className="text-sm text-foreground">{activeDay.cardio}</p>
                          </div>
                        )}
                        {activeDay.motivation && (
                          <div className="bg-gradient-to-br from-primary/5 to-primary/10 border border-primary/20 rounded-xl p-3">
                            <p className="text-sm text-foreground italic">"{activeDay.motivation}"</p>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            {/* Sidebar */}
            <div className="space-y-4">
              <div className="bg-card border border-border rounded-2xl p-5 shadow-card">
                <h4 className="font-display font-semibold text-foreground mb-3 flex items-center gap-2"><Target className="w-4 h-4 text-primary" />This Week</h4>
                <div className="space-y-2.5 text-sm">
                  {[
                    { label: 'Training Days',    value: `${days.length} days` },
                    { label: "Today's Progress", value: `${completedCount}/${totalCount} exercises` },
                    { label: 'Split',            value: splitName || '—' },
                    { label: 'Goal',             value: goal || '—' },
                    { label: hasTrainer ? 'Assigned by' : 'Generated',
                      value: hasTrainer ? (trainerName || 'Trainer') : (generatedAt ? new Date(generatedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—') },
                  ].map((s) => (
                    <div key={s.label} className="flex justify-between items-center">
                      <span className="text-muted-foreground">{s.label}</span>
                      <span className="font-semibold text-foreground text-right ml-2 truncate max-w-[140px]">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-card border border-border rounded-2xl p-5 shadow-card">
                <h4 className="font-display font-semibold text-foreground mb-3 flex items-center gap-2"><Dumbbell className="w-4 h-4 text-primary" />Weekly Schedule</h4>
                <div className="space-y-1.5">
                  {days.map((d, i) => {
                    const shortDay = DAY_SHORT_MAP[d.day] || d.day.slice(0,3);
                    const isToday = shortDay === todayShort;
                    return (
                      <button key={d.day} type="button" onClick={() => setSelectedDay(d.day)}
                        className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-left transition-colors ${d.day === selectedDay ? 'bg-primary/10 border border-primary/20' : 'hover:bg-accent/30'}`}>
                        <div className={`w-6 h-6 rounded-lg bg-gradient-to-br ${DAY_GRAD[i % DAY_GRAD.length]} text-white text-xs font-bold flex items-center justify-center shrink-0`}>{shortDay.slice(0,2)}</div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-foreground truncate">{d.focus.split('(')[0].trim()}</p>
                          <p className="text-xs text-muted-foreground">{d.exercises?.length || 0} exercises</p>
                        </div>
                        {isToday && <Zap className="w-3 h-3 text-amber-500 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
