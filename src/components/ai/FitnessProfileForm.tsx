import { type FitnessProfile } from '@/services/endpoints';
import { Button } from '@/components/ui/button';
import { X, User } from 'lucide-react';

interface Props {
  profile: FitnessProfile;
  onChange: (p: FitnessProfile) => void;
  onClose: () => void;
}

const field = (
  label: string,
  key: keyof FitnessProfile,
  type: 'text' | 'number' | 'select',
  options: string[] | null,
  profile: FitnessProfile,
  onChange: (p: FitnessProfile) => void,
  placeholder?: string,
) => (
  <div key={key} className="space-y-1">
    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{label}</label>
    {type === 'select' && options ? (
      <select
        className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        value={String(profile[key] ?? '')}
        onChange={(e) => onChange({ ...profile, [key]: e.target.value })}
      >
        <option value="">Select…</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    ) : (
      <input
        type={type}
        placeholder={placeholder || ''}
        className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
        value={String(profile[key] ?? '')}
        onChange={(e) => onChange({
          ...profile,
          [key]: type === 'number' ? (e.target.value ? Number(e.target.value) : undefined) : e.target.value,
        })}
      />
    )}
  </div>
);

export default function FitnessProfileForm({ profile, onChange, onClose }: Props) {
  return (
    <div className="bg-card border border-border rounded-2xl shadow-card p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
            <User className="w-4 h-4 text-primary-foreground" />
          </div>
          <div>
            <h3 className="font-display font-bold text-foreground">Fitness Profile</h3>
            <p className="text-xs text-muted-foreground">Used to personalise the AI plan generation</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}><X className="w-4 h-4" /></Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
        {field('Age', 'age', 'number', null, profile, onChange, 'e.g. 28')}
        {field('Gender', 'gender', 'select', ['Male', 'Female', 'Other'], profile, onChange)}
        {field('Height', 'height', 'text', null, profile, onChange, 'e.g. 175cm')}
        {field('Weight', 'weight', 'text', null, profile, onChange, 'e.g. 75kg')}
        {field('BMI', 'bmi', 'number', null, profile, onChange, 'e.g. 24.5')}
        {field('Body Fat %', 'body_fat_pct', 'text', null, profile, onChange, 'e.g. 18%')}
        {field('Experience', 'experience', 'select', ['Beginner', 'Intermediate', 'Advanced'], profile, onChange)}
        {field('Activity Level', 'activity_level', 'select', [
          'Sedentary', 'Lightly active', 'Moderately active', 'Very active', 'Extremely active',
        ], profile, onChange)}
        {field('Equipment', 'equipment', 'select', [
          'Full gym', 'Dumbbells only', 'Barbell & rack', 'Resistance bands', 'Bodyweight only', 'Home gym',
        ], profile, onChange)}
        {field('Location', 'workout_location', 'select', ['Gym', 'Home', 'Outdoor', 'Hotel gym'], profile, onChange)}
        {field('Workout Days/Week', 'workout_days', 'number', null, profile, onChange, '1-7')}
        {field('Duration (min)', 'workout_duration', 'text', null, profile, onChange, 'e.g. 60')}
        {field('Sleep (hrs)', 'sleep_hours', 'text', null, profile, onChange, 'e.g. 7-8')}
        {field('Water Intake', 'water_intake', 'text', null, profile, onChange, 'e.g. 2-3 litres')}
      </div>

      <div className="mt-4 grid sm:grid-cols-2 gap-4">
        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Fitness Goal</label>
          <textarea
            rows={2}
            placeholder="e.g. Build muscle and reduce body fat"
            className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            value={profile.fitness_goal ?? ''}
            onChange={(e) => onChange({ ...profile, fitness_goal: e.target.value })}
          />
        </div>
        <div className="space-y-1">
          <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Medical Conditions / Injuries</label>
          <textarea
            rows={2}
            placeholder="e.g. Lower back pain, knee injury"
            className="w-full text-sm bg-background border border-border rounded-lg px-3 py-2 text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
            value={profile.medical_conditions ?? ''}
            onChange={(e) => onChange({ ...profile, medical_conditions: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onClose}>Done</Button>
      </div>
    </div>
  );
}
