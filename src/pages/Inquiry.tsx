import { useMemo, useState } from 'react';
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
import { inquiryService } from '@/services/endpoints';
import { getApiErrorMessage } from '@/lib/apiError';
import { toast } from 'sonner';
import { Loader2, Send, Sparkles } from 'lucide-react';

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

export default function Inquiry() {
  const revealRef = useScrollReveal();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    category: 'general' as 'general' | 'sales' | 'support' | 'partnership' | 'other',
    message: '',
  });

  const pageUrl = useMemo(() => {
    try {
      return window.location.href;
    } catch {
      return null;
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.message.trim()) {
      toast.error('Please fill required fields: Name and Message.');
      return;
    }
    if (form.message.trim().length < 10) {
      toast.error('Please add a bit more detail (at least 10 characters).');
      return;
    }
    if (form.phone && !isPhoneValid(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setSubmitting(true);
    try {
      await inquiryService.publicSubmit({
        name: form.name.trim(),
        email: form.email.trim() || null,
        phone: form.phone.trim() || null,
        company: form.company.trim() || null,
        category: form.category,
        message: form.message.trim(),
        page_url: pageUrl,
      });
      toast.success('Inquiry submitted. Our team will contact you soon.');
      setForm({ name: '', email: '', phone: '', company: '', category: 'general', message: '' });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to submit inquiry. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PublicLayout>
      <div ref={revealRef}>
        <section className="relative overflow-hidden py-24 md:py-28">
          <div className="absolute inset-0 gradient-hero" />
          <div className="container mx-auto px-4 relative z-10 text-center">
            <div className="reveal-scale inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold tracking-widest uppercase mb-6">
              <Sparkles className="w-3.5 h-3.5" /> Inquiry
            </div>
            <h1 className="reveal-blur font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">
              Submit an <span className="text-shimmer">Inquiry</span>
            </h1>
            <p className="reveal text-lg text-primary-foreground/60 max-w-2xl mx-auto">
              Tell us what you need — sales, partnership, onboarding help, or support. We usually respond within 24 hours.
            </p>
          </div>
        </section>

        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-4">
            <div className="max-w-2xl mx-auto">
              <div className="reveal bg-card border border-border rounded-2xl p-8 shadow-card">
                <h2 className="font-display text-2xl font-bold text-foreground mb-2">Inquiry form</h2>
                <p className="text-sm text-muted-foreground mb-6">Fields marked with * are required.</p>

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

                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Email</Label>
                      <Input
                        type="email"
                        value={form.email}
                        onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                        placeholder="you@example.com"
                        className="bg-background"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Company / Gym</Label>
                      <Input
                        value={form.company}
                        onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))}
                        placeholder="Optional"
                        className="bg-background"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v as any }))}>
                      <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">General</SelectItem>
                        <SelectItem value="sales">Sales & pricing</SelectItem>
                        <SelectItem value="support">Support</SelectItem>
                        <SelectItem value="partnership">Partnership</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Message *</Label>
                    <Textarea
                      value={form.message}
                      onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))}
                      placeholder="Tell us what you need…"
                      rows={6}
                      required
                      className="bg-background resize-none"
                    />
                    <p className="text-xs text-muted-foreground">
                      Tip: include your goal, timeline, and any screenshots/URLs that help.
                    </p>
                  </div>

                  <Button
                    type="submit"
                    className="w-full gradient-primary border-0 text-primary-foreground"
                    disabled={submitting || !isPhoneValid(form.phone)}
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" /> Submitting…
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 mr-2" /> Submit inquiry
                      </>
                    )}
                  </Button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}

