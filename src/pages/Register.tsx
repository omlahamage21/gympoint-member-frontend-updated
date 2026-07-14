import { useState, useEffect, useRef, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Eye, EyeOff, MapPin, Navigation, Loader2, ArrowRight, Building2, CheckCircle, XCircle, Lock, Search, Mail, ShieldCheck } from 'lucide-react';
import gymPointLogo from '@/assets/gympoint-logo.png';
import { useAuth } from '@/contexts/AuthContext';
import { authService, gymService } from '@/services/endpoints';
import { getApiBaseUrl } from '@/config/api';
import { getApiErrorMessage } from '@/lib/apiError';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import leafletIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import leafletIcon from 'leaflet/dist/images/marker-icon.png';
import leafletShadow from 'leaflet/dist/images/marker-shadow.png';

const PASSWORD_MIN_LENGTH = 8;
const EMAIL_DEBOUNCE_MS = 500;

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
/** Strip non-digits and cap at 10 characters */
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

type EmailCheckStatus = 'idle' | 'checking' | 'available' | 'taken';

function getPasswordChecks(password: string) {
  return {
    length: password.length >= PASSWORD_MIN_LENGTH,
    uppercase: /[A-Z]/.test(password),
    lowercase: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password),
  };
}

function getPasswordStrength(password: string): number {
  if (!password) return 0;
  const c = getPasswordChecks(password);
  return [c.length, c.uppercase, c.lowercase, c.number, c.special].filter(Boolean).length;
}

function isPasswordValid(password: string): boolean {
  const c = getPasswordChecks(password);
  return c.length && c.uppercase && c.lowercase && c.number && c.special;
}

export default function Register() {
  const [form, setForm] = useState({
    name: '', email: '', password: '', confirmPassword: '', role: 'gym_admin' as 'gym_admin' | 'trainer' | 'member',
    gym_name: '', gym_location: '', gym_id: '',
    phone: '',
    lat: 0, lng: 0,
  });
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [emailCheckStatus, setEmailCheckStatus] = useState<EmailCheckStatus>('idle');

  // ── OTP flow state ────────────────────────────────────────────────────────
  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpValue, setOtpValue] = useState('');
  const [countdown, setCountdown] = useState(0);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // ─────────────────────────────────────────────────────────────────────────

  // Gym search functionality
  const [gymsList, setGymsList] = useState<Array<{ id: string; name: string; city?: string | null; address?: string | null; logo_url?: string | null }>>([]);
  const [gymsLoading, setGymsLoading] = useState(false);
  const [gymSearch, setGymSearch] = useState('');
  const [showGymOptions, setShowGymOptions] = useState(false);

  const emailCheckRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const markerRef = useRef<unknown>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) navigate('/dashboard', { replace: true });
  }, [isAuthenticated, navigate]);

  // Cleanup countdown on unmount
  useEffect(() => {
    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowGymOptions(false);
      }
    }

    if (showGymOptions) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showGymOptions]);

  const checkEmailAvailability = useCallback(async (email: string) => {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailCheckStatus('idle');
      return;
    }
    setEmailCheckStatus('checking');
    try {
      const { data } = await authService.checkEmail(trimmed);
      setEmailCheckStatus(data.available ? 'available' : 'taken');
      if (!data.available) {
        toast.error('Email already registered', {
          description: 'This email is already in use. Sign in or use a different email.',
          icon: <XCircle className="w-4 h-4 text-destructive" />,
        });
      }
    } catch {
      setEmailCheckStatus('idle');
    }
  }, []);

  useEffect(() => {
    if (emailCheckRef.current) clearTimeout(emailCheckRef.current);
    setEmailCheckStatus('idle');
    const email = form.email.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    emailCheckRef.current = setTimeout(() => checkEmailAvailability(email), EMAIL_DEBOUNCE_MS);
    return () => {
      if (emailCheckRef.current) clearTimeout(emailCheckRef.current);
    };
  }, [form.email, checkEmailAvailability]);

  // When the email field changes, reset OTP state so user must re-verify
  useEffect(() => {
    setOtpSent(false);
    setOtpVerified(false);
    setOtpValue('');
    if (countdownRef.current) {
      clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setCountdown(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.email]);

  const showGymDropdown = form.role === 'trainer' || form.role === 'member';

  // Load gyms from database
  useEffect(() => {
    if (!showGymDropdown) return;
    setGymsLoading(true);
    gymService
      .listPublic()
      .then((res) => {
        const gyms = Array.isArray(res.data) ? res.data : [];
        setGymsList(gyms);
        if (gyms.length === 0) {
          toast.info('No gyms available', { 
            description: 'No gyms are currently registered in the system.' 
          });
        }
      })
      .catch(() => {
        setGymsList([]);
        toast.error('Failed to load gyms', { 
          description: 'Unable to fetch gym list. Please try again.' 
        });
      })
      .finally(() => setGymsLoading(false));
  }, [showGymDropdown]);

  // Filter gyms based on search
  const filteredGyms = gymsList.filter((gym) =>
    gym.name.toLowerCase().includes(gymSearch.toLowerCase())
  );

  const selectedGym = gymsList.find((g) => g.id === form.gym_id);

  const handleGymSelect = (gym: { id: string; name: string; logo_url?: string | null }) => {
    setForm((f) => ({ ...f, gym_id: gym.id }));
    setGymSearch('');
    setShowGymOptions(false);
    toast.success('Gym selected', { description: `You're joining ${gym.name}` });
  };


  // ── OTP handlers ─────────────────────────────────────────────────────────

  const startCountdown = (seconds = 60) => {
    setCountdown(seconds);
    if (countdownRef.current) clearInterval(countdownRef.current);
    countdownRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current);
          countdownRef.current = null;
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  const handleSendOtp = async () => {
    const email = form.email.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Invalid email', { description: 'Please enter a valid email address first.' });
      return;
    }
    if (emailCheckStatus === 'taken') {
      toast.error('Email already registered', { description: 'Please use a different email.' });
      return;
    }
    setSendingOtp(true);
    try {
      await authService.sendRegistrationOtp({ email });
      setOtpSent(true);
      setOtpValue('');
      startCountdown(60);
      toast.success('OTP sent!', { description: `A 6-digit code was sent to ${email}` });
    } catch (err: unknown) {
      toast.error('Failed to send OTP', { description: getApiErrorMessage(err, 'Please try again.') });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    const email = form.email.trim().toLowerCase();
    if (!otpValue || otpValue.length !== 6) {
      toast.error('Invalid OTP', { description: 'Please enter the 6-digit code.' });
      return;
    }
    setVerifyingOtp(true);
    try {
      await authService.verifyRegistrationOtp({ email, otp: otpValue });
      setOtpVerified(true);
      setOtpSent(false);
      if (countdownRef.current) {
        clearInterval(countdownRef.current);
        countdownRef.current = null;
      }
      setCountdown(0);
      toast.success('Email verified!', { description: 'Your email has been verified successfully.' });
    } catch (err: unknown) {
      toast.error('Verification failed', { description: getApiErrorMessage(err, 'Incorrect or expired OTP.') });
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0) return;
    const email = form.email.trim().toLowerCase();
    setSendingOtp(true);
    try {
      await authService.resendRegistrationOtp({ email });
      setOtpValue('');
      startCountdown(60);
      toast.success('OTP resent!', { description: `A new code was sent to ${email}` });
    } catch (err: unknown) {
      toast.error('Failed to resend OTP', { description: getApiErrorMessage(err, 'Please try again.') });
    } finally {
      setSendingOtp(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.name.trim()) {
      toast.error('Missing name', { description: 'Please enter your full name.' });
      return;
    }

    if (emailCheckStatus === 'taken') {
      toast.error('Email already registered', { description: 'Please use a different email.' });
      return;
    }

    if (!otpVerified) {
      toast.error('Email not verified', { description: 'Please verify your email with an OTP before creating your account.' });
      return;
    }


    if (!isPasswordValid(form.password)) {
      toast.error('Weak password', { description: 'Password must meet all requirements.' });
      return;
    }

    if (!form.confirmPassword) {
      toast.error('Confirm password required', { description: 'Please confirm your password.' });
      return;
    }

    if (form.password !== form.confirmPassword) {
      toast.error('Passwords do not match', { description: 'Password and Confirm Password must be identical.' });
      return;
    }


    if (form.phone && !isPhoneValid(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }

    if (showGymDropdown && !form.gym_id) {
      toast.error('Select a gym', { description: 'Please choose the gym you are associated with.' });
      return;
    }

    if (form.role === 'gym_admin' && !form.gym_name.trim()) {
      toast.error('Gym name required', { description: 'Please enter your gym name.' });
      return;
    }

    setLoading(true);
    try {
      await authService.register({
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        phone: form.phone?.trim() ? form.phone.trim() : null,
        role: form.role,
        gym_name: form.role === 'gym_admin' ? form.gym_name.trim() : undefined,
        gym_location: form.role === 'gym_admin' ? form.gym_location.trim() : undefined,
        gym_id: showGymDropdown && form.gym_id ? form.gym_id : undefined,
      });
      toast.success('Account created!', {
        description:
          form.role === 'gym_admin'
            ? 'Your gym will be marked "Pending verification" until approved by the Master Admin. Please sign in.'
            : 'Account created successfully. Please sign in.',
      });
      navigate('/login');
    } catch (err: unknown) {
      toast.error('Registration failed', { description: getApiErrorMessage(err, 'Please try again.') });
    } finally {
      setLoading(false);
    }
  };

  // Map initialization for gym location
  useEffect(() => {
    if (form.role !== 'gym_admin' || !mapRef.current) return;
    const initMap = async () => {
      const L = (await import('leaflet')).default;
      await import('leaflet/dist/leaflet.css');
      // Fix missing marker icons in production builds (Vite doesn't expose Leaflet's default images at site root).
      delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: leafletIcon2x,
        iconUrl: leafletIcon,
        shadowUrl: leafletShadow,
      });
      if (mapInstanceRef.current) (mapInstanceRef.current as any).remove?.();
      const lat = form.lat || 20.5937;
      const lng = form.lng || 78.9629;
      const map = L.map(mapRef.current!, { scrollWheelZoom: false }).setView([lat, lng], form.lat ? 14 : 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
      const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on('dragend', () => { const pos = marker.getLatLng(); setForm((f) => ({ ...f, lat: pos.lat, lng: pos.lng })); reverseGeocode(pos.lat, pos.lng); });
      map.on('click', (e: { latlng: { lat: number; lng: number } }) => { marker.setLatLng(e.latlng); setForm((f) => ({ ...f, lat: e.latlng.lat, lng: e.latlng.lng })); reverseGeocode(e.latlng.lat, e.latlng.lng); });
      mapInstanceRef.current = map;
      markerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 200);
    };
    initMap();
    return () => { if (mapInstanceRef.current) { (mapInstanceRef.current as any).remove?.(); mapInstanceRef.current = null; } };
  }, [form.role]);

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`);
      const data = await res.json();
      if (data.display_name) setForm((f) => ({ ...f, gym_location: data.display_name }));
    } catch { /* silent */ }
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) { toast.error('Geolocation not supported'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        setForm((f) => ({ ...f, lat: latitude, lng: longitude }));
        if (mapInstanceRef.current && markerRef.current) {
          const map = mapInstanceRef.current as { setView: (p: [number, number], z: number) => void };
          const marker = markerRef.current as { setLatLng: (p: [number, number]) => void };
          map.setView([latitude, longitude], 14);
          marker.setLatLng([latitude, longitude]);
        }
        reverseGeocode(latitude, longitude);
        setLocating(false);
        toast.success('Location detected!');
      },
      (err) => {
        setLocating(false);
        // iOS/Safari may transiently emit kCLErrorLocationUnknown — treat as retryable.
        if (err?.code === 1) toast.error('Location permission denied', { description: 'Enable location access in your browser settings and try again.' });
        else if (err?.code === 2) toast.error('Location unavailable', { description: 'Move to an open area, enable GPS, and try again.' });
        else if (err?.code === 3) toast.error('Location request timed out', { description: 'Try again. If you are on iOS, ensure “Precise Location” is enabled.' });
        else toast.error('Unable to get location');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const pwChecks = getPasswordChecks(form.password);
  const strength = getPasswordStrength(form.password);

  // Confirm password match state (derived — computed on every render, no extra state needed)
  const confirmPasswordValue = form.confirmPassword;
  const passwordsMatch = confirmPasswordValue.length > 0 && confirmPasswordValue === form.password;
  const passwordsMismatch = confirmPasswordValue.length > 0 && confirmPasswordValue !== form.password;

  return (
    <div className="min-h-screen lg:h-screen flex overflow-hidden">
      <div className="hidden lg:flex lg:w-[45%] h-full gradient-hero items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0">
          <img src="https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=1200&q=80" alt="Gym" className="absolute inset-0 w-full h-full object-cover opacity-10 mix-blend-luminosity" />
          <div className="absolute top-20 right-10 w-72 h-72 bg-primary/30 rounded-full blur-[100px] floating" />
          <div className="absolute bottom-20 left-20 w-96 h-96 bg-secondary/20 rounded-full blur-[120px] floating-delayed" />
        </div>
        <motion.div initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9 }} className="relative z-10 text-center p-12">
          <Link to="/">
            <motion.div initial={{ scale: 0, rotate: -180 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', delay: 0.3, stiffness: 200 }} className="w-40 h-40 flex items-center justify-center mx-auto mb-8 cursor-pointer">
              <img src={gymPointLogo} alt="GymPoint" className="w-28 h-28 object-contain" />
            </motion.div>
          </Link>
          <h2 className="font-display text-5xl font-bold text-white mb-4">Get Started</h2>
          <p className="text-white/50 text-lg max-w-md">Register your gym and start managing members with AI-powered health plans today.</p>
        </motion.div>
      </div>

      <div className="flex-1 h-full flex items-start justify-center p-4 sm:p-8 bg-background overflow-y-auto">
        <motion.div initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }} className="w-full max-w-md py-6">
          <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold text-foreground mb-8 lg:hidden">
            <img src={gymPointLogo} alt="GymPoint" className="w-9 h-9 rounded-lg object-contain" />
            GymPoint
          </Link>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground mb-2">Create Account</h1>
          <p className="text-muted-foreground mb-6">Start your 14-day free trial</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <Label>Full Name</Label>
              <Input placeholder="John Doe" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className="bg-card" />
            </motion.div>

            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
              <Label>Email</Label>
              <div className="relative">
                <Input
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                  className={`bg-card pr-10 ${emailCheckStatus === 'taken' ? 'border-destructive focus-visible:ring-destructive' : ''}`}
                  disabled={otpVerified}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center w-5 h-5">
                  {emailCheckStatus === 'checking' && <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />}
                  {emailCheckStatus === 'available' && <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-500" />}
                  {emailCheckStatus === 'taken' && <XCircle className="w-5 h-5 text-destructive" />}
                </span>
              </div>
              {emailCheckStatus === 'available' && <p className="text-xs text-green-600 dark:text-green-500">Email is available</p>}
              {emailCheckStatus === 'taken' && <p className="text-xs text-destructive">This email is already registered</p>}
            </motion.div>

            {/* ── OTP Flow UI ─────────────────────────────────────── */}
            <AnimatePresence mode="wait">
              {!otpVerified ? (
                <motion.div
                  key="otp-pending"
                  className="space-y-3"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.2 }}
                >
                  {!otpSent ? (
                    /* Send OTP button */
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full h-10 border-primary/40 text-primary hover:bg-primary/5"
                      onClick={handleSendOtp}
                      disabled={
                        sendingOtp ||
                        !form.email.trim() ||
                        emailCheckStatus === 'taken' ||
                        emailCheckStatus === 'checking'
                      }
                    >
                      {sendingOtp ? (
                        <span className="flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" /> Sending OTP...
                        </span>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Mail className="w-4 h-4" /> Send OTP
                        </span>
                      )}
                    </Button>
                  ) : (
                    /* OTP input + verify */
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <Label className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-primary" /> Enter OTP
                        </Label>
                        <div className="flex gap-2">
                          <Input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            placeholder="_ _ _ _ _ _"
                            value={otpValue}
                            onChange={(e) => setOtpValue(e.target.value.replace(/\D/g, '').slice(0, 6))}
                            className="bg-card tracking-[0.4em] text-center font-mono text-lg"
                            disabled={verifyingOtp}
                          />
                          <Button
                            type="button"
                            className="shrink-0 gradient-primary border-0 text-primary-foreground"
                            onClick={handleVerifyOtp}
                            disabled={verifyingOtp || otpValue.length !== 6}
                          >
                            {verifyingOtp ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              'Verify OTP'
                            )}
                          </Button>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          Code sent to <strong>{form.email}</strong>. Valid for 10 minutes.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={countdown > 0 || sendingOtp}
                          className={`text-xs font-medium transition-colors ${
                            countdown > 0 || sendingOtp
                              ? 'text-muted-foreground cursor-not-allowed'
                              : 'text-primary hover:underline cursor-pointer'
                          }`}
                        >
                          {sendingOtp
                            ? 'Sending...'
                            : countdown > 0
                            ? `Resend in ${countdown}s`
                            : 'Resend OTP'}
                        </button>
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                /* Email verified badge */
                <motion.div
                  key="otp-verified"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="flex items-center gap-2 p-3 rounded-lg bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800"
                >
                  <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-500 shrink-0" />
                  <span className="text-sm font-medium text-green-700 dark:text-green-400">
                    Email Verified
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
            {/* ───────────────────────────────────────────────────── */}

            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }}>
              <Label>Mobile number</Label>
              <Input
                type="tel"
                inputMode="numeric"
                autoComplete="tel"
                placeholder="98xxxxxxxx"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhone(e.target.value) })}
                onPaste={(e) => {
                  e.preventDefault();
                  const pasted = e.clipboardData.getData('text');
                  setForm({ ...form, phone: sanitizePhone(pasted) });
                }}
                maxLength={10}
                className="bg-card"
              />
              {form.phone && !isPhoneValid(form.phone) && (
                <p className="text-xs text-destructive">Mobile number must contain exactly 10 digits.</p>
              )}
              <p className="text-xs text-muted-foreground">Optional. Used for account recovery and gym communication.</p>
            </motion.div>

            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
              <Label className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-muted-foreground" /> Password
              </Label>
              <div className="relative">
                <Input
                  type={showPw ? 'text' : 'password'}
                  placeholder="Create a strong password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                  minLength={PASSWORD_MIN_LENGTH}
                  className="bg-card pr-10"
                />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors" aria-label={showPw ? 'Hide password' : 'Show password'}>
                  {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <div className="space-y-1.5 pt-1">
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div
                      key={i}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        i <= strength ? (strength <= 2 ? 'bg-destructive' : strength <= 3 ? 'bg-amber-500' : 'bg-green-500') : 'bg-muted'
                      }`}
                    />
                  ))}
                </div>
                <ul className="text-xs text-muted-foreground space-y-1">
                  <li className={pwChecks.length ? 'text-green-600 dark:text-green-500' : ''}>
                    {pwChecks.length ? <CheckCircle className="w-3.5 h-3.5 inline mr-1.5 align-middle" /> : <span className="inline-block w-3.5 h-3.5 mr-1.5 align-middle rounded-full border border-current" />}
                    At least {PASSWORD_MIN_LENGTH} characters
                  </li>
                  <li className={pwChecks.uppercase ? 'text-green-600 dark:text-green-500' : ''}>
                    {pwChecks.uppercase ? <CheckCircle className="w-3.5 h-3.5 inline mr-1.5 align-middle" /> : <span className="inline-block w-3.5 h-3.5 mr-1.5 align-middle rounded-full border border-current" />}
                    One uppercase letter
                  </li>
                  <li className={pwChecks.lowercase ? 'text-green-600 dark:text-green-500' : ''}>
                    {pwChecks.lowercase ? <CheckCircle className="w-3.5 h-3.5 inline mr-1.5 align-middle" /> : <span className="inline-block w-3.5 h-3.5 mr-1.5 align-middle rounded-full border border-current" />}
                    One lowercase letter
                  </li>
                  <li className={pwChecks.number ? 'text-green-600 dark:text-green-500' : ''}>
                    {pwChecks.number ? <CheckCircle className="w-3.5 h-3.5 inline mr-1.5 align-middle" /> : <span className="inline-block w-3.5 h-3.5 mr-1.5 align-middle rounded-full border border-current" />}
                    One number
                  </li>
                  <li className={pwChecks.special ? 'text-green-600 dark:text-green-500' : ''}>
                    {pwChecks.special ? <CheckCircle className="w-3.5 h-3.5 inline mr-1.5 align-middle" /> : <span className="inline-block w-3.5 h-3.5 mr-1.5 align-middle rounded-full border border-current" />}
                    One special character (!@#$%^&* etc.)
                  </li>
                </ul>
              </div>
            </motion.div>

            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.22 }}>
              <Label htmlFor="confirmPassword" className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-muted-foreground" /> Confirm Password
              </Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirmPw ? 'text' : 'password'}
                  placeholder="Re-enter your password"
                  value={form.confirmPassword}
                  onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                  autoComplete="new-password"
                  aria-invalid={passwordsMismatch}
                  aria-describedby={passwordsMismatch ? 'confirm-pw-error' : passwordsMatch ? 'confirm-pw-success' : undefined}
                  className={`bg-card pr-10 transition-colors ${
                    passwordsMatch
                      ? 'border-green-500 focus-visible:ring-green-500/30'
                      : passwordsMismatch
                      ? 'border-destructive focus-visible:ring-destructive/30'
                      : ''
                  }`}
                />
                {/* Show/hide toggle — independent from Password field */}
                <button
                  type="button"
                  onClick={() => setShowConfirmPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                >
                  {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                {/* Match / mismatch icon inside field (left of eye button) */}
                {(passwordsMatch || passwordsMismatch) && (
                  <span className="absolute right-9 top-1/2 -translate-y-1/2 flex items-center">
                    {passwordsMatch ? (
                      <CheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-destructive" />
                    )}
                  </span>
                )}
              </div>
              {/* Real-time feedback messages */}
              {passwordsMatch && (
                <p id="confirm-pw-success" className="text-xs text-green-600 dark:text-green-500 flex items-center gap-1">
                  <CheckCircle className="w-3 h-3" /> Passwords match
                </p>
              )}
              {passwordsMismatch && (
                <p id="confirm-pw-error" role="alert" className="text-xs text-destructive flex items-center gap-1">
                  <XCircle className="w-3 h-3" /> Passwords do not match
                </p>
              )}
            </motion.div>

            <motion.div className="space-y-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as 'gym_admin' | 'trainer' | 'member', gym_id: '' })}>
                <SelectTrigger className="bg-card"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="gym_admin">Gym Owner</SelectItem>
                  <SelectItem value="trainer">Trainer</SelectItem>
                  <SelectItem value="member">Member</SelectItem>
                </SelectContent>
              </Select>
            </motion.div>

            {form.role === 'gym_admin' && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="space-y-4 overflow-hidden">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2"><Building2 className="w-4 h-4 text-primary" /> Gym Name</Label>
                  <Input placeholder="My Fitness Gym" value={form.gym_name} onChange={(e) => setForm({ ...form, gym_name: e.target.value })} className="bg-card" />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2"><MapPin className="w-4 h-4 text-primary" /> Gym Location</Label>
                  <div className="flex gap-2">
                    <Input placeholder="Enter address or pick on map" value={form.gym_location} onChange={(e) => setForm({ ...form, gym_location: e.target.value })} className="bg-card flex-1" />
                    <Button type="button" variant="outline" size="icon" onClick={getCurrentLocation} disabled={locating} className="shrink-0" title="Use current location">
                      {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
                    </Button>
                  </div>
                </div>
                <div ref={mapRef} className="w-full h-48 rounded-xl border border-border overflow-hidden bg-muted" style={{ zIndex: 0 }} />
                <p className="text-xs text-muted-foreground">Click on the map or drag the marker to set your gym's location</p>
              </motion.div>
            )}

            {showGymDropdown && (
              <motion.div 
                ref={dropdownRef}
                initial={{ opacity: 0, height: 0 }} 
                animate={{ opacity: 1, height: 'auto' }} 
                className="space-y-3 overflow-visible"
              >
                <div>
                  <Label className="flex items-center gap-2 text-base font-semibold mb-2">
                    <Building2 className="w-5 h-5 text-primary" /> 
                    {form.role === 'trainer' ? 'Select Your Gym' : 'Choose Your Gym'}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {form.role === 'trainer' 
                      ? 'Select the gym where you will be training members' 
                      : 'Choose the gym you will be a member of'}
                  </p>
                </div>
                
                <div className="relative z-50">
                  {!form.gym_id ? (
                    <div className="relative z-50">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none z-10" />
                      <Input
                        type="text"
                        placeholder="Search or click to select gym..."
                        value={gymSearch}
                        onChange={(e) => {
                          setGymSearch(e.target.value);
                          setShowGymOptions(true);
                        }}
                        onFocus={() => {
                          setShowGymOptions(true);
                          console.log('[Gym Dropdown] Focus - Setting showGymOptions=true');
                          console.log('[Gym Dropdown] Current gyms:', gymsList);
                          if (gymsList.length === 0 && !gymsLoading) {
                            console.log('[Gym Dropdown] No gyms in list, fetching...');
                            setGymsLoading(true);
                            gymService
                              .listPublic()
                              .then((res) => {
                                console.log('[Gym Dropdown] API Response:', res.data);
                                const gyms = Array.isArray(res.data) ? res.data : [];
                                setGymsList(gyms);
                              })
                              .catch((err) => {
                                console.error('[Gym Dropdown] API Error:', err);
                                setGymsList([]);
                              })
                              .finally(() => setGymsLoading(false));
                          }
                        }}
                        disabled={loading}
                        className="w-full bg-card pl-10 pr-4 py-2.5 sm:py-3 border-2 border-border hover:border-primary/50 focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all rounded-lg"
                        autoComplete="off"
                      />
                    </div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-emerald-500/10 border-2 border-emerald-500/50 rounded-lg p-3 sm:p-4 flex items-center justify-between gap-2 sm:gap-3"
                    >
                      <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                        <div className="w-9 sm:w-10 h-9 sm:h-10 rounded-lg overflow-hidden border border-emerald-500/30 bg-card shrink-0 flex items-center justify-center">
                          {selectedGym && (selectedGym as any).logo_url ? (
                            <img src={(selectedGym as any).logo_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                          ) : (
                            <div className="w-full h-full bg-emerald-500/20 flex items-center justify-center">
                              <CheckCircle className="w-4 sm:w-5 h-4 sm:h-5 text-emerald-600 dark:text-emerald-500" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-semibold text-foreground truncate">{selectedGym?.name}</p>
                          <p className="text-xs text-muted-foreground">Gym selected</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setForm((f) => ({ ...f, gym_id: '' }));
                          setGymSearch('');
                          setShowGymOptions(true);
                        }}
                        className="text-xs font-medium text-primary hover:underline transition-colors shrink-0 whitespace-nowrap ml-2"
                      >
                        Change
                      </button>
                    </motion.div>
                  )}
                  {showGymOptions && !form.gym_id && (
                    <motion.div
                      initial={{ opacity: 0, y: -10, scaleY: 0.95 }}
                      animate={{ opacity: 1, y: 0, scaleY: 1 }}
                      exit={{ opacity: 0, y: -10, scaleY: 0.95 }}
                      transition={{ duration: 0.12 }}
                      className="absolute top-full left-0 right-0 mt-2 bg-card border-2 border-primary/30 rounded-xl shadow-2xl z-[9999] max-h-[60vh] sm:max-h-[70vh] overflow-hidden flex flex-col bg-gradient-to-b from-card via-card to-card/95"
                      style={{
                        maxWidth: 'calc(100vw - 2rem)',
                        marginLeft: 'auto',
                        marginRight: 'auto',
                      }}
                    >
                      {/* Loading State */}
                      {gymsLoading ? (
                        <div className="flex flex-col items-center justify-center py-12 sm:py-16 px-4 sm:px-6">
                          <div className="flex items-center justify-center w-12 sm:w-14 h-12 sm:h-14 rounded-full bg-primary/10 mb-3 sm:mb-4">
                            <Loader2 className="w-5 sm:w-6 h-5 sm:h-6 animate-spin text-primary" />
                          </div>
                          <span className="text-sm sm:text-base font-bold text-foreground text-center">Loading gyms...</span>
                          <p className="text-xs sm:text-sm text-muted-foreground mt-2 text-center">Connecting to database</p>
                        </div>
                      ) : gymsList.length === 0 ? (
                        <div className="py-12 sm:py-16 px-4 sm:px-6 text-center flex flex-col items-center bg-muted/30">
                          <div className="flex items-center justify-center w-14 sm:w-16 h-14 sm:h-16 rounded-full bg-muted mb-3 sm:mb-4">
                            <Building2 className="w-7 sm:w-8 h-7 sm:h-8 text-muted-foreground/50" />
                          </div>
                          <p className="text-sm sm:text-base font-bold text-foreground mb-1 sm:mb-2">No gyms registered</p>
                          <p className="text-xs sm:text-sm text-muted-foreground mb-4 sm:mb-6 max-w-xs">
                            {form.role === 'trainer'
                              ? 'No gyms are currently registered. Gym admins need to register first.'
                              : 'Ask your gym admin to register on GymPoint to get started.'}
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-primary/50 hover:border-primary text-xs sm:text-sm"
                            onClick={() => {
                              console.log('[Gym Dropdown] Manual refresh clicked');
                              setGymsLoading(true);
                              gymService
                                .listPublic()
                                .then((res) => {
                                  const gyms = Array.isArray(res.data) ? res.data : [];
                                  console.log('[Gym Dropdown] Refreshed gyms:', gyms);
                                  setGymsList(gyms);
                                  if (gyms.length > 0) {
                                    toast.success('Gyms loaded!', { 
                                      description: `Found ${gyms.length} gym${gyms.length !== 1 ? 's' : ''}` 
                                    });
                                  }
                                })
                                .catch((err) => {
                                  console.error('[Gym Dropdown] Refresh error:', err);
                                  toast.error('Failed to load gyms', { 
                                    description: 'Please check your connection and try again.' 
                                  });
                                  setGymsList([]);
                                })
                                .finally(() => setGymsLoading(false));
                            }}
                          >
                            🔄 Retry Loading
                          </Button>
                        </div>
                      ) : filteredGyms.length === 0 && gymSearch ? (
                        <div className="py-12 sm:py-16 px-4 sm:px-6 text-center flex flex-col items-center bg-muted/30">
                          <div className="flex items-center justify-center w-14 sm:w-16 h-14 sm:h-16 rounded-full bg-muted mb-3 sm:mb-4">
                            <Search className="w-7 sm:w-8 h-7 sm:h-8 text-muted-foreground/50" />
                          </div>
                          <p className="text-sm sm:text-base font-bold text-foreground mb-1 sm:mb-2">No matches found</p>
                          <p className="text-xs sm:text-sm text-muted-foreground mb-4 sm:mb-6 max-w-xs">
                            No gym matches "<span className="font-medium text-foreground">{gymSearch}</span>". Try a different search.
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="border-primary/50 hover:border-primary text-xs sm:text-sm"
                            onClick={() => {
                              setGymSearch('');
                              console.log('[Gym Dropdown] Cleared search');
                            }}
                          >
                            View All Gyms
                          </Button>
                        </div>
                      ) : (
                        /* Show Results - Responsive */
                        <div className="overflow-y-auto py-2 px-1 sm:px-0">
                          <div className="flex flex-col gap-1">
                            {filteredGyms.map((gym, idx) => (
                              <motion.button
                                key={`${gym.id}-${idx}`}
                                type="button"
                                onClick={() => {
                                  console.log('[Gym Dropdown] Selected gym:', gym);
                                  handleGymSelect(gym);
                                }}
                                initial={{ opacity: 0, x: -20 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: idx * 0.02 }}
                                className="w-full text-left px-3 sm:px-4 py-3 sm:py-4 hover:bg-primary/8 active:bg-primary/12 transition-all rounded-lg mx-0.5 sm:mx-1 flex items-center justify-between group focus:outline-none focus:ring-2 focus:ring-primary/30 focus:bg-primary/10"
                              >
                                <div className="flex items-center gap-2 sm:gap-3 flex-1 min-w-0">
                                  <div className="w-9 sm:w-11 h-9 sm:h-11 rounded-lg overflow-hidden border border-border bg-card shrink-0 flex items-center justify-center">
                                    {(gym as any).logo_url ? (
                                      <img src={(gym as any).logo_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                                    ) : (
                                      <div className="w-full h-full bg-gradient-to-br from-primary/20 to-primary/10 flex items-center justify-center group-hover:from-primary/30 group-hover:to-primary/20 transition-all">
                                        <span className="text-xs sm:text-sm font-bold text-primary">
                                          {(gym.name || 'G')[0]?.toUpperCase?.() ?? 'G'}
                                        </span>
                                      </div>
                                    )}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <p className="text-xs sm:text-sm font-bold text-foreground group-hover:text-primary transition-colors truncate">
                                      {gym.name}
                                    </p>
                                    {gym.city && (
                                      <p className="text-xs text-muted-foreground/70 truncate">{gym.city}</p>
                                    )}
                                  </div>
                                </div>
                                <ArrowRight className="w-4 sm:w-5 h-4 sm:h-5 text-primary/40 group-hover:text-primary group-hover:translate-x-1 transition-all shrink-0 ml-2" />
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      )}
                    </motion.div>
                  )}
                </div>

                {/* Info Text Below Input - Responsive */}
                {!form.gym_id && !showGymOptions && (
                  <p className="text-xs text-muted-foreground flex items-center gap-2">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-primary/20 text-primary text-xs font-bold font-mono">
                      {gymsList.length}
                    </span>
                    <span className="truncate">
                      {gymsList.length === 0 
                        ? 'No gyms loaded yet' 
                        : `${gymsList.length} gym${gymsList.length !== 1 ? 's' : ''} available • Click to select`}
                    </span>
                  </p>
                )}
              </motion.div>
            )}

            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}>
              <Button
                type="submit"
                className="w-full gradient-primary border-0 text-primary-foreground h-12 text-base shadow-lg hover:shadow-neon transition-all duration-300"
                disabled={loading || !otpVerified || !passwordsMatch || emailCheckStatus === 'taken' || emailCheckStatus === 'checking' || !isPhoneValid(form.phone)}
              >
                {loading ? <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" />Creating...</span> : <span className="flex items-center gap-2">Create Account <ArrowRight className="w-4 h-4" /></span>}
              </Button>
            </motion.div>

            <div className="relative">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border" /></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-3 text-muted-foreground font-medium">or</span></div>
            </div>

            <Button
              type="button"
              variant="outline"
              className="w-full h-12 border-border bg-card hover:bg-muted/50"
              onClick={() => { window.location.href = `${getApiBaseUrl()}/auth/google`; }}
              disabled={loading}
            >
              <svg className="w-5 h-5 mr-2" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
              </svg>
              Continue with Google
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground mt-6">
            Already have an account? <Link to="/login" className="text-primary font-medium hover:underline">Sign in</Link>
          </p>
          <p className="text-center text-sm text-muted-foreground mt-2">
            <Link to="/" className="text-primary font-medium hover:underline">← Back to Home</Link>
          </p>
        </motion.div>
      </div>
    </div>
  );
}
