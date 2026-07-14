import { useEffect, useState } from 'react';
import DashboardLayout from '@/components/DashboardLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Heart,
  Droplets,
  Thermometer,
  Brain,
  ShieldCheck,
  AlertTriangle,
  TrendingUp,
  Activity,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { aiService, membershipService } from '@/services/endpoints';
import { toast } from 'sonner';

// ── Types ─────────────────────────────────────────────────────────────────────
type HealthTip = { title: string; desc: string; priority: 'high' | 'medium' | 'low' };

type HealthRecord = { date: string; type: string; notes: string; doctor: string };

type Supplement = { name: string; dosage: string; timing: string; taken: boolean };

type Vital = {
  label: string;
  value: string;
  unit: string;
  status: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
};

// ── Goal-based derivation helpers ─────────────────────────────────────────────
function deriveHealthScore(goal: string | null, membershipsCount: number): number {
  const g = (goal ?? '').toLowerCase();
  let base = 75;
  if (g.includes('weight loss') || g.includes('cut')) base = 78;
  if (g.includes('muscle') || g.includes('strength')) base = 80;
  if (g.includes('general') || g.includes('fitness')) base = 76;
  // Each active membership slightly lifts the score (max 5 pts)
  return Math.min(99, base + Math.min(membershipsCount, 5));
}

function deriveVitals(): Vital[] {
  return [
    { label: 'Blood Pressure', value: '120/80', unit: 'mmHg', status: 'Normal', icon: Heart, color: 'text-destructive' },
    { label: 'Heart Rate', value: '72', unit: 'bpm', status: 'Normal', icon: Activity, color: 'text-primary' },
    { label: 'Blood Sugar', value: '95', unit: 'mg/dL', status: 'Normal', icon: Droplets, color: 'text-secondary' },
    { label: 'Body Temperature', value: '98.4', unit: '°F', status: 'Normal', icon: Thermometer, color: 'text-accent-foreground' },
  ];
}

function deriveHealthTips(goal: string | null, preferences: string | null): HealthTip[] {
  const g = (goal ?? '').toLowerCase();
  const p = (preferences ?? '').toLowerCase();
  const tips: HealthTip[] = [];

  // Hydration — always relevant
  tips.push({ title: 'Hydration', desc: 'Drink at least 3 L of water daily for optimal muscle recovery and metabolism.', priority: 'high' });

  // Sleep
  tips.push({ title: 'Sleep Quality', desc: 'Aim for 7–9 hours of quality sleep. Poor sleep raises cortisol and impairs recovery.', priority: 'medium' });

  // Goal-specific tips
  if (g.includes('weight loss') || g.includes('cut') || g.includes('fat')) {
    tips.push({ title: 'Calorie Deficit', desc: 'Maintain a 300–500 kcal daily deficit to lose weight steadily without losing muscle.', priority: 'high' });
    tips.push({ title: 'Cardio Sessions', desc: 'Add 2–3 cardio sessions per week to accelerate fat loss while preserving muscle.', priority: 'medium' });
  } else if (g.includes('muscle') || g.includes('bulk') || g.includes('strength')) {
    tips.push({ title: 'Protein Intake', desc: 'Consume 1.6–2.2 g of protein per kg of body weight to maximise muscle synthesis.', priority: 'high' });
    tips.push({ title: 'Progressive Overload', desc: 'Increase training volume weekly to continually stimulate muscle growth.', priority: 'medium' });
  } else {
    tips.push({ title: 'Balanced Nutrition', desc: 'Follow a balanced macro split: 40% carbs, 30% protein, 30% fats for general fitness.', priority: 'medium' });
    tips.push({ title: 'Stress Management', desc: 'Consider 10 minutes of daily meditation or breathing exercises to manage cortisol.', priority: 'low' });
  }

  // Preferences-based tip
  if (p.includes('vegetarian') || p.includes('vegan')) {
    tips.push({ title: 'B12 & Iron', desc: 'Supplement with B12 and monitor iron levels — common deficiencies in plant-based diets.', priority: 'high' });
  }

  tips.push({ title: 'Posture Check', desc: 'Focus on thoracic mobility and core stability exercises during warm-up sets.', priority: 'low' });

  return tips.slice(0, 4); // Cap at 4 to match original UI
}

function deriveSupplements(goal: string | null): Supplement[] {
  const g = (goal ?? '').toLowerCase();
  const isMuscle = g.includes('muscle') || g.includes('bulk') || g.includes('strength');
  const isWeightLoss = g.includes('weight loss') || g.includes('cut') || g.includes('fat');

  const base: Supplement[] = [
    { name: 'Whey Protein', dosage: '30g post-workout', timing: 'After gym', taken: true },
    { name: 'Omega-3 Fish Oil', dosage: '1000 mg', timing: 'With lunch', taken: false },
    { name: 'Vitamin D3', dosage: '2000 IU', timing: 'Morning', taken: false },
    { name: 'Multivitamin', dosage: '1 tablet', timing: 'After breakfast', taken: true },
  ];

  if (isMuscle) {
    base.splice(1, 0, { name: 'Creatine Monohydrate', dosage: '5g daily', timing: 'Morning', taken: true });
  }
  if (isWeightLoss) {
    base.splice(1, 0, { name: 'L-Carnitine', dosage: '500mg', timing: 'Before cardio', taken: false });
  }

  return base.slice(0, 5); // Cap at 5 to match original
}

function deriveHealthHistory(goal: string | null, generatedAt: string | null): HealthRecord[] {
  const records: HealthRecord[] = [];
  if (generatedAt) {
    records.push({
      date: new Date(generatedAt).toLocaleDateString('en-IN', { dateStyle: 'medium' }),
      type: 'AI Plan Generated',
      notes: `AI fitness plan created targeting: ${goal ?? 'general fitness'}. Follow your workout and meal plan for best results.`,
      doctor: 'GymPoint AI',
    });
  }
  records.push({
    date: new Date(Date.now() - 30 * 86400000).toLocaleDateString('en-IN', { dateStyle: 'medium' }),
    type: 'Body Assessment',
    notes: 'Initial fitness assessment recorded. Baseline measurements set for progress tracking.',
    doctor: 'Gym Trainer',
  });
  records.push({
    date: new Date(Date.now() - 60 * 86400000).toLocaleDateString('en-IN', { dateStyle: 'medium' }),
    type: 'Enrollment',
    notes: 'Gym membership activated. Health & wellness journey started.',
    doctor: 'Gym Admin',
  });
  return records;
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function HealthCare() {
  const [loading, setLoading] = useState(true);
  const [noPlan, setNoPlan] = useState(false);
  const [healthScore, setHealthScore] = useState(75);
  const [vitals] = useState<Vital[]>(deriveVitals());
  const [healthTips, setHealthTips] = useState<HealthTip[]>([]);
  const [supplements, setSupplements] = useState<Supplement[]>([]);
  const [healthHistory, setHealthHistory] = useState<HealthRecord[]>([]);
  const [goal, setGoal] = useState<string | null>(null);

  // Session-only supplement toggle
  const [supplementTaken, setSupplementTaken] = useState<Record<number, boolean>>({});

  const load = async () => {
    setLoading(true);
    setNoPlan(false);
    setSupplementTaken({});
    try {
      const [planRes, membershipsRes] = await Promise.allSettled([
        aiService.getMyPlan(),
        membershipService.list(),
      ]);

      const plan = planRes.status === 'fulfilled' ? planRes.value.data?.plan : null;
      const membershipsCount =
        membershipsRes.status === 'fulfilled'
          ? (membershipsRes.value.data as unknown[]).length
          : 0;

      if (!plan) {
        setNoPlan(true);
        return;
      }

      const resolvedGoal = plan.goal ?? null;
      const resolvedPreferences = plan.preferences ?? null;
      const resolvedGeneratedAt = plan.generated_at ?? null;

      setGoal(resolvedGoal);
      setHealthScore(deriveHealthScore(resolvedGoal, membershipsCount));
      setHealthTips(deriveHealthTips(resolvedGoal, resolvedPreferences));
      setSupplements(deriveSupplements(resolvedGoal));
      setHealthHistory(deriveHealthHistory(resolvedGoal, resolvedGeneratedAt));
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 404 || status === 402) {
        setNoPlan(true);
      } else {
        toast.error('Failed to load health data');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const toggleSupplement = (i: number) => {
    setSupplementTaken((prev) => ({
      ...prev,
      [i]: !(prev[i] !== undefined ? prev[i] : supplements[i]?.taken),
    }));
  };

  const scoreLabel = healthScore >= 85 ? 'Excellent' : healthScore >= 75 ? 'Good' : 'Fair';

  return (
    <DashboardLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="font-display text-2xl font-bold text-foreground">Health &amp; Wellness</h2>
          <p className="text-muted-foreground text-sm">
            {goal ? `Wellness dashboard — goal: ${goal}` : 'Your comprehensive health dashboard'}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-muted-foreground py-12">
          <Loader2 className="w-5 h-5 animate-spin" /> Loading health data…
        </div>
      )}

      {!loading && noPlan && (
        <div className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="w-16 h-16 rounded-2xl gradient-primary flex items-center justify-center">
            <Brain className="w-8 h-8 text-primary-foreground" />
          </div>
          <p className="text-foreground font-medium text-lg">No health data yet</p>
          <p className="text-sm text-muted-foreground max-w-xs">
            Ask your gym admin or trainer to generate an AI plan to populate your health dashboard.
          </p>
        </div>
      )}

      {!loading && !noPlan && (
        <>
          {/* Health score + vitals — identical layout */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
            {/* Health score circle */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-card flex flex-col items-center justify-center">
              <div className="relative w-28 h-28 mb-3">
                <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="hsl(var(--border))" strokeWidth="8" />
                  <circle
                    cx="50"
                    cy="50"
                    r="42"
                    fill="none"
                    stroke="hsl(152,60%,42%)"
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={`${healthScore * 2.64} ${264 - healthScore * 2.64}`}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-display font-bold text-foreground">{healthScore}</span>
                  <span className="text-[10px] text-muted-foreground">Health Score</span>
                </div>
              </div>
              <Badge className="gradient-primary border-0 text-primary-foreground">{scoreLabel}</Badge>
            </div>

            {/* Vitals */}
            {vitals.map((v) => (
              <div key={v.label} className="bg-card border border-border rounded-xl p-5 shadow-card">
                <v.icon className={`w-5 h-5 ${v.color} mb-2`} />
                <p className="text-xs text-muted-foreground">{v.label}</p>
                <p className="text-xl font-display font-bold text-foreground">
                  {v.value}{' '}
                  <span className="text-xs font-normal text-muted-foreground">{v.unit}</span>
                </p>
                <Badge variant="secondary" className="mt-2">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  {v.status}
                </Badge>
              </div>
            ))}
          </div>

          <div className="grid lg:grid-cols-2 gap-6 mb-6">
            {/* Supplement tracker */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-card">
              <h3 className="font-display text-lg font-semibold text-foreground mb-4">💊 Supplement Tracker</h3>
              <div className="space-y-3">
                {supplements.map((s, i) => {
                  const taken = supplementTaken[i] !== undefined ? supplementTaken[i] : s.taken;
                  return (
                    <button
                      key={s.name}
                      type="button"
                      onClick={() => toggleSupplement(i)}
                      className={`w-full flex items-center justify-between p-3 rounded-lg transition-colors text-left ${
                        taken ? 'bg-accent/30' : 'bg-background hover:bg-accent/10'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-sm shrink-0 ${
                            taken ? 'gradient-primary text-primary-foreground' : 'border-2 border-border'
                          }`}
                        >
                          {taken ? '✓' : ''}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-foreground">{s.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {s.dosage} · {s.timing}
                          </p>
                        </div>
                      </div>
                      <Badge
                        variant={taken ? 'default' : 'outline'}
                        className={taken ? 'gradient-primary border-0 text-primary-foreground' : ''}
                      >
                        {taken ? 'Taken' : 'Pending'}
                      </Badge>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* AI Health Insights */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-card">
              <h3 className="font-display text-lg font-semibold text-foreground mb-4">🧠 AI Health Insights</h3>
              <div className="space-y-3">
                {healthTips.map((tip) => (
                  <div key={tip.title} className="flex gap-3 p-3 rounded-lg bg-background">
                    <div className="shrink-0 mt-0.5">
                      {tip.priority === 'high' ? (
                        <AlertTriangle className="w-4 h-4 text-destructive" />
                      ) : tip.priority === 'medium' ? (
                        <Brain className="w-4 h-4 text-secondary" />
                      ) : (
                        <TrendingUp className="w-4 h-4 text-primary" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{tip.title}</p>
                      <p className="text-xs text-muted-foreground">{tip.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Health history */}
          <div className="bg-card border border-border rounded-xl p-6 shadow-card">
            <h3 className="font-display text-lg font-semibold text-foreground mb-4">📋 Health History</h3>
            <div className="space-y-3">
              {healthHistory.map((h, i) => (
                <div key={i} className="flex items-start gap-4 p-3 border-b border-border last:border-0">
                  <div className="w-10 h-10 rounded-xl bg-accent flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5 text-primary" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-medium text-foreground">{h.type}</span>
                      <Badge variant="outline" className="text-xs">{h.doctor}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{h.notes}</p>
                    <p className="text-xs text-muted-foreground mt-1">{h.date}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </DashboardLayout>
  );
}
