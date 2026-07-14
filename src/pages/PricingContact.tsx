import { Link } from 'react-router-dom';
import PublicLayout from '@/components/PublicLayout';
import { useScrollReveal } from '@/hooks/useScrollReveal';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Sparkles, Loader2, Calendar, ShieldCheck, ArrowRight, Send, TicketPercent } from 'lucide-react';
import { useMemo, useState } from 'react';
import { salesService } from '@/services/endpoints';
import { getApiErrorMessage } from '@/lib/apiError';
import { toast } from 'sonner';

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function PricingContact() {
  const revealRef = useScrollReveal();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    gym_name: '',
    plan_interest: 'pro' as 'starter' | 'pro' | 'enterprise' | 'unsure',
    preferred_datetime: '',
    message: '',
  });

  const minPreferred = useMemo(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1);
    return toDatetimeLocalValue(d);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) {
      toast.error('Please fill the required fields: Name and Email.');
      return;
    }
    if (form.phone && !isPhoneValid(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setSubmitting(true);
    try {
      await salesService.meetingRequest({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim() || null,
        gym_name: form.gym_name.trim() || null,
        plan_interest: form.plan_interest === 'unsure' ? null : form.plan_interest,
        preferred_datetime: form.preferred_datetime ? new Date(form.preferred_datetime).toISOString() : null,
        message: form.message.trim() || null,
      });
      toast.success('Request submitted', { description: 'We’ll email you shortly to confirm the meeting.' });
      setForm({
        name: '',
        email: '',
        phone: '',
        gym_name: '',
        plan_interest: 'pro',
        preferred_datetime: '',
        message: '',
      });
    } catch (err) {
      toast.error('Could not submit request', { description: getApiErrorMessage(err, 'Please try again.') });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div ref={revealRef}>
        <section className="relative overflow-hidden py-24 md:py-28">
          <div className="absolute inset-0 gradient-hero" />
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-24 left-[18%] w-72 h-72 bg-primary/15 rounded-full blur-[120px] floating" data-parallax="0.15" />
            <div className="absolute bottom-0 right-[10%] w-72 h-72 bg-sky-500/10 rounded-full blur-[140px] floating" data-parallax="0.10" />
          </div>

          <div className="container mx-auto px-4 relative z-10 text-center">
            <div className="reveal-scale inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold tracking-widest uppercase mb-6">
              <Sparkles className="w-3.5 h-3.5" /> Contact for pricing
            </div>
            <h1 className="reveal-blur font-display text-4xl md:text-6xl font-bold text-primary-foreground mb-4">
              Plans built for <span className="text-shimmer">serious gyms</span>
            </h1>
            <p className="reveal text-lg text-primary-foreground/60 max-w-2xl mx-auto mb-8">
              Start with a 14‑day trial, then pick a plan that fits your growth. For pricing and a tailored rollout, schedule a quick call with our team.
            </p>
            <div className="reveal flex flex-col sm:flex-row items-center justify-center gap-3">
              <Button asChild className="gradient-primary border-0 text-primary-foreground">
                <Link to="/register">
                  Register as Gym <ArrowRight className="w-4 h-4 ml-2" />
                </Link>
              </Button>
              <Button
                asChild
                variant="outline"
                className="bg-transparent text-primary-foreground border-primary-foreground/20 hover:bg-primary-foreground/10"
              >
                <a href="#schedule">Schedule a meeting</a>
              </Button>
            </div>
            <div className="reveal mt-8 flex flex-wrap items-center justify-center gap-3 text-xs text-primary-foreground/60">
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-foreground/5 border border-primary-foreground/10">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" /> Razorpay payments
              </span>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-foreground/5 border border-primary-foreground/10">
                <Calendar className="w-3.5 h-3.5 text-primary" /> Demo in 15 minutes
              </span>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-foreground/5 border border-primary-foreground/10">
                <ShieldCheck className="w-3.5 h-3.5 text-primary" /> Secure multi‑tenant access
              </span>
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary-foreground/5 border border-primary-foreground/10">
                <TicketPercent className="w-3.5 h-3.5 text-primary" /> Promo codes at gym checkout
              </span>
            </div>
          </div>
        </section>

        <section className="py-18 md:py-24 bg-background">
          <div className="container mx-auto px-4">
            <div className="grid lg:grid-cols-2 gap-10 max-w-5xl mx-auto items-start">
              <div className="reveal-left bg-card border border-border rounded-2xl p-8 shadow-card">
                <h2 className="font-display text-2xl font-bold text-foreground mb-2" id="schedule">Schedule a meeting</h2>
                <p className="text-sm text-muted-foreground mb-6">
                  Tell us about your gym and your timeline. We’ll recommend the best plan and share a rollout checklist.
                </p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Full name *</Label>
                      <Input
                        value={form.name}
                        onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                        placeholder="Your name"
                        required
                        className="bg-background"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Phone</Label>
                      <Input
                        value={form.phone}
                        onChange={(e) => setForm((f) => ({ ...f, phone: sanitizePhone(e.target.value) }))}
                        onPaste={(e) => {
                          e.preventDefault();
                          const pasted = e.clipboardData.getData('text');
                          setForm((f) => ({ ...f, phone: sanitizePhone(pasted) }));
                        }}
                        maxLength={10}
                        inputMode="numeric"
                        placeholder="98xxxxxxxx"
                        className="bg-background"
                      />
                      {form.phone && !isPhoneValid(form.phone) && (
                        <p className="text-xs text-destructive">Mobile number must contain exactly 10 digits.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Email address *</Label>
                    <Input
                      type="email"
                      value={form.email}
                      onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                      placeholder="you@company.com"
                      required
                      className="bg-background"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Gym name</Label>
                    <Input
                      value={form.gym_name}
                      onChange={(e) => setForm((f) => ({ ...f, gym_name: e.target.value }))}
                      placeholder="Optional"
                      className="bg-background"
                    />
                  </div>

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Plan interest</Label>
                      <Select value={form.plan_interest} onValueChange={(v) => setForm((f) => ({ ...f, plan_interest: v as any }))}>
                        <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="starter">Starter</SelectItem>
                          <SelectItem value="pro">Pro</SelectItem>
                          <SelectItem value="enterprise">Enterprise</SelectItem>
                          <SelectItem value="unsure">Not sure</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Preferred time</Label>
                      <Input
                        type="datetime-local"
                        min={minPreferred}
                        value={form.preferred_datetime}
                        onChange={(e) => setForm((f) => ({ ...f, preferred_datetime: e.target.value }))}
                        className="bg-background"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Message</Label>
                    <Textarea
                      value={form.message}
                      onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                      placeholder="Members count, locations, current system, and what you want to improve…"
                      rows={5}
                      className="bg-background resize-none"
                    />
                  </div>

                  <Button type="submit" className="w-full gradient-primary border-0 text-primary-foreground" disabled={submitting || !isPhoneValid(form.phone)}>
                    {submitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Submitting…</> : <><Send className="w-4 h-4 mr-2" /> Request meeting</>}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    By submitting, you agree to be contacted about GymPoint pricing and onboarding.
                  </p>
                </form>
              </div>

              <div className="reveal-right space-y-6">
                <div className="bg-card border border-border rounded-2xl p-8 shadow-card">
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">What’s included</h3>
                  <p className="text-sm text-muted-foreground mb-5">
                    Every plan includes a smooth onboarding flow and secure billing.
                  </p>
                  <ul className="space-y-3 text-sm text-muted-foreground">
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      14‑day trial for gyms (no card required to start)
                    </li>
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      Razorpay checkout with verified signatures and audit trail
                    </li>
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      Role-based access: gym_admin, trainer, member
                    </li>
                    <li className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      Email verification and password reset
                    </li>
                  </ul>
                </div>

                <div className="bg-card border border-border rounded-2xl p-8 shadow-card">
                  <h3 className="font-display text-xl font-bold text-foreground mb-2">Ready to start?</h3>
                  <p className="text-sm text-muted-foreground mb-6">
                    Create your gym account now. You’ll get instant access to the dashboard on a free trial.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button asChild className="gradient-primary border-0 text-primary-foreground">
                      <Link to="/register">Register now</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to="/contact">Talk to support</Link>
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}

