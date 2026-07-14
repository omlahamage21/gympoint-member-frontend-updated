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
import { Mail, Phone, MapPin, ChevronDown, ChevronUp, Sparkles, Loader2, Send } from 'lucide-react';
import { useState } from 'react';
import { ticketService } from '@/services/endpoints';
import { getApiErrorMessage } from '@/lib/apiError';
import { toast } from 'sonner';

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

const faqs = [
  { q: 'What is GymPoint?', a: 'GymPoint is an AI-powered gym management SaaS platform that helps gym owners manage members, generate personalized diet and workout plans, track payments, and grow their business.' },
  { q: 'How does the AI plan generation work?', a: 'Members enter their health stats and our AI generates a personalized 7-day diet plan, workout plan, and supplement suggestions.' },
  { q: 'Can I manage multiple gyms?', a: 'Yes! Our Enterprise plan supports multi-gym management with isolated data per gym.' },
  { q: 'Is my data secure?', a: 'Absolutely. We use JWT authentication, bcrypt password hashing, role-based access control, and multi-tenant data isolation.' },
  { q: 'Do you offer a free trial?', a: 'Yes, all plans come with a 14-day free trial. No credit card required.' },
];

export default function Contact() {
  const revealRef = useScrollReveal();
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    company: '',
    subject: '',
    category: 'general' as string,
    message: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.subject.trim() || !form.message.trim()) {
      toast.error('Please fill required fields: Name, Email, Subject and Message.');
      return;
    }
    if (form.phone && !isPhoneValid(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setSubmitting(true);
    try {
      await ticketService.contact({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || undefined,
        company: form.company.trim() || undefined,
        subject: form.subject.trim(),
        category: form.category,
        message: form.message.trim(),
      });
      toast.success('Message sent successfully. We will get back to you within 24 hours.');
      setForm({ name: '', email: '', phone: '', company: '', subject: '', category: 'general', message: '' });
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to send message. Please try again.'));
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
            <div className="absolute top-20 left-[20%] w-72 h-72 bg-primary/15 rounded-full blur-[120px] floating" data-parallax="0.15" />
          </div>
          <div className="container mx-auto px-4 relative z-10 text-center">
            <div className="reveal-scale inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-semibold tracking-widest uppercase mb-6">
              <Sparkles className="w-3.5 h-3.5" /> Contact Us
            </div>
            <h1 className="reveal-blur font-display text-4xl md:text-5xl font-bold text-primary-foreground mb-4">Get in <span className="text-shimmer">Touch</span></h1>
            <p className="reveal text-lg text-primary-foreground/60 max-w-2xl mx-auto">Have questions? We'd love to hear from you. Send us a message and we'll respond within 24 hours.</p>
          </div>
        </section>

        <section className="py-20 md:py-28 bg-background">
          <div className="container mx-auto px-4">
            <div className="grid lg:grid-cols-2 gap-12 max-w-5xl mx-auto">
              <div className="reveal-left bg-card border border-border rounded-2xl p-8 shadow-card">
                <h2 className="font-display text-2xl font-bold text-foreground mb-2">Send a Message</h2>
                <p className="text-sm text-muted-foreground mb-6">All fields marked with * are required.</p>
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Full name *</Label>
                      <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Your name" required className="bg-background" />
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
                    <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} placeholder="you@example.com" required className="bg-background" />
                  </div>
                  <div className="space-y-2">
                    <Label>Company / Gym name</Label>
                    <Input value={form.company} onChange={(e) => setForm((f) => ({ ...f, company: e.target.value }))} placeholder="Optional" className="bg-background" />
                  </div>
                  <div className="space-y-2">
                    <Label>Subject *</Label>
                    <Input value={form.subject} onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))} placeholder="Brief subject" required className="bg-background" />
                  </div>
                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Select value={form.category} onValueChange={(v) => setForm((f) => ({ ...f, category: v }))}>
                      <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="general">General inquiry</SelectItem>
                        <SelectItem value="sales">Sales & pricing</SelectItem>
                        <SelectItem value="support">Technical support</SelectItem>
                        <SelectItem value="partnership">Partnership</SelectItem>
                        <SelectItem value="other">Other</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Message *</Label>
                    <Textarea value={form.message} onChange={(e) => setForm((f) => ({ ...f, message: e.target.value }))} placeholder="Your message…" rows={5} required className="bg-background resize-none" />
                  </div>
                  <Button type="submit" className="w-full gradient-primary border-0 text-primary-foreground" disabled={submitting || !isPhoneValid(form.phone)}>
                    {submitting ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> Sending…</> : <><Send className="w-4 h-4 mr-2" /> Send message</>}
                  </Button>
                </form>
              </div>
              <div className="space-y-6">
                <div className="reveal-right bg-card border border-border rounded-2xl p-8 shadow-card space-y-5">
                  <h2 className="font-display text-2xl font-bold text-foreground mb-2">Contact Info</h2>
                  <div className="flex items-start gap-3"><Mail className="w-5 h-5 text-primary mt-0.5" /><div><p className="text-sm font-medium text-foreground">Email</p><p className="text-sm text-muted-foreground">support@gympoint.in</p></div></div>
                  <div className="flex items-start gap-3"><Phone className="w-5 h-5 text-primary mt-0.5" /><div><p className="text-sm font-medium text-foreground">Phone</p><p className="text-sm text-muted-foreground">+91 98765 43210</p></div></div>
                  <div className="flex items-start gap-3"><MapPin className="w-5 h-5 text-primary mt-0.5" /><div><p className="text-sm font-medium text-foreground">Address</p><p className="text-sm text-muted-foreground">Pune, Maharashtra, India</p></div></div>
                </div>
                <div className="reveal-scale rounded-2xl overflow-hidden border border-border h-[220px]">
                  <iframe title="Location" src="https://www.google.com/maps?q=Pune%2C%20Maharashtra&output=embed" width="100%" height="100%" style={{ border: 0 }} allowFullScreen loading="lazy" />
                </div>
              </div>
            </div>
            <div className="max-w-3xl mx-auto mt-20">
              <h2 className="reveal-blur font-display text-3xl font-bold text-foreground text-center mb-8">Frequently Asked Questions</h2>
              <div className="space-y-3">
                {faqs.map((faq, i) => (
                  <div key={i} className="reveal bg-card border border-border rounded-xl overflow-hidden" style={{ transitionDelay: `${i * 0.05}s` }}>
                    <button onClick={() => setOpenFaq(openFaq === i ? null : i)} className="w-full flex items-center justify-between p-5 text-left">
                      <span className="font-medium text-foreground">{faq.q}</span>
                      {openFaq === i ? <ChevronUp className="w-5 h-5 text-muted-foreground shrink-0" /> : <ChevronDown className="w-5 h-5 text-muted-foreground shrink-0" />}
                    </button>
                    {openFaq === i && <div className="px-5 pb-5 text-sm text-muted-foreground">{faq.a}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </PublicLayout>
  );
}
