/**
 * WeekPlans — Premium interactive weekly workout plan viewer.
 * UI redesigned: premium SaaS card layout, no divider lines, no full-width bars.
 * All logic, state, localStorage persistence and API calls unchanged.
 */
import {
  useEffect, useState, useCallback, useRef, useMemo,
} from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Brain, RefreshCw, Download, Loader2, AlertCircle, CheckCircle2,
  Flame, Clock, Dumbbell, ChevronDown, ChevronUp, Play,
  Wind, Zap, SkipForward, Plus, Trash2, Edit3, RotateCcw,
  Trophy, Calendar, TrendingUp, Heart, History, X,
  Target, Star,
} from 'lucide-react';
import { memberService, aiService, type AIPlanResponse, type WorkoutDay, type WorkoutExercise } from '@/services/endpoints';
import { toast } from 'sonner';
import { exportToPdf } from '@/lib/exportUtils';

// ─── Types ────────────────────────────────────────────────────────────────────

type MemberListItem = { id: string; name: string };

type ExerciseOverride = {
  weight?: string;
  reps?: string;
  rest_seconds?: number;
  status?: 'done' | 'skipped' | 'replaced' | 'removed';
  replacement_name?: string;
  notes?: string;
};

type ExerciseOverrides = Record<string, ExerciseOverride>;

type CustomExercise = WorkoutExercise & {
  custom_id: string;
  weight?: string;
  status?: 'done' | 'skipped';
  notes?: string;
};

type DayState = {
  status?: 'completed' | 'skipped';
  custom_exercises?: CustomExercise[];
  notes?: string;
};

type DayStates = Record<string, DayState>;

type PlanSession = {
  plan_id: string;
  member_id: string;
  exercise_overrides: ExerciseOverrides;
  day_states: DayStates;
  last_updated: string;
};

type ArchivedWeek = {
  plan_id: string;
  member_id: string;
  split_name: string;
  goal: string | null;
  generated_at: string | null;
  archived_at: string;
  days: WorkoutDay[];
  session: PlanSession;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const MONGO_ID_RE = /^[a-fA-F0-9]{24}$/;
const isValidId = (id: string) => MONGO_ID_RE.test(id.trim());

// Day accent colors — icon bg, text, ring only. NO bar/gradient strips.
const DAY_ACCENT = [
  { iconBg: 'bg-violet-100',  iconText: 'text-violet-700',  ring: 'hover:ring-violet-200'  },
  { iconBg: 'bg-blue-100',    iconText: 'text-blue-700',    ring: 'hover:ring-blue-200'    },
  { iconBg: 'bg-emerald-100', iconText: 'text-emerald-700', ring: 'hover:ring-emerald-200' },
  { iconBg: 'bg-amber-100',   iconText: 'text-amber-700',   ring: 'hover:ring-amber-200'   },
  { iconBg: 'bg-rose-100',    iconText: 'text-rose-700',    ring: 'hover:ring-rose-200'    },
  { iconBg: 'bg-indigo-100',  iconText: 'text-indigo-700',  ring: 'hover:ring-indigo-200'  },
  { iconBg: 'bg-teal-100',    iconText: 'text-teal-700',    ring: 'hover:ring-teal-200'    },
];

const DIFF_STYLES: Record<string, { bg: string; text: string; dot: string }> = {
  Beginner:     { bg: 'bg-emerald-50',  text: 'text-emerald-700',  dot: 'bg-emerald-500' },
  Moderate:     { bg: 'bg-sky-50',      text: 'text-sky-700',      dot: 'bg-sky-500'     },
  Intermediate: { bg: 'bg-amber-50',    text: 'text-amber-700',    dot: 'bg-amber-500'   },
  Challenging:  { bg: 'bg-orange-50',   text: 'text-orange-700',   dot: 'bg-orange-500'  },
  Advanced:     { bg: 'bg-rose-50',     text: 'text-rose-700',     dot: 'bg-rose-500'    },
};

const MUSCLE_CHIP_COLORS = [
  'bg-violet-50 text-violet-700 border-violet-100',
  'bg-blue-50 text-blue-700 border-blue-100',
  'bg-emerald-50 text-emerald-700 border-emerald-100',
  'bg-amber-50 text-amber-700 border-amber-100',
  'bg-rose-50 text-rose-700 border-rose-100',
  'bg-teal-50 text-teal-700 border-teal-100',
  'bg-indigo-50 text-indigo-700 border-indigo-100',
];

const TECHNIQUE_ICON: Record<string, string> = {
  Compound: '🏋️', Isolation: '💪', Machine: '⚙️', Unilateral: '🤸',
  Isometric: '🧘', Rotational: '🌀', Bodyweight: '🤾', Corrective: '🩺', Standard: '🔄',
};

// ─── localStorage helpers ─────────────────────────────────────────────────────

function sessionKey(memberId: string) { return `gympoint_wk_session_${memberId}`; }
function archiveKey(memberId: string) { return `gympoint_wk_archive_${memberId}`; }
function loadSession(memberId: string): PlanSession | null {
  try { const r = localStorage.getItem(sessionKey(memberId)); return r ? JSON.parse(r) : null; } catch { return null; }
}
function saveSession(memberId: string, s: PlanSession) {
  try { localStorage.setItem(sessionKey(memberId), JSON.stringify(s)); } catch {}
}
function loadArchive(memberId: string): ArchivedWeek[] {
  try { const r = localStorage.getItem(archiveKey(memberId)); return r ? JSON.parse(r) : []; } catch { return []; }
}
function saveArchive(memberId: string, weeks: ArchivedWeek[]) {
  try { localStorage.setItem(archiveKey(memberId), JSON.stringify(weeks.slice(0, 20))); } catch {}
}
function archiveCurrentWeek(memberId: string, plan: AIPlanResponse, session: PlanSession) {
  if (!plan.plan_structured) return;
  const existing = loadArchive(memberId);
  if (existing.some((w) => w.plan_id === plan.plan_id)) return;
  saveArchive(memberId, [{
    plan_id: plan.plan_id, member_id: memberId,
    split_name: plan.plan_structured.split_name, goal: plan.goal,
    generated_at: plan.generated_at, archived_at: new Date().toISOString(),
    days: plan.plan_structured.days, session,
  }, ...existing]);
}

// ─── Inline Edit ──────────────────────────────────────────────────────────────

function InlineEdit({ value, onSave, placeholder, type = 'text' }: {
  value: string; onSave: (v: string) => void; placeholder?: string; type?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const commit = () => { onSave(draft.trim() || value); setEditing(false); };
  useEffect(() => { if (editing) { inputRef.current?.focus(); inputRef.current?.select(); } }, [editing]);
  if (!editing) return (
    <button type="button" onClick={() => { setDraft(value); setEditing(true); }}
      className="inline-flex items-center gap-1 text-sm font-semibold text-[#111827] hover:text-[#10B981] transition-colors group">
      {value || placeholder}
      <Edit3 className="w-3 h-3 opacity-0 group-hover:opacity-50 transition-opacity" />
    </button>
  );
  return (
    <input ref={inputRef} type={type} value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') setEditing(false); }}
      className="w-20 text-sm font-semibold text-[#111827] bg-[#ECFDF5] border border-[#A7F3D0] rounded px-1.5 py-0.5 focus:outline-none"
    />
  );
}

// ─── Difficulty Chip ──────────────────────────────────────────────────────────

function DiffChip({ difficulty }: { difficulty: string }) {
  const s = DIFF_STYLES[difficulty] || DIFF_STYLES.Moderate;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full ${s.bg} ${s.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
      {difficulty}
    </span>
  );
}

// ─── Stat Square ─────────────────────────────────────────────────────────────

function StatSquare({ icon, value, label, iconBg }: {
  icon: React.ReactNode; value: string | number; label: string; iconBg: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 bg-white border border-[#E5E7EB] rounded-[18px] p-4 shadow-sm min-w-[88px] aspect-square hover:shadow-md transition-shadow">
      <span className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>{icon}</span>
      <p className="text-lg font-bold text-[#111827] leading-none">{value}</p>
      <p className="text-[11px] text-[#6B7280] font-medium leading-none text-center">{label}</p>
    </div>
  );
}

// ─── Replace Exercise Modal ───────────────────────────────────────────────────

const REPLACEMENT_POOL = [
  { name: 'Push-up', sets: 3, reps: '15-20', rest_seconds: 60, tips: 'Keep core tight', technique: 'Bodyweight' },
  { name: 'Dumbbell Press', sets: 3, reps: '10-12', rest_seconds: 75, tips: 'Control eccentric', technique: 'Compound' },
  { name: 'Goblet Squat', sets: 3, reps: '12-15', rest_seconds: 60, tips: 'Chest tall, elbows in', technique: 'Compound' },
  { name: 'Resistance Band Row', sets: 3, reps: '15', rest_seconds: 45, tips: 'Squeeze at peak', technique: 'Compound' },
  { name: 'Bodyweight Squat', sets: 4, reps: '20', rest_seconds: 45, tips: 'Full depth', technique: 'Bodyweight' },
  { name: 'Mountain Climbers', sets: 3, reps: '30s', rest_seconds: 45, tips: 'Drive knees fast', technique: 'Cardio' },
  { name: 'Dumbbell Lunge', sets: 3, reps: '10 each', rest_seconds: 60, tips: 'Step wide for stability', technique: 'Unilateral' },
  { name: 'Plank', sets: 3, reps: '45s', rest_seconds: 45, tips: 'Breathe steady, brace hard', technique: 'Isometric' },
  { name: 'Burpee', sets: 3, reps: '10', rest_seconds: 60, tips: 'Explode on jump', technique: 'Compound' },
  { name: 'Face Pull', sets: 3, reps: '15-20', rest_seconds: 60, tips: 'External rotate at peak', technique: 'Corrective' },
  { name: 'Tricep Dip', sets: 3, reps: '12', rest_seconds: 60, tips: 'Keep elbows back', technique: 'Bodyweight' },
  { name: 'Jump Squat', sets: 3, reps: '10', rest_seconds: 60, tips: 'Land soft on toes', technique: 'Plyometric' },
];

function ReplaceModal({ originalName, onReplace, onClose }: {
  originalName: string; onReplace: (ex: WorkoutExercise) => void; onClose: () => void;
}) {
  const [custom, setCustom] = useState('');
  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-[#E5E7EB] rounded-[22px] shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F3F4F6]">
          <div>
            <h3 className="font-bold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Replace Exercise</h3>
            <p className="text-xs text-[#6B7280] mt-0.5">Replacing: {originalName}</p>
          </div>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F4F6] transition-colors">
            <X className="w-4 h-4 text-[#6B7280]" />
          </button>
        </div>
        <div className="p-4 space-y-2 max-h-72 overflow-y-auto">
          {REPLACEMENT_POOL.map((ex) => (
            <button key={ex.name} type="button" onClick={() => onReplace(ex)}
              className="w-full flex items-center gap-3 rounded-[14px] border border-[#E5E7EB] p-3 text-left hover:bg-[#F0FDF4] hover:border-[#A7F3D0] transition-all">
              <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] flex items-center justify-center text-[#10B981] text-base shrink-0">
                {TECHNIQUE_ICON[ex.technique] || '🏃'}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm text-[#111827]">{ex.name}</p>
                <p className="text-xs text-[#6B7280]">{ex.sets}×{ex.reps} · Rest {ex.rest_seconds}s</p>
              </div>
              <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5 shrink-0">{ex.technique}</span>
            </button>
          ))}
        </div>
        <div className="px-5 py-4 border-t border-[#F3F4F6]">
          <p className="text-xs font-semibold text-[#6B7280] mb-2">Or enter a custom exercise name:</p>
          <div className="flex gap-2">
            <input type="text" placeholder="e.g. Cable Fly" value={custom} onChange={(e) => setCustom(e.target.value)}
              className="flex-1 text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
              onKeyDown={(e) => { if (e.key === 'Enter' && custom.trim()) onReplace({ name: custom.trim(), sets: 3, reps: '10-12', rest_seconds: 60, tips: '', technique: 'Standard' }); }}
            />
            <button onClick={() => { if (custom.trim()) onReplace({ name: custom.trim(), sets: 3, reps: '10-12', rest_seconds: 60, tips: '', technique: 'Standard' }); }}
              disabled={!custom.trim()}
              className="text-sm font-semibold text-white bg-[#10B981] rounded-xl px-4 py-2 disabled:opacity-40 hover:bg-[#059669] transition-colors">
              Use
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Add Exercise Modal ───────────────────────────────────────────────────────

function AddExerciseModal({ onAdd, onClose }: { onAdd: (ex: WorkoutExercise) => void; onClose: () => void }) {
  const [form, setForm] = useState({ name: '', sets: '3', reps: '10-12', rest_seconds: '60', tips: '', technique: 'Standard' });
  const valid = form.name.trim().length > 0;
  return (
    <div className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-[#E5E7EB] rounded-[22px] shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F3F4F6]">
          <h3 className="font-bold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Add Exercise</h3>
          <button type="button" onClick={onClose} className="w-8 h-8 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F4F6] transition-colors">
            <X className="w-4 h-4 text-[#6B7280]" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          {(['name', 'sets', 'reps', 'rest_seconds', 'tips'] as const).map((k) => (
            <div key={k} className="space-y-1">
              <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">{k.replace('_', ' ')}</label>
              <input type={k === 'sets' || k === 'rest_seconds' ? 'number' : 'text'}
                placeholder={k === 'name' ? 'Exercise name' : k === 'reps' ? '10-12' : k === 'rest_seconds' ? '60' : ''}
                value={String(form[k])} onChange={(e) => setForm((p) => ({ ...p, [k]: e.target.value }))}
                className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
              />
            </div>
          ))}
        </div>
        <div className="px-5 py-4 border-t border-[#F3F4F6] flex gap-2 justify-end">
          <button onClick={onClose} className="text-sm font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-4 py-2 hover:bg-[#F3F4F6] transition-colors">Cancel</button>
          <button disabled={!valid}
            onClick={() => onAdd({ name: form.name.trim(), sets: parseInt(form.sets) || 3, reps: form.reps || '10-12', rest_seconds: parseInt(form.rest_seconds) || 60, tips: form.tips, technique: form.technique })}
            className="text-sm font-semibold text-white bg-[#10B981] rounded-xl px-4 py-2 disabled:opacity-40 hover:bg-[#059669] transition-colors">
            Add Exercise
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Exercise Card ────────────────────────────────────────────────────────────

function ExerciseCard({
  exercise, exKey, override, accentIdx,
  onOverride, onReplace, onRemove,
}: {
  exercise: WorkoutExercise; exKey: string; override: ExerciseOverride; accentIdx: number;
  onOverride: (key: string, patch: Partial<ExerciseOverride>) => void;
  onReplace: (key: string, origName: string) => void;
  onRemove: (key: string) => void;
}) {
  const isDone    = override.status === 'done';
  const isSkipped = override.status === 'skipped';
  const displayName = override.replacement_name || exercise.name;
  const chipColor = MUSCLE_CHIP_COLORS[accentIdx % MUSCLE_CHIP_COLORS.length];

  return (
    <div className={`bg-white border rounded-[16px] p-4 transition-all duration-200 ${
      isDone    ? 'border-[#A7F3D0] bg-[#F0FDF4]' :
      isSkipped ? 'border-[#E5E7EB] opacity-50' :
                  'border-[#E5E7EB] hover:border-[#10B981]/30 hover:shadow-sm'
    }`}>
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className={`w-10 h-10 rounded-[12px] flex items-center justify-center shrink-0 text-lg ${chipColor} border`}>
          {TECHNIQUE_ICON[exercise.technique] || '🏃'}
        </div>
        <div className="flex-1 min-w-0">
          {/* Name row */}
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="min-w-0">
              <p className={`font-semibold text-sm text-[#111827] leading-snug ${isDone ? 'line-through text-[#6B7280]' : ''}`}>
                {displayName}
                {override.replacement_name && (
                  <span className="ml-1.5 text-[10px] text-amber-600 font-medium">(replaced)</span>
                )}
              </p>
              <p className="text-[11px] text-[#6B7280] mt-0.5">{exercise.technique}</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {isDone && (
                <span className="text-[10px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">Done</span>
              )}
              {isSkipped && (
                <span className="text-[10px] font-bold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5">Skipped</span>
              )}
            </div>
          </div>

          {/* Metrics pills */}
          <div className="flex flex-wrap gap-1.5 mb-3">
            <span className="text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-2 py-1">
              {exercise.sets}×<InlineEdit value={override.reps || exercise.reps} placeholder={exercise.reps}
                onSave={(v) => { onOverride(exKey, { reps: v }); toast.success('Reps updated'); }} />
            </span>
            <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-2 py-1 flex items-center gap-1">
              <Clock className="w-2.5 h-2.5" />
              <InlineEdit value={String(override.rest_seconds ?? exercise.rest_seconds) + 's'}
                placeholder={exercise.rest_seconds + 's'}
                onSave={(v) => { const n = parseInt(v.replace(/\D/g, '')); if (!isNaN(n)) { onOverride(exKey, { rest_seconds: n }); toast.success('Rest updated'); } }} />
            </span>
            <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-2 py-1 flex items-center gap-1">
              <Dumbbell className="w-2.5 h-2.5" />
              <InlineEdit value={override.weight || '—'} placeholder="add wt"
                onSave={(v) => { onOverride(exKey, { weight: v }); toast.success('Weight saved'); }} />
            </span>
          </div>

          {exercise.tips && (
            <p className="text-[11px] text-[#6B7280] bg-[#FFFBEB] border border-amber-100 rounded-lg px-2.5 py-1.5 mb-2.5 leading-relaxed">
              💡 {exercise.tips}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap gap-1.5">
            <button type="button"
              onClick={() => onOverride(exKey, { status: isDone ? undefined : 'done' })}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
                isDone ? 'border-[#A7F3D0] text-[#10B981] bg-[#F0FDF4]'
                       : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#A7F3D0] hover:text-[#10B981] hover:bg-[#F0FDF4]'}`}>
              <CheckCircle2 className="w-3 h-3" />{isDone ? 'Undo' : 'Complete'}
            </button>
            {!isDone && (
              <button type="button"
                onClick={() => onOverride(exKey, { status: isSkipped ? undefined : 'skipped' })}
                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
                  isSkipped ? 'border-[#D1D5DB] text-[#6B7280] bg-[#F9FAFB]'
                            : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#D1D5DB]'}`}>
                <SkipForward className="w-3 h-3" />{isSkipped ? 'Unskip' : 'Skip'}
              </button>
            )}
            <button type="button" onClick={() => onReplace(exKey, exercise.name)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:border-amber-300 hover:text-amber-600 transition-all">
              <RotateCcw className="w-3 h-3" />Replace
            </button>
            <button type="button" onClick={() => onRemove(exKey)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:border-rose-300 hover:text-rose-600 transition-all">
              <Trash2 className="w-3 h-3" />Remove
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Day Card ─────────────────────────────────────────────────────────────────

function DayCard({
  day, dayIndex, dayState, exerciseOverrides, expandedDays,
  onToggleExpand, onDayStatus, onOverride, onRemoveExercise, onAddExercise,
  onReplaceExercise, onDayNotes,
}: {
  day: WorkoutDay; dayIndex: number; dayState: DayState; exerciseOverrides: ExerciseOverrides;
  expandedDays: Set<string>;
  onToggleExpand: (day: string) => void;
  onDayStatus: (day: string, status: 'completed' | 'skipped' | undefined) => void;
  onOverride: (key: string, patch: Partial<ExerciseOverride>) => void;
  onRemoveExercise: (day: string, exKey: string) => void;
  onAddExercise: (day: string) => void;
  onReplaceExercise: (exKey: string, origName: string) => void;
  onDayNotes: (day: string, notes: string) => void;
}) {
  const isExpanded  = expandedDays.has(day.day);
  const accent      = DAY_ACCENT[dayIndex % DAY_ACCENT.length];
  const isDayDone   = dayState.status === 'completed';
  const isDaySkipped = dayState.status === 'skipped';
  const dayAbbrev   = day.day.slice(0, 3).toUpperCase();

  const allExercises = day.exercises || [];
  const doneCount = allExercises.filter((_, i) => exerciseOverrides[`${day.day}_${i}`]?.status === 'done').length;
  const customDone = (dayState.custom_exercises || []).filter((ce) => ce.status === 'done').length;
  const totalEx = allExercises.length + (dayState.custom_exercises?.length || 0);
  const completedEx = doneCount + customDone;
  const progressPct = totalEx > 0 ? Math.round((completedEx / totalEx) * 100) : 0;

  // Muscle groups from focus text
  const focusParts  = day.focus.split(/[,/&()]/).map((s) => s.trim()).filter(Boolean);
  const focusTitle  = focusParts[0] || day.focus;
  const muscleGroups = focusParts.slice(1).slice(0, 4);

  return (
    <div
      className={`bg-white border rounded-[20px] overflow-hidden transition-all duration-200 ${
        isDayDone
          ? 'border-[#A7F3D0] shadow-[0_4px_20px_-4px_rgba(16,185,129,0.15)]'
          : isDaySkipped
          ? 'border-[#E5E7EB] opacity-70'
          : `border-[#E5E7EB] shadow-[0_2px_10px_-2px_rgba(17,24,39,0.06)] hover:shadow-[0_8px_28px_-4px_rgba(17,24,39,0.10)] hover:-translate-y-0.5 hover:border-[#D1D5DB]`
      }`}
      style={{ transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease' }}
    >
      {/* Card header — always visible */}
      <button type="button" className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 focus-visible:ring-inset"
        onClick={() => onToggleExpand(day.day)}>
        <div className="p-5">
          <div className="flex items-start gap-3">
            {/* Day badge — colored square, NO top strip */}
            <div className={`w-12 h-12 rounded-[14px] flex flex-col items-center justify-center shrink-0 ${accent.iconBg}`}>
              <span className={`text-[10px] font-extrabold leading-none ${accent.iconText}`}>{dayAbbrev}</span>
              <span className={`text-[15px] font-black leading-none mt-0.5 ${accent.iconText}`}>{dayIndex + 1}</span>
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-[#111827] text-[15px] leading-snug">{day.day}</p>
                  <p className="text-sm text-[#6B7280] mt-0.5 truncate">{focusTitle}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0 pt-0.5">
                  {isDayDone && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2.5 py-1">
                      <CheckCircle2 className="w-3 h-3" />Done
                    </span>
                  )}
                  {isDaySkipped && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2.5 py-1">
                      <SkipForward className="w-3 h-3" />Skipped
                    </span>
                  )}
                  <DiffChip difficulty={day.difficulty} />
                  <div className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors ${isExpanded ? 'bg-[#F0FDF4] border-[#A7F3D0]' : 'bg-[#F9FAFB] border-[#E5E7EB]'}`}>
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5 text-[#10B981]" /> : <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />}
                  </div>
                </div>
              </div>

              {/* Stats row */}
              <div className="flex flex-wrap gap-3 mt-3 text-xs text-[#6B7280]">
                <span className="flex items-center gap-1"><Flame className="w-3.5 h-3.5 text-orange-500" /><span className="font-semibold text-[#111827]">{day.estimated_calories}</span> kcal</span>
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5 text-blue-500" /><span className="font-semibold text-[#111827]">{day.duration_minutes}</span> min</span>
                <span className="flex items-center gap-1"><Dumbbell className="w-3.5 h-3.5 text-[#10B981]" /><span className="font-semibold text-[#111827]">{totalEx}</span> exercises</span>
                {day.cardio && <span className="flex items-center gap-1"><Wind className="w-3.5 h-3.5 text-teal-500" /><span className="font-semibold text-[#111827]">Cardio</span></span>}
              </div>

              {/* Muscle group pills */}
              {muscleGroups.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {muscleGroups.map((m, ci) => (
                    <span key={m} className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${MUSCLE_CHIP_COLORS[ci % MUSCLE_CHIP_COLORS.length]}`}>
                      {m.charAt(0).toUpperCase() + m.slice(1)}
                    </span>
                  ))}
                </div>
              )}

              {/* Compact inline completion badge — NO full-width bar */}
              <div className="mt-3 flex items-center gap-2">
                <span className={`inline-flex items-center gap-1 text-[11px] font-semibold rounded-full px-2.5 py-1 ${
                  progressPct === 100
                    ? 'text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0]'
                    : 'text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB]'
                }`}>
                  {progressPct === 100 ? <CheckCircle2 className="w-3 h-3" /> : <Dumbbell className="w-3 h-3" />}
                  {completedEx}/{totalEx} complete
                </span>
              </div>

              {/* Bottom action row */}
              <div className="mt-3 flex items-center gap-2">
                <button onClick={(e) => { e.stopPropagation(); onToggleExpand(day.day); }}
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-xl py-2 hover:bg-[#DCFCE7] transition-colors">
                  <Play className="w-3 h-3 fill-[#10B981]" />View Plan
                </button>
                <button onClick={(e) => { e.stopPropagation(); onToggleExpand(day.day); }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3 py-2 hover:bg-[#F3F4F6] transition-colors">
                  {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  {isExpanded ? 'Collapse' : 'Expand'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </button>

      {/* Expandable body */}
      {isExpanded && (
        <div className="border-t border-[#F3F4F6] bg-[#FAFAFA] px-5 py-5 space-y-5">
          {/* Day actions */}
          <div className="flex flex-wrap gap-2">
            <button type="button"
              onClick={() => onDayStatus(day.day, isDayDone ? undefined : 'completed')}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition-all ${
                isDayDone ? 'border-[#A7F3D0] text-[#10B981] bg-[#F0FDF4]'
                          : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#A7F3D0] hover:text-[#10B981] hover:bg-[#F0FDF4]'}`}>
              <CheckCircle2 className="w-3.5 h-3.5" />{isDayDone ? 'Undo Complete' : 'Mark Complete'}
            </button>
            <button type="button"
              onClick={() => onDayStatus(day.day, isDaySkipped ? undefined : 'skipped')}
              className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition-all ${
                isDaySkipped ? 'border-[#D1D5DB] text-[#6B7280] bg-[#F9FAFB]'
                             : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#D1D5DB]'}`}>
              <SkipForward className="w-3.5 h-3.5" />{isDaySkipped ? 'Unskip' : 'Skip Day'}
            </button>
            <button type="button" onClick={() => onAddExercise(day.day)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border border-[#E5E7EB] text-[#6B7280] hover:border-[#10B981]/40 hover:text-[#10B981] transition-all">
              <Plus className="w-3.5 h-3.5" />Add Exercise
            </button>
          </div>

          {/* Warm-up */}
          {day.warm_up?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />Warm-Up
              </p>
              <div className="flex flex-wrap gap-1.5">
                {day.warm_up.map((w, i) => <span key={i} className="text-xs bg-rose-50 text-rose-700 border border-rose-100 rounded-full px-3 py-1">{w}</span>)}
              </div>
            </div>
          )}

          {/* Main exercises */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] flex items-center gap-1.5">
                <Dumbbell className="w-3.5 h-3.5 text-[#10B981]" />Main Workout
              </p>
              <span className="text-[11px] text-[#6B7280]">{completedEx}/{totalEx} done</span>
            </div>
            {allExercises.length === 0 && (
              <p className="text-sm text-[#6B7280] text-center py-4 bg-white rounded-[16px] border border-[#E5E7EB]">Rest day — no exercises today.</p>
            )}
            <div className="space-y-2.5">
              {allExercises.map((ex, i) => {
                const exKey = `${day.day}_${i}`;
                return (
                  <ExerciseCard key={exKey} exercise={ex} exKey={exKey}
                    override={exerciseOverrides[exKey] || {}} accentIdx={i + dayIndex}
                    onOverride={onOverride} onReplace={onReplaceExercise}
                    onRemove={(k) => onRemoveExercise(day.day, k)} />
                );
              })}
              {/* Custom exercises */}
              {(dayState.custom_exercises || []).map((ce) => (
                <div key={ce.custom_id} className={`bg-white border-2 border-dashed rounded-[16px] p-4 transition-all ${
                  ce.status === 'done' ? 'border-[#A7F3D0] bg-[#F0FDF4]' : 'border-[#10B981]/30'
                }`}>
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-[12px] bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-center text-base shrink-0">➕</div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <p className="font-bold text-sm text-[#111827]">{ce.name}</p>
                        <span className="text-[10px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">Custom</span>
                      </div>
                      <p className="text-xs text-[#6B7280] mb-2.5">{ce.sets}×{ce.reps} · Rest {ce.rest_seconds}s</p>
                      <div className="flex gap-2">
                        <button type="button"
                          onClick={() => onOverride(`custom_${day.day}_${ce.custom_id}`, { status: ce.status === 'done' ? undefined : 'done' })}
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition-all ${
                            ce.status === 'done' ? 'border-[#A7F3D0] text-[#10B981] bg-[#F0FDF4]' : 'border-[#E5E7EB] text-[#6B7280] hover:border-[#A7F3D0] hover:text-[#10B981]'}`}>
                          <CheckCircle2 className="w-3 h-3" />{ce.status === 'done' ? 'Undo' : 'Complete'}
                        </button>
                        <button type="button" onClick={() => onRemoveExercise(day.day, `custom_${ce.custom_id}`)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] text-[#6B7280] hover:border-rose-300 hover:text-rose-600 transition-all">
                          <Trash2 className="w-3 h-3" />Remove
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Cardio */}
          {day.cardio && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-teal-500" />Cardio
              </p>
              <p className="text-sm text-[#111827] bg-teal-50 border border-teal-100 rounded-[14px] px-4 py-3 leading-relaxed">{day.cardio}</p>
            </div>
          )}

          {/* Cool-down */}
          {day.cool_down?.length > 0 && (
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-blue-400" />Cool-Down & Stretching
              </p>
              <div className="flex flex-wrap gap-1.5">
                {day.cool_down.map((c, i) => <span key={i} className="text-xs bg-blue-50 text-blue-700 border border-blue-100 rounded-full px-3 py-1">{c}</span>)}
              </div>
            </div>
          )}

          {/* Motivation + Recovery */}
          {(day.motivation || day.recovery_tips) && (
            <div className="grid sm:grid-cols-2 gap-3">
              {day.motivation && (
                <div className="bg-gradient-to-br from-[#F0FDF4] to-[#ECFDF5] border border-[#A7F3D0] rounded-[18px] p-4">
                  <p className="text-[11px] font-bold text-[#10B981] mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                    <Star className="w-3.5 h-3.5" />Motivation
                  </p>
                  <p className="text-sm text-[#111827] italic leading-relaxed">"{day.motivation}"</p>
                </div>
              )}
              {day.recovery_tips && (
                <div className="bg-white border border-[#E5E7EB] rounded-[18px] p-4">
                  <p className="text-[11px] font-bold text-[#6B7280] mb-2 flex items-center gap-1.5 uppercase tracking-wider">
                    <Heart className="w-3.5 h-3.5 text-rose-400" />Recovery
                  </p>
                  <p className="text-sm text-[#6B7280] leading-relaxed">{day.recovery_tips}</p>
                </div>
              )}
            </div>
          )}

          {/* Session notes */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-1.5">Session Notes</p>
            <textarea rows={2} placeholder="Add notes about today's session…"
              value={dayState.notes || ''} onChange={(e) => onDayNotes(day.day, e.target.value)}
              className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 resize-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Archive Panel ────────────────────────────────────────────────────────────

function ArchivePanel({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const [archives] = useState<ArchivedWeek[]>(() => loadArchive(memberId));

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#F3F4F6]">
        <h3 className="font-bold text-[#111827] flex items-center gap-2 text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
          <History className="w-4 h-4 text-[#10B981]" />Previous Weeks
          {archives.length > 0 && (
            <span className="text-[11px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">{archives.length}</span>
          )}
        </h3>
        <button type="button" onClick={onClose}
          className="w-8 h-8 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F4F6] transition-colors">
          <X className="w-4 h-4 text-[#6B7280]" />
        </button>
      </div>

      {archives.length === 0 ? (
        <div className="text-center py-10 px-5">
          <History className="w-10 h-10 text-[#D1D5DB] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#111827]">No previous weeks archived</p>
          <p className="text-xs text-[#6B7280] mt-1">When you regenerate a plan, this week is saved here automatically.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#F3F4F6]">
          {archives.map((week, wi) => {
            const totalDays = week.days.length;
            const completedDays = week.days.filter((d) => week.session.day_states[d.day]?.status === 'completed').length;
            const totalEx = week.days.reduce((s, d) => s + (d.exercises?.length || 0), 0);
            const doneEx = week.days.reduce((s, d) => s + (d.exercises || []).filter((_, i) => week.session.exercise_overrides[`${d.day}_${i}`]?.status === 'done').length, 0);
            const totalCal = week.days.reduce((s, d) => s + (d.estimated_calories || 0), 0);
            const pct = totalDays > 0 ? Math.round((completedDays / totalDays) * 100) : 0;

            return (
              <div key={week.plan_id} className="p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-bold text-[#111827] text-sm">Week {wi + 1}</span>
                      <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5">{week.split_name}</span>
                    </div>
                    <p className="text-xs text-[#6B7280]">
                      {week.generated_at ? new Date(week.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'}
                      {' '}→ Archived {new Date(week.archived_at).toLocaleDateString('en-IN', { dateStyle: 'short' })}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xl font-bold text-[#111827]">{pct}%</p>
                    <p className="text-[11px] text-[#6B7280]">complete</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-[#6B7280] mb-3">
                  <span className="flex items-center gap-1"><CheckCircle2 className="w-3 h-3 text-[#10B981]" />{completedDays}/{totalDays} days</span>
                  <span className="flex items-center gap-1"><Dumbbell className="w-3 h-3 text-violet-500" />{doneEx}/{totalEx} exercises</span>
                  <span className="flex items-center gap-1"><Flame className="w-3 h-3 text-orange-500" />{totalCal.toLocaleString()} kcal/wk</span>
                </div>
                {/* Compact day dots — no full-width bar */}
                <div className="grid grid-cols-7 gap-1.5">
                  {week.days.map((d, i) => {
                    const ds = week.session.day_states[d.day];
                    const done = ds?.status === 'completed';
                    const skipped = ds?.status === 'skipped';
                    const acc = DAY_ACCENT[i % DAY_ACCENT.length];
                    return (
                      <div key={d.day} className={`rounded-xl p-1.5 text-center ${done ? `${acc.iconBg}` : skipped ? 'bg-[#F9FAFB]' : 'bg-[#F3F4F6]'}`}>
                        <p className={`text-[10px] font-bold ${done ? acc.iconText : 'text-[#9CA3AF]'}`}>{d.day.slice(0, 2)}</p>
                        {done && <CheckCircle2 className={`w-3 h-3 ${acc.iconText} mx-auto mt-0.5`} />}
                        {skipped && <SkipForward className="w-3 h-3 text-[#9CA3AF] mx-auto mt-0.5" />}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function WeekPlans() {
  const [searchParams]       = useSearchParams();
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [planData, setPlanData] = useState<AIPlanResponse | null>(null);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [generating, setGenerating] = useState(false);

  const [exerciseOverrides, setExerciseOverrides] = useState<ExerciseOverrides>({});
  const [dayStates, setDayStates] = useState<DayStates>({});
  const [expandedDays, setExpandedDays] = useState<Set<string>>(new Set());
  const [removedExercises, setRemovedExercises] = useState<Set<string>>(new Set());

  const [showArchive, setShowArchive] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<{ key: string; name: string } | null>(null);
  const [addExerciseDay, setAddExerciseDay] = useState<string | null>(null);

  useEffect(() => {
    memberService.list()
      .then((res) => {
        const list = ((res.data as MemberListItem[]) ?? []).map((m) => ({
          id: String(m.id), name: (m as unknown as { name: string }).name ?? '(no name)',
        }));
        setMembers(list);
        const urlId = searchParams.get('member')?.trim() ?? '';
        if (urlId && list.some((m) => m.id === urlId)) setSelectedId(urlId);
        else if (list.length > 0) setSelectedId(list[0].id);
      })
      .catch(() => toast.error('Failed to load members'))
      .finally(() => setLoadingMembers(false));
  }, [searchParams]);

  const applySession = useCallback((session: PlanSession | null) => {
    if (!session) { setExerciseOverrides({}); setDayStates({}); setRemovedExercises(new Set()); return; }
    setExerciseOverrides(session.exercise_overrides || {});
    setDayStates(session.day_states || {});
    setRemovedExercises(new Set(
      Object.entries(session.exercise_overrides || {}).filter(([, v]) => v.status === 'removed').map(([k]) => k),
    ));
  }, []);

  const loadPlan = useCallback(async (id: string) => {
    if (!isValidId(id)) return;
    setLoadingPlan(true); setPlanData(null);
    try {
      const res = await aiService.getMemberPlan(id);
      const data = res.data ?? null;
      setPlanData(data);
      if (data) {
        const stored = loadSession(id);
        applySession(stored && stored.plan_id === data.plan_id ? stored : null);
        const firstDay = data.plan_structured?.days?.[0]?.day;
        if (firstDay) setExpandedDays(new Set([firstDay]));
      }
    } catch { setPlanData(null); applySession(null); }
    finally { setLoadingPlan(false); }
  }, [applySession]);

  useEffect(() => {
    if (isValidId(selectedId)) loadPlan(selectedId);
    else { setPlanData(null); applySession(null); }
  }, [selectedId, loadPlan, applySession]);

  const saveCurrentSession = useCallback(() => {
    if (!planData?.plan_id || !isValidId(selectedId)) return;
    saveSession(selectedId, {
      plan_id: planData.plan_id, member_id: selectedId,
      exercise_overrides: exerciseOverrides, day_states: dayStates,
      last_updated: new Date().toISOString(),
    });
  }, [planData, selectedId, exerciseOverrides, dayStates]);

  useEffect(() => { saveCurrentSession(); }, [saveCurrentSession]);

  const handleGenerate = async () => {
    if (!isValidId(selectedId)) { toast.error('Select a member first.'); return; }
    if (planData?.plan_structured) {
      archiveCurrentWeek(selectedId, planData, {
        plan_id: planData.plan_id, member_id: selectedId,
        exercise_overrides: exerciseOverrides, day_states: dayStates,
        last_updated: new Date().toISOString(),
      });
    }
    setGenerating(true);
    try {
      const res = await aiService.generatePlan({ member_id: selectedId.trim() });
      const data = res.data ?? null;
      setPlanData(data); applySession(null);
      const firstDay = data?.plan_structured?.days?.[0]?.day;
      if (firstDay) setExpandedDays(new Set([firstDay]));
      toast.success('New workout plan generated!', { description: `Split: ${data?.plan_structured?.split_name || 'Custom'}. Previous week archived.` });
    } catch (err: unknown) {
      toast.error('Failed to generate', { description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail });
    } finally { setGenerating(false); }
  };

  const handleExport = () => {
    if (!planData?.plan_structured) { toast.error('No plan to export.'); return; }
    const member = members.find((m) => m.id === selectedId);
    const rows = planData.plan_structured.days.flatMap((d) =>
      (d.exercises || []).filter((_, i) => !removedExercises.has(`${d.day}_${i}`)).map((e, i) => {
        const ov = exerciseOverrides[`${d.day}_${i}`] || {};
        return { day: d.day, focus: d.focus, exercise: ov.replacement_name || e.name,
          details: `${e.sets}×${ov.reps || e.reps}${ov.weight ? ' @ ' + ov.weight : ''} | Rest ${ov.rest_seconds ?? e.rest_seconds}s`,
          status: ov.status || 'pending' };
      })
    );
    exportToPdf(rows,
      [{ header: 'Day', key: 'day' }, { header: 'Focus', key: 'focus' }, { header: 'Exercise', key: 'exercise' }, { header: 'Details', key: 'details' }, { header: 'Status', key: 'status' }],
      { title: `Weekly Workout Plan — ${planData.plan_structured.split_name}`, subtitle: `Member: ${member?.name} • Goal: ${planData.goal || 'General Fitness'}`,
        generatedAt: planData.generated_at ? new Date(planData.generated_at) : new Date(), footer: `GymPoint Week Plans — ${member?.name}` },
      `Week_Plan_${member?.name?.replace(/\s+/g, '_')}`
    );
    toast.success('PDF exported!');
  };

  const handleOverride = useCallback((key: string, patch: Partial<ExerciseOverride>) => {
    setExerciseOverrides((prev) => {
      const next = { ...prev[key] || {}, ...patch };
      if (patch.status === undefined && 'status' in patch) delete next.status;
      return { ...prev, [key]: next };
    });
  }, []);

  const handleRemoveExercise = useCallback((dayName: string, exKey: string) => {
    if (exKey.startsWith('custom_')) {
      const customId = exKey.replace('custom_', '');
      setDayStates((prev) => ({ ...prev, [dayName]: { ...(prev[dayName] || {}), custom_exercises: (prev[dayName]?.custom_exercises || []).filter((ce) => ce.custom_id !== customId) } }));
    } else {
      setRemovedExercises((prev) => new Set([...prev, exKey]));
      setExerciseOverrides((prev) => ({ ...prev, [exKey]: { ...prev[exKey], status: 'removed' as const } }));
    }
    toast.success('Exercise removed');
  }, []);

  const handleAddExercise = useCallback((dayName: string, ex: WorkoutExercise) => {
    const customId = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
    setDayStates((prev) => ({ ...prev, [dayName]: { ...(prev[dayName] || {}), custom_exercises: [...(prev[dayName]?.custom_exercises || []), { ...ex, custom_id: customId }] } }));
    setAddExerciseDay(null); toast.success(`${ex.name} added`);
  }, []);

  const handleReplaceExercise = useCallback((exKey: string, replacement: WorkoutExercise) => {
    setExerciseOverrides((prev) => ({ ...prev, [exKey]: { ...prev[exKey], replacement_name: replacement.name, status: undefined } }));
    setReplaceTarget(null); toast.success(`Replaced with ${replacement.name}`);
  }, []);

  const handleDayStatus = useCallback((dayName: string, status: 'completed' | 'skipped' | undefined) => {
    setDayStates((prev) => ({ ...prev, [dayName]: { ...(prev[dayName] || {}), status } }));
    if (status === 'completed') toast.success(`${dayName} marked complete! 🎉`);
  }, []);

  const handleDayNotes = useCallback((dayName: string, notes: string) => {
    setDayStates((prev) => ({ ...prev, [dayName]: { ...(prev[dayName] || {}), notes } }));
  }, []);

  const structured = planData?.plan_structured ?? null;
  const days: WorkoutDay[] = useMemo(
    () => (structured?.days ?? []).map((d) => ({ ...d, exercises: (d.exercises || []).filter((_, i) => !removedExercises.has(`${d.day}_${i}`)) })),
    [structured, removedExercises],
  );

  const stats = useMemo(() => {
    const completedWorkouts = days.filter((d) => dayStates[d.day]?.status === 'completed').length;
    const skippedWorkouts   = days.filter((d) => dayStates[d.day]?.status === 'skipped').length;
    const remaining         = days.length - completedWorkouts - skippedWorkouts;
    const totalCalories     = days.filter((d) => dayStates[d.day]?.status === 'completed').reduce((s, d) => s + (d.estimated_calories || 0), 0);
    const totalMinutes      = days.reduce((s, d) => s + (d.duration_minutes || 0), 0);
    const weeklyCalories    = days.reduce((s, d) => s + (d.estimated_calories || 0), 0);
    const streak = (() => { let s = 0; for (const d of days) { if (dayStates[d.day]?.status === 'completed') s++; else break; } return s; })();
    const weeklyProgress = days.length > 0 ? Math.round((completedWorkouts / days.length) * 100) : 0;
    return { completedWorkouts, skippedWorkouts, remaining, totalCalories, totalMinutes, weeklyCalories, streak, weeklyProgress };
  }, [days, dayStates]);

  const selectedMember = members.find((m) => m.id === selectedId);
  const hasPlan        = !loadingPlan && !!structured;
  const canGenerate    = isValidId(selectedId) && !generating && !loadingMembers;
  const archiveCount   = isValidId(selectedId) ? loadArchive(selectedId).length : 0;

  return (
    <DashboardLayout>
      {/* Modals */}
      {replaceTarget && (
        <ReplaceModal originalName={replaceTarget.name}
          onReplace={(ex) => handleReplaceExercise(replaceTarget.key, ex)}
          onClose={() => setReplaceTarget(null)} />
      )}
      {addExerciseDay && (
        <AddExerciseModal onAdd={(ex) => handleAddExercise(addExerciseDay, ex)} onClose={() => setAddExerciseDay(null)} />
      )}

      {/* ── Hero Header ─────────────────────────────────────────────────── */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          {/* Left */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[16px] bg-[#10B981] flex items-center justify-center shrink-0 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.35)]">
              <Calendar className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5 flex-wrap">
                <h1 className="font-bold text-[#111827] text-xl leading-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  📅 Weekly Workout Plan
                </h1>
                <span className="text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">AI Generated</span>
              </div>
              <p className="text-sm text-[#6B7280]">Your AI-generated weekly fitness schedule.</p>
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
                </div>
              )}
            </div>
          </div>

          {/* Right: stat squares + buttons */}
          <div className="flex flex-col items-end gap-4">
            {hasPlan && (
              <div className="flex gap-2.5">
                <StatSquare icon={<Dumbbell className="w-4 h-4 text-[#10B981]" />} value={days.length} label="Workouts" iconBg="bg-[#ECFDF5]" />
                <StatSquare icon={<Flame className="w-4 h-4 text-orange-500" />} value={`${(stats.weeklyCalories / 1000).toFixed(1)}k`} label="Calories" iconBg="bg-orange-50" />
                <StatSquare icon={<Clock className="w-4 h-4 text-blue-500" />} value={`${Math.round(stats.totalMinutes / 60)}h`} label="Hours" iconBg="bg-blue-50" />
                <StatSquare icon={<TrendingUp className="w-4 h-4 text-violet-600" />} value={`${stats.weeklyProgress}%`} label="Complete" iconBg="bg-violet-50" />
              </div>
            )}
            <div className="flex flex-wrap gap-2 justify-end">
              {!loadingMembers && members.length > 0 && (
                <Select value={selectedId} onValueChange={setSelectedId}>
                  <SelectTrigger className="w-44 bg-white border-[#E5E7EB] text-sm h-9 rounded-xl">
                    <SelectValue placeholder="Select member…" />
                  </SelectTrigger>
                  <SelectContent>
                    {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              )}
              {isValidId(selectedId) && (
                <button onClick={() => setShowArchive(!showArchive)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                  <History className="w-3.5 h-3.5" />History
                  {archiveCount > 0 && <span className="w-4 h-4 rounded-full bg-[#F3F4F6] text-[10px] font-bold text-[#6B7280] flex items-center justify-center">{archiveCount}</span>}
                </button>
              )}
              {hasPlan && (
                <button onClick={handleExport}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                  <Download className="w-3.5 h-3.5" />Export PDF
                </button>
              )}
              <button onClick={handleGenerate} disabled={!canGenerate}
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-4 h-9 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                {generating ? 'Generating…' : hasPlan ? 'Regenerate' : 'Generate Plan'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Loading / empty states ───────────────────────────────────────── */}
      {loadingMembers && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" /><span className="text-sm">Loading members…</span>
        </div>
      )}
      {!loadingMembers && members.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <div className="w-16 h-16 rounded-[18px] bg-[#F3F4F6] flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-[#D1D5DB]" />
          </div>
          <p className="font-semibold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No members found</p>
          <p className="text-sm text-[#6B7280]">Add members to your gym first.</p>
        </div>
      )}
      {!loadingMembers && loadingPlan && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" /><span className="text-sm">Loading plan…</span>
        </div>
      )}
      {!loadingMembers && !loadingPlan && !hasPlan && isValidId(selectedId) && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Dumbbell className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No plan for {selectedMember?.name}</p>
            <p className="text-sm text-[#6B7280] max-w-sm">Generate an AI-powered weekly plan to unlock the full exercise management experience.</p>
          </div>
          <button onClick={handleGenerate} disabled={!canGenerate}
            className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50">
            {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}Generate Plan
          </button>
        </div>
      )}

      {/* ── Archive panel ───────────────────────────────────────────────── */}
      {showArchive && isValidId(selectedId) && (
        <div className="mb-6">
          <ArchivePanel memberId={selectedId} onClose={() => setShowArchive(false)} />
        </div>
      )}

      {/* ── Plan content ────────────────────────────────────────────────── */}
      {hasPlan && (
        <div className="space-y-6">

          {/* Weekly stat squares */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { icon: TrendingUp,    color: 'text-[#10B981]',  bg: 'bg-[#ECFDF5]',   label: 'Progress',   value: `${stats.weeklyProgress}%` },
              { icon: CheckCircle2, color: 'text-emerald-500', bg: 'bg-emerald-50',   label: 'Completed',  value: String(stats.completedWorkouts) },
              { icon: Target,       color: 'text-amber-500',   bg: 'bg-amber-50',     label: 'Remaining',  value: String(stats.remaining) },
              { icon: Flame,        color: 'text-orange-500',  bg: 'bg-orange-50',    label: 'Kcal Burned', value: stats.totalCalories.toLocaleString() },
              { icon: Trophy,       color: 'text-yellow-500',  bg: 'bg-yellow-50',    label: 'Streak',     value: `${stats.streak}d` },
              { icon: Clock,        color: 'text-blue-500',    bg: 'bg-blue-50',      label: 'Total Time', value: `${stats.totalMinutes}m` },
            ].map((s) => (
              <div key={s.label} className="bg-white border border-[#E5E7EB] rounded-[18px] p-4 shadow-sm hover:shadow-md transition-shadow">
                <div className={`w-8 h-8 rounded-xl ${s.bg} flex items-center justify-center mb-3`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
                <p className="text-2xl font-bold text-[#111827] leading-none" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{s.value}</p>
                <p className="text-xs text-[#6B7280] mt-1">{s.label}</p>
              </div>
            ))}
          </div>

          {/* Toolbar row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-[#E5E7EB] rounded-[18px] px-5 py-3.5 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-[12px] bg-[#ECFDF5] flex items-center justify-center text-xl shrink-0">🏋️</div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-[#111827] text-sm">{selectedMember?.name}</span>
                  <span className="text-[11px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">{structured!.split_name}</span>
                  <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5">{planData?.goal || 'General Fitness'}</span>
                </div>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  {planData?.generated_at ? new Date(planData.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : 'Recently generated'}
                  {' '}· {days.length} days · {days.reduce((s, d) => s + d.exercises.length, 0)} exercises
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                disabled={expandedDays.size === days.length}
                onClick={() => setExpandedDays(new Set(days.map((d) => d.day)))}>Expand All</button>
              <button className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none"
                disabled={expandedDays.size === 0}
                onClick={() => setExpandedDays(new Set())}>Collapse All</button>
              <button className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-[#10B981] rounded-xl px-3 h-8 hover:bg-[#059669] transition-colors"
                onClick={() => setExpandedDays(new Set(days.map((d) => d.day)))}>
                <Play className="w-3 h-3 fill-white" />Start All
              </button>
            </div>
          </div>

          {/* ── Day cards — responsive 3/2/1 grid — items-start prevents cross-row stretch ── */}
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-start">
            {days.map((day, i) => (
              <DayCard
                key={day.day} day={day} dayIndex={i}
                dayState={dayStates[day.day] || {}}
                exerciseOverrides={exerciseOverrides}
                expandedDays={expandedDays}
                onToggleExpand={(d) => setExpandedDays((prev) => { const n = new Set(prev); n.has(d) ? n.delete(d) : n.add(d); return n; })}
                onDayStatus={handleDayStatus}
                onOverride={handleOverride}
                onRemoveExercise={handleRemoveExercise}
                onAddExercise={(d) => setAddExerciseDay(d)}
                onReplaceExercise={(key, name) => setReplaceTarget({ key, name })}
                onDayNotes={handleDayNotes}
              />
            ))}
          </div>

          {/* Bottom CTA */}
          <div className="flex justify-center pt-2">
            <button onClick={handleGenerate} disabled={!canGenerate}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-6 py-2.5 hover:bg-[#F9FAFB] hover:border-[#10B981]/40 hover:text-[#10B981] transition-all disabled:opacity-50">
              {generating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
              {generating ? 'Generating…' : 'Generate New Week'}
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
