/**
 * AiMeals — AI Nutrition Dashboard.
 * Visual design mirrors AIPlans exactly.
 * All API calls, state, localStorage, and business logic are unchanged.
 */
import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Brain, RefreshCw, Download, Loader2, AlertCircle, ChevronDown, ChevronUp,
  Apple, Flame, Droplets, Beef, Wheat, Cookie, Clock, ShoppingCart,
  History, X, Star, Leaf, Zap, User, ChefHat, Utensils,
  Target, Trophy, Calendar,
} from 'lucide-react';
import {
  memberService, mealPlanService,
  type MealPlanResponse, type MealPlanDay, type MealItem, type NutritionProfile,
  type StructuredMealPlan, type MealPlanHistoryItem,
} from '@/services/endpoints';
import { toast } from 'sonner';
import { exportToPdf } from '@/lib/exportUtils';

// ─── Types ────────────────────────────────────────────────────────────────────
type MemberListItem = { id: string; name: string };
const MONGO_ID_RE = /^[a-fA-F0-9]{24}$/;
const isValidId = (id: string) => MONGO_ID_RE.test(id.trim());

type ArchivedMealWeek = {
  plan_id: string; member_id: string; theme: string;
  generated_at: string | null; archived_at: string;
  meal_plan: StructuredMealPlan; profile: NutritionProfile;
};

// ─── Constants ────────────────────────────────────────────────────────────────
const MEAL_SLOTS = [
  { key: 'breakfast',     label: 'Breakfast',     time: '7:30 AM',  emoji: '🌅', iconBg: 'bg-amber-50',  iconText: 'text-amber-700'  },
  { key: 'morning_snack', label: 'Morning Snack', time: '10:30 AM', emoji: '🍎', iconBg: 'bg-green-50',  iconText: 'text-green-700'  },
  { key: 'lunch',         label: 'Lunch',         time: '1:00 PM',  emoji: '🍱', iconBg: 'bg-blue-50',   iconText: 'text-blue-700'   },
  { key: 'evening_snack', label: 'Evening Snack', time: '4:30 PM',  emoji: '🥜', iconBg: 'bg-violet-50', iconText: 'text-violet-700' },
  { key: 'dinner',        label: 'Dinner',        time: '7:30 PM',  emoji: '🍽️', iconBg: 'bg-rose-50',   iconText: 'text-rose-700'   },
  { key: 'bedtime_snack', label: 'Bedtime Snack', time: '9:30 PM',  emoji: '🌙', iconBg: 'bg-indigo-50', iconText: 'text-indigo-700' },
] as const;

type MealSlotKey = typeof MEAL_SLOTS[number]['key'];

// Same accent palette as AIPlans DAY_ACCENT_COLORS
const DAY_ACCENT = [
  { iconBg: 'bg-violet-100',  iconText: 'text-violet-700'  },
  { iconBg: 'bg-blue-100',    iconText: 'text-blue-700'    },
  { iconBg: 'bg-emerald-100', iconText: 'text-emerald-700' },
  { iconBg: 'bg-amber-100',   iconText: 'text-amber-700'   },
  { iconBg: 'bg-rose-100',    iconText: 'text-rose-700'    },
  { iconBg: 'bg-indigo-100',  iconText: 'text-indigo-700'  },
  { iconBg: 'bg-teal-100',    iconText: 'text-teal-700'    },
];

// Same chip palette as AIPlans MUSCLE_CHIP_COLORS — used for meal index badges
const MEAL_CHIP_COLORS = [
  'bg-violet-50 text-violet-700 border border-violet-100',
  'bg-blue-50 text-blue-700 border border-blue-100',
  'bg-emerald-50 text-emerald-700 border border-emerald-100',
  'bg-amber-50 text-amber-700 border border-amber-100',
  'bg-rose-50 text-rose-700 border border-rose-100',
  'bg-teal-50 text-teal-700 border border-teal-100',
  'bg-indigo-50 text-indigo-700 border border-indigo-100',
];

const GOAL_OPTIONS = [
  'Weight Loss','Muscle Gain','Maintenance','High Protein','Low Carb',
  'Diabetic Friendly','Heart Healthy','Athletic Performance','General Wellness',
];
const DIET_OPTIONS = [
  'Non-Vegetarian','Vegetarian','Vegan','Jain','Eggetarian',
  'Keto','Paleo','Mediterranean','Gluten-Free',
];

// ─── localStorage helpers (unchanged) ────────────────────────────────────────
const archiveKey = (id: string) => `gympoint_meal_archive_${id}`;
function loadMealArchive(id: string): ArchivedMealWeek[] {
  try { const r = localStorage.getItem(archiveKey(id)); return r ? JSON.parse(r) : []; } catch { return []; }
}
function saveMealArchive(id: string, weeks: ArchivedMealWeek[]) {
  try { localStorage.setItem(archiveKey(id), JSON.stringify(weeks.slice(0, 20))); } catch {}
}
function archiveMealWeek(memberId: string, plan: MealPlanResponse) {
  const existing = loadMealArchive(memberId);
  if (existing.some((w) => w.plan_id === plan.plan_id)) return;
  saveMealArchive(memberId, [{
    plan_id: plan.plan_id, member_id: memberId, theme: plan.meal_plan.theme,
    generated_at: plan.generated_at, archived_at: new Date().toISOString(),
    meal_plan: plan.meal_plan, profile: plan.profile,
  }, ...existing]);
}

// ─── StatCard — identical to AIPlans ─────────────────────────────────────────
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

// ─── Nutrition Profile Form (unchanged) ──────────────────────────────────────
function NutritionProfileForm({ profile, onChange, onClose }: {
  profile: NutritionProfile; onChange: (p: NutritionProfile) => void; onClose: () => void;
}) {
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-sm p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[12px] bg-[#ECFDF5] flex items-center justify-center">
            <User className="w-4 h-4 text-[#10B981]" />
          </div>
          <div>
            <h3 className="font-bold text-[#111827] text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Nutrition Profile</h3>
            <p className="text-xs text-[#6B7280]">Personalise your AI meal plan</p>
          </div>
        </div>
        <button type="button" onClick={onClose}
          className="w-8 h-8 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F4F6] transition-colors">
          <X className="w-4 h-4 text-[#6B7280]" />
        </button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {[
          { label: 'Goal', key: 'goal' as const, type: 'select', options: GOAL_OPTIONS },
          { label: 'Diet Type', key: 'diet_type' as const, type: 'select', options: DIET_OPTIONS },
        ].map(({ label, key, options }) => (
          <div key={key} className="space-y-1">
            <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">{label}</label>
            <select className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
              value={(profile[key] as string) ?? ''} onChange={(e) => onChange({ ...profile, [key]: e.target.value })}>
              <option value="">Select…</option>
              {options.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
        ))}
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Budget</label>
          <select className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.budget ?? ''} onChange={(e) => onChange({ ...profile, budget: e.target.value as NutritionProfile['budget'] })}>
            <option value="">Select…</option>
            <option value="Low">Low (₹1,500–2,000/wk)</option>
            <option value="Medium">Medium (₹2,500–3,500/wk)</option>
            <option value="High">High (₹4,000+/wk)</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Target Calories</label>
          <input type="number" placeholder="e.g. 2000"
            className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.target_calories ?? ''} onChange={(e) => onChange({ ...profile, target_calories: Number(e.target.value) || undefined })} />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Weight</label>
          <input type="text" placeholder="e.g. 70kg"
            className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.weight ?? ''} onChange={(e) => onChange({ ...profile, weight: e.target.value })} />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Age</label>
          <input type="number" placeholder="e.g. 28"
            className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.age ?? ''} onChange={(e) => onChange({ ...profile, age: Number(e.target.value) || undefined })} />
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Gender</label>
          <select className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.gender ?? ''} onChange={(e) => onChange({ ...profile, gender: e.target.value })}>
            <option value="">Select…</option>
            <option value="Male">Male</option><option value="Female">Female</option><option value="Other">Other</option>
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">Activity</label>
          <select className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
            value={profile.activity_level ?? ''} onChange={(e) => onChange({ ...profile, activity_level: e.target.value })}>
            <option value="">Select…</option>
            {['Sedentary','Lightly active','Moderately active','Very active','Extremely active'].map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 grid sm:grid-cols-3 gap-4">
        {([
          { label: 'Food Allergies',    key: 'allergies',         placeholder: 'e.g. Nuts, Dairy' },
          { label: 'Food Preferences',  key: 'food_preferences',  placeholder: 'e.g. Indian, Spicy' },
          { label: 'Medical Conditions',key: 'medical_conditions',placeholder: 'e.g. Diabetes, PCOS' },
        ] as { label: string; key: keyof NutritionProfile; placeholder: string }[]).map(({ label, key, placeholder }) => (
          <div key={key} className="space-y-1">
            <label className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wide">{label}</label>
            <input type="text" placeholder={placeholder}
              className="w-full text-sm bg-white border border-[#E5E7EB] rounded-xl px-3 py-2 text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#10B981]/30"
              value={(profile[key] as string) ?? ''} onChange={(e) => onChange({ ...profile, [key]: e.target.value })} />
          </div>
        ))}
      </div>
      <div className="mt-4 flex justify-end">
        <button onClick={onClose}
          className="text-sm font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-4 py-2 hover:bg-[#F3F4F6] transition-colors">
          Done
        </button>
      </div>
    </div>
  );
}

// ─── MealCard — mirrors ExerciseCard from AIPlans ────────────────────────────
// Full-width card inside the expanded day. Name always wraps, never goes vertical.
function MealCard({ slot, meal, index }: {
  slot: typeof MEAL_SLOTS[number]; meal: MealItem; index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const chipColor = MEAL_CHIP_COLORS[index % MEAL_CHIP_COLORS.length];

  return (
    <div className={`group bg-white border rounded-[18px] p-4 transition-all duration-200 ${
      expanded
        ? 'border-[#10B981]/40 shadow-[0_4px_20px_-4px_rgba(16,185,129,0.12)]'
        : 'border-[#E5E7EB] hover:border-[#10B981]/40 hover:shadow-md hover:-translate-y-0.5'
    }`} style={{ transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease' }}>
      <button
        type="button"
        className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 focus-visible:ring-offset-2"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-start gap-3">
          {/* Index badge — fixed size, same as ExerciseCard */}
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-lg ${slot.iconBg}`}>
            {slot.emoji}
          </div>

          {/* Text — flex-1 min-w-0 prevents collapse, name always wraps */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-3 mb-1.5">
              <div className="min-w-0 flex-1">
                {/* Meal type + time */}
                <p className={`text-[11px] font-semibold uppercase tracking-wider leading-none ${slot.iconText}`}>
                  {slot.label}
                  <span className="font-normal normal-case tracking-normal text-[#9CA3AF] ml-1.5">· {slot.time}</span>
                </p>
                {/* Meal name — wraps naturally, never vertical */}
                <p
                  className="font-semibold text-[#111827] text-sm mt-1 leading-snug"
                  style={{
                    wordBreak: 'normal',
                    overflowWrap: 'break-word',
                    whiteSpace: 'normal',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {meal.name}
                </p>
              </div>
              {/* Calories badge + chevron — shrink-0, never squeezes name */}
              <div className="flex items-center gap-1.5 shrink-0">
                <span className="text-xs font-bold text-orange-600 bg-orange-50 border border-orange-100 rounded-lg px-2.5 py-1.5 whitespace-nowrap">
                  {meal.calories} kcal
                </span>
                <span className={`text-xs text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg px-2 py-1.5 hidden sm:flex items-center gap-1 whitespace-nowrap`}>
                  <Clock className="w-3 h-3 shrink-0" />{meal.cooking_time_min}m
                </span>
              </div>
            </div>
            {/* Macro chips row */}
            <div className="flex flex-wrap gap-1.5 mt-1">
              <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${chipColor}`}>P {meal.protein_g}g</span>
              <span className="text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-100 px-2 py-0.5 rounded-full">C {meal.carbs_g}g</span>
              <span className="text-[11px] font-medium bg-rose-50 text-rose-700 border border-rose-100 px-2 py-0.5 rounded-full">F {meal.fat_g}g</span>
              <span className="text-[11px] font-medium bg-green-50 text-green-700 border border-green-100 px-2 py-0.5 rounded-full">Fiber {meal.fiber_g}g</span>
            </div>
          </div>
        </div>
      </button>

      {/* Expanded detail — same style as AIPlans exercise tips */}
      {expanded && (
        <div className="mt-3 pt-3 border-t border-[#F3F4F6] space-y-3">
          {/* Ingredients */}
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2">🧂 Ingredients</p>
            <div className="flex flex-wrap gap-1.5">
              {meal.ingredients.map((ing, i) => (
                <span key={i} className="text-xs bg-[#F9FAFB] text-[#111827] border border-[#E5E7EB] rounded-full px-3 py-1">{ing}</span>
              ))}
            </div>
          </div>
          {/* Preparation — styled like AIPlans recovery tips */}
          <p className="text-xs text-[#6B7280] flex items-start gap-1.5 leading-relaxed bg-[#FFFBEB] border border-amber-100 rounded-lg px-3 py-2">
            <span className="shrink-0 text-base leading-none">👨‍🍳</span>{meal.preparation}
          </p>
          {/* Nutrition grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'Calories', value: `${meal.calories}`, unit: 'kcal', color: 'text-orange-600', bg: 'bg-orange-50 border-orange-100' },
              { label: 'Protein',  value: `${meal.protein_g}`, unit: 'g',   color: 'text-blue-600',   bg: 'bg-blue-50 border-blue-100'     },
              { label: 'Carbs',    value: `${meal.carbs_g}`,   unit: 'g',   color: 'text-amber-600',  bg: 'bg-amber-50 border-amber-100'   },
              { label: 'Fat',      value: `${meal.fat_g}`,     unit: 'g',   color: 'text-rose-600',   bg: 'bg-rose-50 border-rose-100'     },
              { label: 'Fiber',    value: `${meal.fiber_g}`,   unit: 'g',   color: 'text-green-600',  bg: 'bg-green-50 border-green-100'   },
              { label: 'Sugar',    value: `${meal.sugar_g}`,   unit: 'g',   color: 'text-purple-600', bg: 'bg-purple-50 border-purple-100' },
              { label: 'Sodium',   value: `${meal.sodium_mg}`, unit: 'mg',  color: 'text-slate-600',  bg: 'bg-slate-50 border-slate-100'   },
              { label: 'Serving',  value: meal.serving_size,   unit: '',    color: 'text-teal-600',   bg: 'bg-teal-50 border-teal-100'     },
            ].map((n) => (
              <div key={n.label} className={`border rounded-[12px] px-3 py-2 text-center ${n.bg}`}>
                <p className="text-[11px] text-[#6B7280]">{n.label}</p>
                <p className={`text-sm font-bold ${n.color} mt-0.5`}>{n.value}{n.unit}</p>
              </div>
            ))}
          </div>
          {/* Recommendations grid — mirrors AIPlans motivation/recovery grid */}
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="bg-gradient-to-br from-[#F0FDF4] to-[#ECFDF5] border border-[#A7F3D0] rounded-[14px] p-3">
              <p className="text-[11px] font-bold text-[#10B981] mb-1.5 flex items-center gap-1.5 uppercase tracking-wider">
                <Leaf className="w-3 h-3" />Fruit &amp; Veg
              </p>
              <p className="text-xs text-[#111827]">{meal.fruit_recommendation}</p>
              <p className="text-xs text-[#6B7280] mt-0.5">{meal.vegetable_recommendation}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-[14px] p-3">
              <p className="text-[11px] font-bold text-[#6B7280] mb-1.5 flex items-center gap-1.5 uppercase tracking-wider">
                <Droplets className="w-3 h-3 text-cyan-500" />Hydration
              </p>
              <p className="text-xs text-[#6B7280]">{meal.hydration_reminder}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-[14px] p-3">
              <p className="text-[11px] font-bold text-[#6B7280] mb-1.5 flex items-center gap-1.5 uppercase tracking-wider">
                <Beef className="w-3 h-3 text-rose-400" />Protein Source
              </p>
              <p className="text-xs text-[#6B7280]">{meal.protein_source}</p>
            </div>
            <div className="bg-white border border-[#E5E7EB] rounded-[14px] p-3">
              <p className="text-[11px] font-bold text-[#6B7280] mb-1.5 flex items-center gap-1.5 uppercase tracking-wider">
                <Zap className="w-3 h-3 text-amber-500" />Micronutrients
              </p>
              <div className="flex flex-wrap gap-1">
                {meal.micronutrients.map((m, i) => (
                  <span key={i} className="text-[11px] bg-violet-50 border border-violet-100 text-violet-700 rounded-full px-2 py-0.5">{m}</span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── DayCard — mirrors AIPlans DayCard exactly ───────────────────────────────
function DayCard({ planDay, index, isExpanded, onToggle }: {
  planDay: MealPlanDay; index: number; isExpanded: boolean; onToggle: () => void;
}) {
  const accent = DAY_ACCENT[index % DAY_ACCENT.length];
  const t = planDay.daily_totals;
  const dayAbbrev = planDay.day.slice(0, 3).toUpperCase();
  const mealCount = MEAL_SLOTS.filter((s) => planDay.meals[s.key as MealSlotKey]).length;
  // Intensity chip: ratio of day calories vs 2000 kcal target
  const calPct = Math.min(100, Math.round((t.calories / 2000) * 100));

  return (
    <div
      className={`bg-white border rounded-[20px] overflow-hidden transition-all duration-300 ${
        isExpanded
          ? 'border-[#10B981]/30 shadow-[0_8px_32px_-4px_rgba(16,185,129,0.12)] ring-1 ring-[#10B981]/10'
          : 'border-[#E5E7EB] shadow-[0_2px_12px_-2px_rgba(17,24,39,0.06)] hover:shadow-[0_8px_28px_-4px_rgba(17,24,39,0.12)] hover:border-[#D1D5DB] hover:-translate-y-0.5'
      }`}
      style={{ transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease' }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#10B981]/40 focus-visible:ring-offset-2"
      >
        <div className="p-5 pb-4">
          {/* Top row — day badge + name + calories + chevron (mirrors AIPlans) */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-12 h-12 rounded-[14px] flex flex-col items-center justify-center shrink-0 ${accent.iconBg}`}>
                <span className={`text-[11px] font-extrabold leading-none ${accent.iconText}`}>{dayAbbrev}</span>
                <span className={`text-[13px] font-black leading-none mt-0.5 ${accent.iconText}`}>{index + 1}</span>
              </div>
              <div className="min-w-0">
                <p className="font-bold text-[#111827] text-[15px] leading-snug">{planDay.day}</p>
                <p className="text-sm text-[#6B7280] mt-0.5">{mealCount} meals</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 pt-0.5">
              <span className="text-xs font-bold text-orange-600 bg-orange-50 border border-orange-100 px-2.5 py-1 rounded-lg whitespace-nowrap">
                🔥 {t.calories} kcal
              </span>
              <div className={`w-7 h-7 rounded-lg border flex items-center justify-center transition-colors duration-200 ${
                isExpanded ? 'bg-[#F0FDF4] border-[#10B981]/30' : 'bg-[#F9FAFB] border-[#E5E7EB]'
              }`}>
                {isExpanded
                  ? <ChevronUp className="w-3.5 h-3.5 text-[#10B981]" />
                  : <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />}
              </div>
            </div>
          </div>

          {/* Summary stats — mirrors AIPlans workout stats grid */}
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Beef className="w-3.5 h-3.5 text-blue-500 shrink-0" />
              <span className="font-semibold text-[#111827]">{t.protein_g}g</span> protein
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Wheat className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span className="font-semibold text-[#111827]">{t.carbs_g}g</span> carbs
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Cookie className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="font-semibold text-[#111827]">{t.fat_g}g</span> fat
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[#6B7280]">
              <Droplets className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
              <span className="font-semibold text-[#111827]">{Math.round(t.water_intake_ml / 100) / 10}L</span> water
            </div>
          </div>

          {/* Intensity chip — mirrors AIPlans caloriesPct chip */}
          <div className="mt-3 flex items-center gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
              {calPct}% of daily target
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-green-700 bg-green-50 border border-green-100 rounded-full px-2.5 py-1">
              <Leaf className="w-3 h-3" />{t.fiber_g}g fiber
            </span>
          </div>

          {/* Bottom action row — mirrors AIPlans View Workout + Expand */}
          <div className="mt-4 flex items-center gap-2">
            <button
              onClick={(e) => { e.stopPropagation(); onToggle(); }}
              className="flex-1 flex items-center justify-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-xl py-2 hover:bg-[#DCFCE7] transition-colors duration-150"
            >
              <Utensils className="w-3 h-3" />View Meals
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

      {/* Expanded content — mirrors AIPlans expandable section */}
      {isExpanded && (
        <div className="border-t border-[#F3F4F6] bg-[#FAFAFA] px-5 py-5 space-y-5">
          {/* Daily totals summary */}
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2.5 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-orange-400" />Daily Totals
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {[
                { icon: Flame,    label: 'Calories', value: String(t.calories),                              color: 'text-orange-600', bg: 'bg-orange-50 border-orange-100' },
                { icon: Beef,     label: 'Protein',  value: `${t.protein_g}g`,                              color: 'text-blue-600',   bg: 'bg-blue-50 border-blue-100'     },
                { icon: Droplets, label: 'Water',    value: `${Math.round(t.water_intake_ml / 100) / 10}L`, color: 'text-cyan-600',   bg: 'bg-cyan-50 border-cyan-100'     },
                { icon: Leaf,     label: 'Fiber',    value: `${t.fiber_g}g`,                                color: 'text-green-600',  bg: 'bg-green-50 border-green-100'   },
              ].map((n) => (
                <div key={n.label} className={`border rounded-[12px] px-3 py-2 text-center ${n.bg}`}>
                  <n.icon className={`w-3.5 h-3.5 ${n.color} mx-auto mb-1`} />
                  <p className={`text-sm font-bold ${n.color}`}>{n.value}</p>
                  <p className="text-[11px] text-[#6B7280]">{n.label}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Micronutrients */}
          {((t.vitamin_summary?.length ?? 0) > 0 || (t.mineral_summary?.length ?? 0) > 0) && (
            <div>
              <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-2 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-amber-400" />Micronutrients
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {t.vitamin_summary?.map((v, i) => (
                  <span key={i} className="text-[11px] bg-purple-50 border border-purple-100 text-purple-700 rounded-full px-2.5 py-0.5">✦ {v}</span>
                ))}
                {t.mineral_summary?.map((m, i) => (
                  <span key={i} className="text-[11px] bg-teal-50 border border-teal-100 text-teal-700 rounded-full px-2.5 py-0.5">◆ {m}</span>
                ))}
              </div>
            </div>
          )}

          {/* Vertical meal list — mirrors AIPlans exercise list */}
          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-widest text-[#6B7280] mb-3 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#10B981]" />Meals
            </h4>
            <div className="grid gap-2.5">
              {MEAL_SLOTS.map((slot, si) => {
                const meal = planDay.meals[slot.key as MealSlotKey];
                if (!meal) return null;
                return <MealCard key={slot.key} slot={slot} meal={meal} index={si} />;
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Weekly Summary — shopping list + prep tips ───────────────────────────────
function WeeklySummary({ plan, memberName }: { plan: StructuredMealPlan; memberName?: string }) {
  const ws = plan.weekly_summary;
  const [showList, setShowList] = useState(false);
  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-sm overflow-hidden">
      <div className="px-5 py-4 border-b border-[#F3F4F6]">
        <h3 className="font-bold text-[#111827] flex items-center gap-2 text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
          <Star className="w-4 h-4 text-[#10B981]" />Weekly Summary {memberName && `· ${memberName}`}
        </h3>
      </div>
      <div className="p-5 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {[
            { icon: Flame,   label: 'Avg Calories', value: String(ws.avg_calories),  unit: 'kcal', color: 'text-orange-600', bg: 'bg-orange-50 border-orange-100'  },
            { icon: Beef,    label: 'Avg Protein',  value: `${ws.avg_protein_g}`,    unit: 'g',    color: 'text-blue-600',   bg: 'bg-blue-50 border-blue-100'      },
            { icon: Wheat,   label: 'Avg Carbs',    value: `${ws.avg_carbs_g}`,      unit: 'g',    color: 'text-amber-600',  bg: 'bg-amber-50 border-amber-100'    },
            { icon: Cookie,  label: 'Avg Fat',      value: `${ws.avg_fat_g}`,        unit: 'g',    color: 'text-rose-600',   bg: 'bg-rose-50 border-rose-100'      },
            { icon: Leaf,    label: 'Avg Fiber',    value: `${ws.avg_fiber_g}`,      unit: 'g',    color: 'text-green-600',  bg: 'bg-green-50 border-green-100'    },
          ].map((m) => (
            <div key={m.label} className={`border rounded-[14px] px-3 py-3 text-center ${m.bg}`}>
              <m.icon className={`w-4 h-4 ${m.color} mx-auto mb-1.5`} />
              <p className={`text-lg font-bold ${m.color}`}>{m.value}<span className="text-xs font-medium ml-0.5">{m.unit}</span></p>
              <p className="text-[11px] text-[#6B7280] mt-0.5">{m.label}</p>
            </div>
          ))}
        </div>
        <div className="bg-[#F0FDF4] border border-[#A7F3D0] rounded-[16px] p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#ECFDF5] flex items-center justify-center">
              <ShoppingCart className="w-5 h-5 text-[#10B981]" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#10B981] uppercase tracking-wider">Estimated Grocery Cost</p>
              <p className="text-xl font-bold text-[#111827]">{ws.estimated_grocery_cost}</p>
            </div>
          </div>
          <span className="text-[11px] text-[#10B981] font-medium bg-white border border-[#A7F3D0] rounded-full px-3 py-1">Weekly</span>
        </div>
        <div>
          <button type="button"
            className="flex items-center gap-2 text-sm font-semibold text-[#111827] mb-3 w-full hover:text-[#10B981] transition-colors"
            onClick={() => setShowList(!showList)}>
            <ShoppingCart className="w-4 h-4 text-[#10B981]" />Shopping List
            <span className="text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5 ml-1">{ws.shopping_list?.length || 0} items</span>
            {showList ? <ChevronUp className="w-4 h-4 ml-auto" /> : <ChevronDown className="w-4 h-4 ml-auto" />}
          </button>
          {showList && (ws.shopping_list?.length ?? 0) > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {ws.shopping_list.map((item, i) => (
                <div key={i} className="flex items-center gap-2 bg-[#F9FAFB] border border-[#E5E7EB] rounded-xl px-3 py-2 text-sm">
                  <span className="w-5 h-5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#10B981] text-[10px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
                  <span className="text-[#111827]">{item}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {(ws.meal_prep_tips?.length ?? 0) > 0 && (
          <div>
            <p className="text-sm font-bold text-[#111827] mb-3 flex items-center gap-2" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              <ChefHat className="w-4 h-4 text-[#10B981]" />Meal Prep Tips
            </p>
            <div className="space-y-2">
              {ws.meal_prep_tips.map((tip, i) => (
                <div key={i} className="flex gap-2.5 text-sm text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-[14px] p-3">
                  <span className="text-[#10B981] font-bold shrink-0">{i + 1}.</span>
                  <span>{tip}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Archive Panel ────────────────────────────────────────────────────────────
function ArchivePanel({ memberId, onClose }: { memberId: string; onClose: () => void }) {
  const [archives] = useState<ArchivedMealWeek[]>(() => loadMealArchive(memberId));
  const [selected, setSelected] = useState<ArchivedMealWeek | null>(null);
  const [expandedDays, setExpandedDays] = useState<Set<number>>(new Set());

  return (
    <div className="bg-white border border-[#E5E7EB] rounded-[20px] shadow-sm overflow-hidden">
      <div className="flex items-center justify-between px-5 py-4 border-b border-[#F3F4F6]">
        {selected ? (
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSelected(null)}
              className="text-xs font-medium text-[#6B7280] hover:text-[#111827] transition-colors">← Back</button>
            <div>
              <h3 className="font-bold text-[#111827] text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{selected.theme}</h3>
              <p className="text-xs text-[#6B7280]">{selected.generated_at ? new Date(selected.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'}</p>
            </div>
          </div>
        ) : (
          <h3 className="font-bold text-[#111827] flex items-center gap-2 text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
            <History className="w-4 h-4 text-[#10B981]" />Meal Plan History
            {archives.length > 0 && <span className="text-[11px] font-bold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">{archives.length}</span>}
          </h3>
        )}
        <button type="button" onClick={onClose}
          className="w-8 h-8 rounded-xl bg-[#F9FAFB] border border-[#E5E7EB] flex items-center justify-center hover:bg-[#F3F4F6] transition-colors">
          <X className="w-4 h-4 text-[#6B7280]" />
        </button>
      </div>
      {archives.length === 0 ? (
        <div className="text-center py-10 px-5">
          <History className="w-10 h-10 text-[#D1D5DB] mx-auto mb-3" />
          <p className="text-sm font-medium text-[#111827]">No previous plans archived</p>
          <p className="text-xs text-[#6B7280] mt-1">When you regenerate a plan, the current one is saved here.</p>
        </div>
      ) : selected ? (
        <div className="p-4 space-y-3 max-h-[60vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            {selected.meal_plan.days.map((d, i) => (
              <DayCard key={d.day} planDay={d} index={i}
                isExpanded={expandedDays.has(i)}
                onToggle={() => setExpandedDays((prev) => {
                  const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n;
                })} />
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#F3F4F6]">
          {archives.map((week, wi) => (
            <button key={week.plan_id} type="button"
              className="w-full text-left px-5 py-4 hover:bg-[#F9FAFB] transition-colors"
              onClick={() => { setSelected(week); setExpandedDays(new Set()); }}>
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="font-bold text-[#111827] text-sm">Week {wi + 1}</span>
                    <span className="text-[11px] font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-2 py-0.5">{week.theme}</span>
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    {week.generated_at ? new Date(week.generated_at).toLocaleDateString('en-IN', { dateStyle: 'medium' }) : '—'}
                    {' '}· {week.meal_plan.days.length} days
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-base font-bold text-[#111827]">{week.meal_plan.weekly_summary?.avg_calories || '—'}</p>
                  <p className="text-[11px] text-[#6B7280]">avg kcal</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {week.meal_plan.days.slice(0, 7).map((d, i) => {
                  const acc = DAY_ACCENT[i % DAY_ACCENT.length];
                  return (
                    <span key={d.day} className={`text-[11px] font-bold px-2 py-1 rounded-lg ${acc.iconBg} ${acc.iconText}`}>
                      {d.day.slice(0, 3)}
                    </span>
                  );
                })}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Generating Overlay — mirrors AIPlans ────────────────────────────────────
function GeneratingOverlay() {
  const [msgIdx, setMsgIdx] = useState(0);
  const msgs = [
    'Analysing nutrition profile…','Calculating daily calorie targets…',
    'Selecting protein sources…','Balancing macro ratios…',
    'Choosing seasonal vegetables…','Planning hydration schedule…',
    'Optimising micronutrient coverage…','Building grocery list…',
    'Finalising your 7-day plan…',
  ];
  useEffect(() => {
    const t = setInterval(() => setMsgIdx((i) => (i + 1) % msgs.length), 1800);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="fixed inset-0 z-50 bg-white/80 backdrop-blur-md flex flex-col items-center justify-center gap-6">
      <div className="w-20 h-20 rounded-[22px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
        <Apple className="w-10 h-10 text-white animate-pulse" />
      </div>
      <div className="text-center space-y-2">
        <h3 className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>AI Nutrition Coach</h3>
        <p className="text-[#6B7280] text-sm max-w-xs">{msgs[msgIdx]}</p>
      </div>
      <div className="flex gap-1.5">
        {[0,1,2,3].map((i) => (
          <div key={i} className="w-2 h-2 rounded-full bg-[#10B981] animate-bounce" style={{ animationDelay: `${i * 150}ms` }} />
        ))}
      </div>
    </div>
  );
}

// ─── Main Component — mirrors AIPlans main component exactly ─────────────────
export default function AiMeals() {
  const [searchParams] = useSearchParams();
  const planRef = useRef<HTMLDivElement>(null);

  // ── State (all logic unchanged) ──────────────────────────────────────────
  const [members, setMembers]               = useState<MemberListItem[]>([]);
  const [selectedId, setSelectedId]         = useState('');
  const [planData, setPlanData]             = useState<MealPlanResponse | null>(null);
  const [historyItems, setHistoryItems]     = useState<MealPlanHistoryItem[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(true);
  const [loadingPlan, setLoadingPlan]       = useState(false);
  const [generating, setGenerating]         = useState(false);
  // Set<number> — same pattern as AIPlans expandedDays
  const [expandedDays, setExpandedDays]     = useState<Set<number>>(new Set([0]));
  const [showProfile, setShowProfile]       = useState(false);
  const [showArchive, setShowArchive]       = useState(false);
  const [nutritionProfile, setNutritionProfile] = useState<NutritionProfile>({});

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

  const loadPlan = useCallback(async (id: string) => {
    if (!isValidId(id)) return;
    setLoadingPlan(true); setPlanData(null);
    try {
      const res = await mealPlanService.get(id);
      setPlanData(res.data ?? null);
      const p = res.data?.profile;
      if (p) setNutritionProfile(p);
    } catch { setPlanData(null); } finally { setLoadingPlan(false); }
  }, []);

  const loadHistory = useCallback(async (id: string) => {
    if (!isValidId(id)) return;
    try { const res = await mealPlanService.getHistory(id); setHistoryItems(res.data ?? []); }
    catch { setHistoryItems([]); }
  }, []);

  useEffect(() => {
    if (isValidId(selectedId)) { loadPlan(selectedId); loadHistory(selectedId); }
    else { setPlanData(null); setHistoryItems([]); }
  }, [selectedId, loadPlan, loadHistory]);

  const handleGenerate = async () => {
    if (!isValidId(selectedId)) { toast.error('Select a member first.'); return; }
    if (planData) archiveMealWeek(selectedId, planData);
    setGenerating(true);
    try {
      const res = await mealPlanService.generate({ member_id: selectedId.trim(), nutrition_profile: nutritionProfile });
      setPlanData(res.data ?? null);
      setExpandedDays(new Set([0]));
      await loadHistory(selectedId);
      toast.success('AI meal plan generated!', { description: `Theme: ${res.data?.meal_plan?.theme || 'Custom'}. Previous plan archived.` });
      setTimeout(() => planRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 200);
    } catch (err: unknown) {
      toast.error('Failed to generate', { description: (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail });
    } finally { setGenerating(false); }
  };

  const handleExport = () => {
    if (!planData?.meal_plan?.days) { toast.error('No plan to export.'); return; }
    const member = members.find((m) => m.id === selectedId);
    const rows = planData.meal_plan.days.flatMap((d) =>
      MEAL_SLOTS.map((s) => {
        const m = d.meals[s.key as MealSlotKey];
        return m ? { day: d.day, meal: s.label, name: m.name, calories: `${m.calories} kcal`, protein: `${m.protein_g}g`, carbs: `${m.carbs_g}g`, fat: `${m.fat_g}g` } : null;
      }).filter(Boolean) as Record<string, string>[]
    );
    exportToPdf(rows,
      [{ header: 'Day', key: 'day' }, { header: 'Meal', key: 'meal' }, { header: 'Name', key: 'name' },
       { header: 'Calories', key: 'calories' }, { header: 'Protein', key: 'protein' }, { header: 'Carbs', key: 'carbs' }, { header: 'Fat', key: 'fat' }],
      { title: `AI Nutrition Plan — ${planData.meal_plan.theme}`, subtitle: `Member: ${member?.name} · Goal: ${planData.profile?.goal || '—'}`,
        generatedAt: planData.generated_at ? new Date(planData.generated_at) : new Date(), footer: `GymPoint AI Nutrition Coach — ${member?.name}` },
      `AI_Meals_${member?.name?.replace(/\s+/g, '_')}`
    );
    toast.success('PDF exported!');
  };

  const selectedMember  = members.find((m) => m.id === selectedId);
  const hasPlan         = !loadingPlan && !!planData?.meal_plan?.days?.length;
  const canGenerate     = isValidId(selectedId) && !generating && !loadingMembers;
  const archiveCount    = isValidId(selectedId) ? loadMealArchive(selectedId).length : 0;
  const mealPlan        = planData?.meal_plan;
  const weeklyStats     = useMemo(() => mealPlan?.weekly_summary ?? null, [mealPlan]);

  // Derived stat values for header StatCards — mirrors AIPlans totalCalories etc.
  const totalMeals      = mealPlan ? mealPlan.days.length * MEAL_SLOTS.length : 0;
  const avgCalories     = weeklyStats?.avg_calories ?? 0;
  const avgProtein      = weeklyStats ? `${weeklyStats.avg_protein_g}g` : '—';
  const avgCarbs        = weeklyStats ? `${weeklyStats.avg_carbs_g}g` : '—';

  return (
    <DashboardLayout>
      {generating && <GeneratingOverlay />}

      {/* ── Hero Header — mirrors AIPlans header exactly ────────────────── */}
      <div className="mb-8">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          {/* Left */}
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-[16px] bg-[#10B981] flex items-center justify-center shrink-0 shadow-[0_8px_24px_-4px_rgba(16,185,129,0.35)]">
              <Apple className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <h1 className="font-bold text-[#111827] text-xl leading-tight" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  🥗 AI Nutrition Coach
                </h1>
                <span className="text-[11px] font-semibold text-[#10B981] bg-[#ECFDF5] border border-[#A7F3D0] rounded-full px-2 py-0.5">AI Powered</span>
              </div>
              {selectedMember ? (
                <p className="text-sm text-[#6B7280]">
                  Personalized AI meal plan for <span className="font-semibold text-[#111827]">{selectedMember.name}</span>
                </p>
              ) : (
                <p className="text-sm text-[#6B7280]">Professional 7-day meal plans powered by AI</p>
              )}
              {hasPlan && mealPlan && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#10B981] bg-[#F0FDF4] border border-[#A7F3D0] rounded-full px-3 py-1">
                    <Trophy className="w-3 h-3" />{mealPlan.theme}
                  </span>
                  {planData?.profile?.goal && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      <Target className="w-3 h-3 text-[#10B981]" />{planData.profile.goal}
                    </span>
                  )}
                  {planData?.profile?.diet_type && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6B7280] bg-[#F9FAFB] border border-[#E5E7EB] rounded-full px-3 py-1">
                      <Leaf className="w-3 h-3 text-green-500" />{planData.profile.diet_type}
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

          {/* Right — StatCards + action buttons, identical layout to AIPlans */}
          <div className="flex flex-col items-end gap-4">
            {hasPlan && weeklyStats && (
              <div className="flex gap-2.5">
                <StatCard icon={<Calendar className="w-4 h-4 text-[#10B981]" />}    value={mealPlan!.days.length} label="Days"     iconBg="bg-[#ECFDF5]" />
                <StatCard icon={<Utensils className="w-4 h-4 text-violet-600" />}   value={totalMeals}            label="Meals"    iconBg="bg-violet-50"  />
                <StatCard icon={<Flame    className="w-4 h-4 text-orange-500" />}   value={avgCalories}           label="Avg kcal" iconBg="bg-orange-50"  />
                <StatCard icon={<Beef     className="w-4 h-4 text-blue-500" />}     value={avgProtein}            label="Protein"  iconBg="bg-blue-50"    />
                <StatCard icon={<Wheat    className="w-4 h-4 text-amber-500" />}    value={avgCarbs}              label="Carbs"    iconBg="bg-amber-50"   />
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
                <button onClick={() => setShowProfile(!showProfile)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                  <User className="w-3.5 h-3.5" />Profile
                </button>
              )}
              {hasPlan && (
                <>
                  <button onClick={() => setShowArchive(!showArchive)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                    <History className="w-3.5 h-3.5" />History
                    {archiveCount > 0 && (
                      <span className="ml-0.5 w-4 h-4 rounded-full bg-[#F3F4F6] text-[10px] font-bold text-[#6B7280] flex items-center justify-center">{archiveCount}</span>
                    )}
                  </button>
                  <button onClick={handleExport}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-9 hover:bg-[#F9FAFB] transition-colors">
                    <Download className="w-3.5 h-3.5" />Export PDF
                  </button>
                </>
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

      {/* ── Profile panel ──────────────────────────────────────────────────── */}
      {showProfile && isValidId(selectedId) && (
        <div className="mb-6">
          <NutritionProfileForm profile={nutritionProfile} onChange={setNutritionProfile} onClose={() => setShowProfile(false)} />
        </div>
      )}

      {/* ── Archive panel ──────────────────────────────────────────────────── */}
      {showArchive && isValidId(selectedId) && (
        <div className="mb-6">
          <ArchivePanel memberId={selectedId} onClose={() => setShowArchive(false)} />
        </div>
      )}

      {/* ── Loading: members ───────────────────────────────────────────────── */}
      {loadingMembers && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">Loading members…</span>
        </div>
      )}

      {/* ── Empty: no members ──────────────────────────────────────────────── */}
      {!loadingMembers && members.length === 0 && (
        <div className="flex flex-col items-center gap-4 py-24 text-center">
          <div className="w-16 h-16 rounded-[18px] bg-[#F3F4F6] flex items-center justify-center">
            <AlertCircle className="w-8 h-8 text-[#D1D5DB]" />
          </div>
          <div>
            <p className="font-semibold text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No members found</p>
            <p className="text-sm text-[#6B7280] mt-1">Add members to generate AI meal plans.</p>
          </div>
        </div>
      )}

      {/* ── Loading: plan ──────────────────────────────────────────────────── */}
      {!loadingMembers && loadingPlan && (
        <div className="flex items-center justify-center gap-2.5 py-20 text-[#6B7280]">
          <Loader2 className="w-5 h-5 animate-spin text-[#10B981]" />
          <span className="text-sm">Loading meal plan…</span>
        </div>
      )}

      {/* ── Empty: no plan ─────────────────────────────────────────────────── */}
      {!loadingMembers && !loadingPlan && !hasPlan && isValidId(selectedId) && (
        <div className="flex flex-col items-center gap-6 py-24 text-center">
          <div className="w-24 h-24 rounded-[28px] bg-[#10B981] flex items-center justify-center shadow-[0_20px_60px_-10px_rgba(16,185,129,0.4)]">
            <Apple className="w-12 h-12 text-white" />
          </div>
          <div className="space-y-2">
            <p className="font-bold text-xl text-[#111827]" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              No meal plan for {selectedMember?.name}
            </p>
            <p className="text-sm text-[#6B7280] max-w-sm">Set up a nutrition profile for maximum personalisation, then generate a complete 7-day AI plan.</p>
          </div>
          <div className="flex gap-3">
            <button onClick={() => setShowProfile(true)}
              className="inline-flex items-center gap-2 text-sm font-semibold text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-4 py-2.5 hover:bg-[#F9FAFB] transition-colors">
              <User className="w-4 h-4" />Setup Profile
            </button>
            <button onClick={handleGenerate} disabled={!canGenerate}
              className="inline-flex items-center gap-2 text-sm font-semibold text-white bg-[#10B981] rounded-xl px-6 py-2.5 shadow-[0_4px_14px_-2px_rgba(16,185,129,0.4)] hover:bg-[#059669] transition-colors disabled:opacity-50">
              <Apple className="w-4 h-4" />Generate Plan
            </button>
          </div>
        </div>
      )}

      {/* ── Plan content — mirrors AIPlans plan content exactly ────────────── */}
      {hasPlan && mealPlan && (
        <div ref={planRef} className="space-y-6">

          {/* Expand / Collapse controls — identical to AIPlans */}
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-[#111827] text-base" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
              7-Day Meal Plan
              <span className="ml-2 text-sm font-normal text-[#6B7280]">· {mealPlan.days.length} days</span>
            </h2>
            <div className="flex gap-1">
              <button
                className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-40"
                disabled={expandedDays.size === mealPlan.days.length}
                onClick={() => setExpandedDays(new Set(mealPlan.days.map((_, i) => i)))}
              >
                Expand all
              </button>
              <button
                className="text-xs font-medium text-[#6B7280] bg-white border border-[#E5E7EB] rounded-xl px-3 h-8 hover:bg-[#F9FAFB] transition-colors disabled:opacity-40"
                disabled={expandedDays.size === 0}
                onClick={() => setExpandedDays(new Set())}
              >
                Collapse all
              </button>
            </div>
          </div>

          {/* 2-col responsive grid — identical to AIPlans */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {mealPlan.days.map((d, i) => (
              <DayCard
                key={d.day}
                planDay={d}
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

          {/* Weekly Summary */}
          {mealPlan.weekly_summary && (
            <WeeklySummary plan={mealPlan} memberName={selectedMember?.name} />
          )}

        </div>
      )}
    </DashboardLayout>
  );
}
