import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Apple, Droplets, Flame, Beef, Wheat, Cookie, Loader2, Brain, RefreshCw } from 'lucide-react';
import { aiService } from '@/services/endpoints';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────
type MealDay = { day: string; meals: string };

type ParsedMeal = {
  time: string;
  name: string;
  items: string[];
  calories: number;
  protein: number;
  done: boolean;
};

// ── Helpers ───────────────────────────────────────────────────────────────────
// Standard meal slot names derived from the day's meal text
const MEAL_SLOTS = [
  { name: 'Breakfast', time: '7:30 AM' },
  { name: 'Mid-Morning Snack', time: '10:30 AM' },
  { name: 'Lunch', time: '1:00 PM' },
  { name: 'Pre-Workout', time: '4:30 PM' },
  { name: 'Dinner', time: '7:30 PM' },
  { name: 'Before Bed', time: '9:30 PM' },
];

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Convert a raw meals string for one day into a list of ParsedMeal objects.
 * The AI stores meals as a pipe/comma/newline-separated list.
 */
function parseMealsForDay(raw: string): ParsedMeal[] {
  const segments = raw
    .split(/[|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return segments.map((seg, i) => {
    const slot = MEAL_SLOTS[i] ?? { name: `Meal ${i + 1}`, time: '—' };
    // Items = comma-separated within this segment
    const items = seg.split(',').map((s) => s.trim()).filter(Boolean);
    // Rough calorie/protein estimate: 350 kcal / 25g protein per slot (display only)
    const calories = 300 + i * 40;
    const protein = 20 + i * 4;
    // Mark as "done" if the meal time has already passed today
    const [timePart, meridiem] = slot.time !== '—' ? slot.time.split(' ') : ['0:00', 'AM'];
    let [h, m] = timePart.split(':').map(Number);
    if (meridiem === 'PM' && h !== 12) h += 12;
    if (meridiem === 'AM' && h === 12) h = 0;
    const slotMinutes = h * 60 + m;
    const done = nowMinutes > slotMinutes;

    return { time: slot.time, name: slot.name, items, calories, protein, done };
  });
}

// Fixed macro targets (goal-independent display targets)
const MACRO_CONFIG = [
  { key: 'calories', label: 'calories', target: 2400, unit: '' as const, icon: Flame, color: 'text-destructive' },
  { key: 'protein', label: 'protein', target: 160, unit: 'g' as const, icon: Beef, color: 'text-primary' },
  { key: 'carbs', label: 'carbs', target: 280, unit: 'g' as const, icon: Wheat, color: 'text-secondary' },
  { key: 'fats', label: 'fats', target: 70, unit: 'g' as const, icon: Cookie, color: 'text-accent-foreground' },
  { key: 'water', label: 'water', target: 8, unit: 'glasses' as const, icon: Droplets, color: 'text-secondary' },
] as const;

// ── Component ─────────────────────────────────────────────────────────────────
export default function MealPlans() {
  const [meals, setMeals] = useState<ParsedMeal[]>([]);
  const [mealDays, setMealDays] = useState<MealDay[]>([]);
  const [goal, setGoal] = useState<string | null>(null);
  const [generatedAt, setGeneratedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [noPlan, setNoPlan] = useState(false);

  // Track toggled "done" state per meal index (session only)
  const [doneOverride, setDoneOverride] = useState<Record<number, boolean>>({});

  const todayShort = DAY_SHORT[new Date().getDay()];

  const load = async () => {
    setLoading(true);
    setNoPlan(false);
    setDoneOverride({});
    try {
      const res = await aiService.getMyPlan();
      const plan = res.data?.plan;
      if (!plan) { setNoPlan(true); return; }

      const parsed = plan.meal_plan_parsed;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        if (plan.meal_plan) {
          // Treat the whole string as today's meals
          setMeals(parseMealsForDay(plan.meal_plan));
          setMealDays([{ day: todayShort, meals: plan.meal_plan }]);
        } else {
          setNoPlan(true);
          return;
        }
      } else {
        setMealDays(parsed);
        // Show today's meals, fallback to first day
        const todayEntry = parsed.find((d) => d.day === todayShort) ?? parsed[0];
        setMeals(parseMealsForDay(todayEntry.meals));
      }
      setGoal(plan.goal);
      setGeneratedAt(plan.generated_at);
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 402) {
        setNoPlan(true);
      } else {
        toast.error('Failed to load meal plan');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  // Compute macro progress from meals that are "done"
  const doneMeals = meals.filter((m, i) =>
    doneOverride[i] !== undefined ? doneOverride[i] : m.done,
  );
  const consumedCalories = doneMeals.reduce((s, m) => s + m.calories, 0);
  const consumedProtein = doneMeals.reduce((s, m) => s + m.protein, 0);
  // Rough carbs/fats/water estimates from consumed meals
  const consumedCarbs = Math.round(consumedCalories * 0.45 / 4); // 45% carbs at 4kcal/g
  const consumedFats = Math.round(consumedCalories * 0.25 / 9);   // 25% fat at 9kcal/g
  const consumedWater = Math.min(8, doneMeals.length);

  const macroValues: Record<string, number> = {
    calories: consumedCalories,
    protein: consumedProtein,
    carbs: consumedCarbs,
    fats: consumedFats,
    water: consumedWater,
  };

  const toggleDone = (i: number) => {
    setDoneOverride((prev) => ({ ...prev, [i]: !(prev[i] !== undefined ? prev[i] : meals[i]?.done) }));
  };

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">My Meal Plan</h2>
          <p className="text-muted-foreground text-sm">
            {goal ? `AI nutrition plan — goal: ${goal}` : 'AI-powered nutrition plan tailored for your goals'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground py-12">
          <Loader2 className="w-5 h-5 animate-spin" /> Loading your meal plan…
        </div>
      )}

      {!loading && noPlan && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
            <Brain className="w-8 h-8 text-primary-foreground" />
          </div>
          <p className="text-foreground font-medium text-lg">No meal plan yet</p>
          <p className="text-sm text-muted-foreground max-w-xs">
            Ask your gym admin or trainer to generate an AI plan for you.
          </p>
        </div>
      )}

      {!loading && !noPlan && (
        <>
          {/* Macro tracker — same layout as original */}
          <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-3 mb-6">
            {MACRO_CONFIG.map((m) => {
              const current = macroValues[m.key] ?? 0;
              const pct = Math.min(100, Math.round((current / m.target) * 100));
              return (
                <div key={m.key} className="bg-card border border-border rounded-xl p-4 shadow-card">
                  <div className="flex items-center gap-2 mb-2">
                    <m.icon className={`w-4 h-4 ${m.color}`} />
                    <span className="text-xs font-medium text-muted-foreground capitalize">{m.label}</span>
                  </div>
                  <p className="text-lg font-bold font-display text-foreground">
                    {current}
                    <span className="text-xs text-muted-foreground font-normal">
                      /{m.target}{m.unit ? ` ${m.unit}` : ' kcal'}
                    </span>
                  </p>
                  <Progress value={pct} className="h-1.5 mt-2" />
                </div>
              );
            })}
          </div>

          {/* Meal timeline — same layout as original, data from AI */}
          <div className="space-y-4">
            {meals.length === 0 ? (
              <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground shadow-card">
                No meals found for today. Check back after a plan is generated.
              </div>
            ) : (
              meals.map((meal, i) => {
                const isDone = doneOverride[i] !== undefined ? doneOverride[i] : meal.done;
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => toggleDone(i)}
                    className={`w-full text-left bg-card border rounded-xl p-5 shadow-card transition-all hover:shadow-md ${
                      isDone ? 'border-primary/30 bg-accent/20' : 'border-border'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            isDone ? 'gradient-primary text-primary-foreground' : 'bg-accent text-accent-foreground'
                          }`}
                        >
                          <Apple className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-display font-semibold text-foreground">{meal.name}</h4>
                          <p className="text-xs text-muted-foreground">{meal.time}</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 sm:ml-0">
                        <Badge variant="secondary">{meal.calories} kcal</Badge>
                        <Badge variant="outline">{meal.protein}g protein</Badge>
                        {isDone && (
                          <Badge className="gradient-primary border-0 text-primary-foreground">Done</Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {meal.items.map((item, j) => (
                        <span
                          key={j}
                          className="text-sm text-muted-foreground bg-accent/50 rounded-lg px-3 py-1"
                        >
                          {item}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Footer: plan info + day selector */}
          {mealDays.length > 1 && (
            <div className="mt-6 bg-card border border-border rounded-xl p-4 shadow-card">
              <p className="text-xs text-muted-foreground mb-2 font-medium">Full weekly plan ({mealDays.length} days):</p>
              <div className="flex flex-wrap gap-2">
                {mealDays.map((d) => (
                  <Badge
                    key={d.day}
                    variant={d.day === todayShort ? 'default' : 'secondary'}
                    className={`cursor-pointer ${d.day === todayShort ? 'gradient-primary border-0 text-primary-foreground' : ''}`}
                    onClick={() => {
                      setDoneOverride({});
                      setMeals(parseMealsForDay(d.meals));
                    }}
                  >
                    {d.day}
                  </Badge>
                ))}
              </div>
              {generatedAt && (
                <p className="text-xs text-muted-foreground mt-2">
                  Plan generated: {new Date(generatedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' })}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </DashboardLayout>
  );
}
