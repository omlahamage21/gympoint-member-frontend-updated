import { useMemo, useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MapPin, Navigation, Loader2, ArrowRight, Building2, UserCheck, Search, UsersRound } from 'lucide-react';
import gymPointLogo from '@/assets/gympoint-logo.png';
import { useAuth } from '@/contexts/AuthContext';
import { authService, gymService, type Gym } from '@/services/endpoints';
import { getApiErrorMessage } from '@/lib/apiError';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import leafletIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import leafletIcon from 'leaflet/dist/images/marker-icon.png';
import leafletShadow from 'leaflet/dist/images/marker-shadow.png';

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
/** Strip non-digits and cap at 10 characters */
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

export default function Onboarding() {
  const [form, setForm] = useState({
    role: 'gym_admin' as 'gym_admin' | 'trainer' | 'member',
    gym_name: '',
    gym_location: '',
    lat: 0,
    lng: 0,
    gym_id: '',
    phone: '',
  });
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [gymsLoading, setGymsLoading] = useState(false);
  const [gyms, setGyms] = useState<Array<{ id: string; name: string; address?: string | null; city?: string | null; logo_url?: string | null }>>([]);
  const [gymSearch, setGymSearch] = useState('');
  const [pendingDialogOpen, setPendingDialogOpen] = useState(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<unknown>(null);
  const markerRef = useRef<unknown>(null);
  const { user, updateUser, logout, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Clear role-specific fields when switching roles
    setForm((f) => ({
      ...f,
      gym_name: f.role === 'gym_admin' ? f.gym_name : '',
      gym_location: f.role === 'gym_admin' ? f.gym_location : '',
      lat: f.role === 'gym_admin' ? f.lat : 0,
      lng: f.role === 'gym_admin' ? f.lng : 0,
      gym_id: f.role === 'gym_admin' ? '' : f.gym_id,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.role]);

  useEffect(() => {
    if (!isAuthenticated) {
      navigate('/login', { replace: true });
      return;
    }
    if (user?.onboarding_completed !== false) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, user?.onboarding_completed, navigate]);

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
      if (mapInstanceRef.current) mapInstanceRef.current.remove();
      const lat = form.lat || 20.5937;
      const lng = form.lng || 78.9629;
      const map = L.map(mapRef.current!, { scrollWheelZoom: false }).setView([lat, lng], form.lat ? 14 : 5);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(map);
      const marker = L.marker([lat, lng], { draggable: true }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        setForm((f) => ({ ...f, lat: pos.lat, lng: pos.lng }));
        reverseGeocode(pos.lat, pos.lng);
      });
      map.on('click', (e: { latlng: { lat: number; lng: number } }) => {
        marker.setLatLng(e.latlng);
        setForm((f) => ({ ...f, lat: e.latlng.lat, lng: e.latlng.lng }));
        reverseGeocode(e.latlng.lat, e.latlng.lng);
      });
      mapInstanceRef.current = map;
      markerRef.current = marker;
      setTimeout(() => map.invalidateSize(), 200);
    };
    initMap();
    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [form.role]);

  useEffect(() => {
    if (form.role === 'gym_admin') return;
    let cancelled = false;
    setGymsLoading(true);
    gymService
      .listPublic()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data) ? (res.data as any[]) : [];
        setGyms(list);
      })
      .catch(() => {
        if (cancelled) return;
        setGyms([]);
      })
      .finally(() => {
        if (cancelled) return;
        setGymsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [form.role]);

  const filteredGyms = useMemo(() => {
    const q = gymSearch.trim().toLowerCase();
    if (!q) return gyms;
    return gyms.filter((g) => {
      const name = String(g.name || '').toLowerCase();
      const city = String((g as any).city || '').toLowerCase();
      const address = String((g as any).address || '').toLowerCase();
      return name.includes(q) || city.includes(q) || address.includes(q);
    });
  }, [gyms, gymSearch]);

  const reverseGeocode = async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`
      );
      const data = await res.json();
      if (data.display_name) setForm((f) => ({ ...f, gym_location: data.display_name }));
    } catch {
      /* silent */
    }
  };

  const getCurrentLocation = () => {
    if (!navigator.geolocation) {
      toast.error('Geolocation not supported by your browser');
      return;
    }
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
        toast.success('Location detected');
      },
      (err) => {
        setLocating(false);
        if (err?.code === 1) toast.error('Location permission denied', { description: 'Enable location access in your browser settings and try again.' });
        else if (err?.code === 2) toast.error('Location unavailable', { description: 'Move to an open area, enable GPS, and try again.' });
        else if (err?.code === 3) toast.error('Location request timed out', { description: 'Try again. If you are on iOS, ensure “Precise Location” is enabled.' });
        else toast.error('Unable to get your location');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.phone && !isPhoneValid(form.phone)) {
      toast.error('Invalid phone number', { description: 'Mobile number must contain exactly 10 digits.' });
      return;
    }
    setLoading(true);
    try {
      const res = await authService.completeOnboarding({
        role: form.role,
        gym_name: form.role === 'gym_admin' ? (form.gym_name || undefined) : undefined,
        gym_location: form.role === 'gym_admin' ? (form.gym_location || undefined) : undefined,
        gym_id: form.role !== 'gym_admin' ? (form.gym_id || undefined) : undefined,
        phone: form.phone?.trim() ? form.phone.trim() : null,
      });
      const updatedUser = res.data?.user;
      if (form.role === 'trainer' || form.role === 'member') {
        // Important: don't update user locally to onboarding_completed=true (it would auto-redirect to dashboard).
        // Instead show a blocking dialog and then log out + send to login.
        setPendingDialogOpen(true);
      } else {
        if (updatedUser) updateUser(updatedUser);
        toast.success('Profile complete', {
          description: 'You can now access your dashboard.',
        });
        navigate('/dashboard', { replace: true });
      }
    } catch (err: unknown) {
      toast.error('Could not save', {
        description: getApiErrorMessage(err, 'Please try again.'),
      });
    } finally {
      setLoading(false);
    }
  };

  if (!user || user.onboarding_completed !== false) {
    return null;
  }

  return (
    <div className="min-h-screen flex overflow-hidden">
      <Dialog open={pendingDialogOpen} onOpenChange={setPendingDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Waiting for gym admin approval</DialogTitle>
          </DialogHeader>
          <div className="space-y-2 text-sm text-muted-foreground">
            <p>
              Your {form.role === 'trainer' ? 'trainer' : 'member'} profile was submitted successfully.
            </p>
            <p>
              You can’t access the dashboard until your gym admin verifies and approves your account.
            </p>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              className="gradient-primary border-0 text-primary-foreground"
              onClick={() => {
                toast.success('Request submitted', {
                  description: 'Please wait until your gym admin approves your account.',
                });
                logout();
                navigate('/login', { replace: true });
              }}
            >
              OK, take me to sign in
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="hidden lg:flex lg:w-[45%] gradient-hero items-center justify-center relative overflow-hidden">
        <div className="absolute inset-0">
          <img
            src="https://images.unsplash.com/photo-1571902943202-507ec2618e8f?w=1200&q=80"
            alt="Gym"
            className="absolute inset-0 w-full h-full object-cover opacity-10 mix-blend-luminosity"
          />
          <div className="absolute top-20 right-10 w-72 h-72 bg-primary/30 rounded-full blur-[100px] floating" />
          <div className="absolute bottom-20 left-20 w-96 h-96 bg-secondary/20 rounded-full blur-[120px] floating-delayed" />
        </div>
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.9 }}
          className="relative z-10 text-center p-12"
        >
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="flex justify-center mb-10">
            <img src={gymPointLogo} alt="GymPoint" className="h-16 w-auto object-contain" />
          </motion.div>
          <h2 className="font-display text-5xl font-bold text-white mb-4">Complete your profile</h2>
          <p className="text-white/50 text-lg max-w-md">
            Choose your role and gym details so we can set up your GymPoint experience.
          </p>
        </motion.div>
      </div>

      <div className="flex-1 flex items-start justify-center p-4 sm:p-8 bg-background overflow-y-auto">
        <motion.div
          initial={{ opacity: 0, x: 30 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6 }}
          className="w-full max-w-md py-6"
        >
          <Link to="/" className="flex items-center gap-2 font-display text-xl font-bold text-foreground mb-8 lg:hidden">
            <img src={gymPointLogo} alt="GymPoint" className="w-9 h-9 rounded-lg object-contain" />
            GymPoint
          </Link>

          <h1 className="font-display text-2xl sm:text-3xl font-bold text-foreground mb-2">
            Welcome, {user.name || 'there'}
          </h1>
          <p className="text-muted-foreground mb-6">
            Tell us how you&apos;ll use GymPoint so we can personalize your dashboard.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>I am a</Label>
              <Select
                value={form.role}
                onValueChange={(v) => setForm({ ...form, role: v as typeof form.role })}
              >
                <SelectTrigger className="bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="gym_admin">Gym Owner</SelectItem>
                  <SelectItem value="trainer">Trainer</SelectItem>
                  <SelectItem value="member">Member</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Phone (optional)</Label>
              <Input
                placeholder="98xxxxxxxx"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: sanitizePhone(e.target.value) })}
                onPaste={(e) => {
                  e.preventDefault();
                  const pasted = e.clipboardData.getData('text');
                  setForm({ ...form, phone: sanitizePhone(pasted) });
                }}
                maxLength={10}
                inputMode="numeric"
                className="bg-card"
              />
              {form.phone && !isPhoneValid(form.phone) && (
                <p className="text-xs text-destructive">Mobile number must contain exactly 10 digits.</p>
              )}
            </div>

            {form.role === 'gym_admin' && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-4 overflow-hidden"
              >
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-primary" /> Gym name
                  </Label>
                  <Input
                    placeholder="My Fitness Gym"
                    value={form.gym_name}
                    onChange={(e) => setForm({ ...form, gym_name: e.target.value })}
                    className="bg-card"
                  />
                </div>
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-primary" /> Gym location
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Address or pick on map"
                      value={form.gym_location}
                      onChange={(e) => setForm({ ...form, gym_location: e.target.value })}
                      className="bg-card flex-1"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={getCurrentLocation}
                      disabled={locating}
                      className="shrink-0"
                      title="Use current location"
                    >
                      {locating ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Navigation className="w-4 h-4" />
                      )}
                    </Button>
                  </div>
                </div>
                <div
                  ref={mapRef}
                  className="w-full h-48 rounded-xl border border-border overflow-hidden bg-muted"
                  style={{ zIndex: 0 }}
                />
                <p className="text-xs text-muted-foreground">
                  Click the map or drag the marker to set your gym&apos;s location.
                </p>
              </motion.div>
            )}

            {(form.role === 'trainer' || form.role === 'member') && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                className="space-y-3 overflow-hidden"
              >
                <div className="rounded-xl border border-border bg-card p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <UsersRound className="w-4 h-4 text-primary" />
                    Select your gym
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Choose the gym you belong to. Your account will be active after gym admin approval.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-primary" /> Search gyms
                  </Label>
                  <Input
                    placeholder="Search by name, city, or address"
                    value={gymSearch}
                    onChange={(e) => setGymSearch(e.target.value)}
                    className="bg-card"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Gym</Label>
                  <Select
                    value={form.gym_id}
                    onValueChange={(v) => setForm({ ...form, gym_id: v })}
                    disabled={gymsLoading}
                  >
                    <SelectTrigger className="bg-card">
                      <SelectValue placeholder={gymsLoading ? 'Loading gyms…' : 'Select a gym'} />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredGyms.length === 0 ? (
                        <SelectItem value="__none" disabled>
                          {gymsLoading ? 'Loading…' : 'No gyms found'}
                        </SelectItem>
                      ) : (
                        filteredGyms.slice(0, 100).map((g) => (
                          <SelectItem key={g.id} value={g.id}>
                            <span className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-md bg-muted overflow-hidden border border-border flex items-center justify-center">
                                {g.logo_url ? (
                                  <img src={g.logo_url} alt="" className="w-full h-full object-cover" loading="lazy" />
                                ) : (
                                  <span className="text-[10px] font-bold text-muted-foreground">{(g.name || 'G')[0]?.toUpperCase?.() ?? 'G'}</span>
                                )}
                              </span>
                              <span className="truncate">{g.name}</span>
                            </span>
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Showing {Math.min(filteredGyms.length, 100)} of {filteredGyms.length} matches.
                  </p>
                </div>
              </motion.div>
            )}

            <Button
              type="submit"
              className="w-full gradient-primary border-0 text-primary-foreground h-12 text-base shadow-lg"
              disabled={
                loading ||
                !isPhoneValid(form.phone) ||
                (form.role === 'gym_admin' && !form.gym_name?.trim()) ||
                ((form.role === 'trainer' || form.role === 'member') && (!form.gym_id || form.gym_id === '__none'))
              }
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Saving…
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Continue <ArrowRight className="w-4 h-4" />
                </span>
              )}
            </Button>
          </form>
        </motion.div>
      </div>
    </div>
  );
}
