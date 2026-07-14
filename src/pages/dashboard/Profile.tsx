import { useRef, useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import DashboardLayout from '@/components/DashboardLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useAuth } from '@/contexts/AuthContext';
import { profileService, authService } from '@/services/endpoints';
import type { User } from '@/services/endpoints';
import { getApiErrorMessage } from '@/lib/apiError';
import { useToast } from '@/hooks/use-toast';
import {
  User as UserIcon,
  Mail,
  Lock,
  Loader2,
  Eye,
  EyeOff,
  Building2,
  Shield,
  CheckCircle,
  Settings,
  KeyRound,
  UploadCloud,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

const roleLabels: Record<string, string> = {
  master_admin: 'Master Admin',
  gym_admin: 'Gym Admin',
  trainer: 'Trainer',
  member: 'Member',
};

// ── Phone validation helpers ──────────────────────────────────────────────────
const PHONE_RE = /^[0-9]{10}$/;
/** Strip non-digits and cap at 10 characters */
const sanitizePhone = (v: string) => v.replace(/\D/g, '').slice(0, 10);
const isPhoneValid = (v: string) => v === '' || PHONE_RE.test(v);

export default function Profile() {
  const { user, updateUser } = useAuth();
  const { toast } = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [profile, setProfile] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [bio, setBio] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('');
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [language, setLanguage] = useState('en');
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [changePwOpen, setChangePwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [changingPw, setChangingPw] = useState(false);

  const loadProfile = () => {
    setLoading(true);
    authService
      .getProfile()
      .then((res) => {
        const data = res.data;
        setProfile(data);
        setName(data?.name ?? '');
        updateUser(data ?? user!);
      })
      .catch(() => {
        setProfile(user);
        if (user?.name) setName(user.name);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProfile();
  }, []);

  useEffect(() => {
    if (profile?.name) setName(profile.name);
    if (profile?.title) setTitle(profile.title);
    if (profile?.phone) setPhone(profile.phone);
    if (profile?.bio) setBio(profile.bio);
    if (profile?.address) setAddress(profile.address);
    if (profile?.city) setCity(profile.city);
    if (profile?.state) setState(profile.state);
    if (profile?.country) setCountry(profile.country);
    if (profile?.timezone) setTimezone(profile.timezone);
    if (profile?.language) setLanguage(profile.language);
    if (profile?.profile_image_url) setProfileImageUrl(profile.profile_image_url);
  }, [profile]);

  const displayUser = profile ?? user;


  const handleSaveProfile = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast({ title: 'Validation', description: 'Name is required', variant: 'destructive' });
      return;
    }
    if (phone && !isPhoneValid(phone)) {
      toast({ title: 'Invalid phone number', description: 'Mobile number must contain exactly 10 digits.', variant: 'destructive' });
      return;
    }
    setSaving(true);
    profileService
      .updateProfile({
        name: trimmed,
        title: title.trim() || null,
        phone: phone.trim() || null,
        bio: bio.trim() || null,
        address: address.trim() || null,
        city: city.trim() || null,
        state: state.trim() || null,
        country: country.trim() || null,
        timezone,
        language,
      })
      .then((res) => {
        const updated = res.data;
        updateUser({ ...user!, ...updated });
        setProfile(updated);
        toast({ title: 'Success', description: 'Profile updated.' });
      })
      .catch((err) => toast({ title: 'Error', description: getApiErrorMessage(err), variant: 'destructive' }))
      .finally(() => setSaving(false));
  };


  const handleAvatarUpload = (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please upload an image file.', variant: 'destructive' });
      return;
    }
    const maxBytes = 5 * 1024 * 1024; // 5MB
    if (file.size > maxBytes) {
      toast({ title: 'File too large', description: 'Please choose an image under 5MB.', variant: 'destructive' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result?.toString();
      if (!dataUrl) return;
      const previousUrl = profileImageUrl;
      setProfileImageUrl(dataUrl); // instant preview
      setUploadingAvatar(true);
      profileService
        .uploadAvatar({ data_url: dataUrl })
        .then((res) => {
          // Cloudinary may overwrite the same public_id; append a cache-buster so UI always refreshes immediately.
          const nextUrl = `${res.data.profile_image_url}${res.data.profile_image_url.includes('?') ? '&' : '?'}t=${Date.now()}`;
          setProfileImageUrl(nextUrl);
          updateUser({ ...user!, profile_image_url: nextUrl });
          toast({ title: 'Avatar updated', description: 'Your profile photo has been saved.' });
        })
        .catch((err) => {
          setProfileImageUrl(previousUrl ?? null);
          const msg = getApiErrorMessage(err);
          const hint = msg.toLowerCase().includes('cloudinary') || msg.toLowerCase().includes('not configured')
            ? 'Cloudinary is not configured on the server. Add CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.'
            : msg;
          toast({ title: 'Upload failed', description: hint, variant: 'destructive' });
        })
        .finally(() => setUploadingAvatar(false));
    };
    reader.readAsDataURL(file);
  };

  const handleChangePassword = () => {
    if (!currentPassword || !newPassword) {
      toast({ title: 'Validation', description: 'Current and new password are required', variant: 'destructive' });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: 'Validation', description: 'New password must be at least 6 characters', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Validation', description: 'New passwords do not match', variant: 'destructive' });
      return;
    }
    setChangingPw(true);
    profileService
      .changePassword({ current_password: currentPassword, new_password: newPassword })
      .then(() => {
        toast({ title: 'Success', description: 'Password updated. Use it next time you sign in.' });
        setChangePwOpen(false);
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      })
      .catch((err) => toast({ title: 'Error', description: getApiErrorMessage(err), variant: 'destructive' }))
      .finally(() => setChangingPw(false));
  };

  if (loading && !displayUser) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="w-full min-w-0 max-w-none space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-foreground">Profile</h2>
            <p className="text-muted-foreground text-sm mt-1">Manage your account details and security</p>
          </div>
          <Button variant="outline" size="sm" asChild>
            <Link to="/dashboard/settings" className="flex items-center gap-2">
              <Settings className="w-4 h-4" /> Settings
            </Link>
          </Button>
        </div>

        {/* Account summary */}
        <Card className="border-border shadow-card overflow-hidden">
          <CardContent className="p-0">
            <div className="bg-muted/30 px-6 py-4 sm:py-6">
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4">
                <div className="flex items-center gap-4">
                  <div className="relative">
                  <Avatar className="w-20 h-20 shadow-sm">
                    <AvatarImage src={profileImageUrl ?? undefined} alt={displayUser?.name ?? 'Profile'} />
                    <AvatarFallback className="gradient-primary text-primary-foreground text-2xl font-bold">
                      {displayUser?.name?.charAt(0)?.toUpperCase() || 'U'}
                    </AvatarFallback>
                  </Avatar>
                  {uploadingAvatar && (
                    <div className="absolute -mt-20 ml-0 w-20 h-20 rounded-full bg-black/40 flex items-center justify-center pointer-events-none">
                      <Loader2 className="w-6 h-6 animate-spin text-white" />
                    </div>
                  )}
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="avatar-upload" className="text-xs text-muted-foreground">Profile photo</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="avatar-upload"
                        type="file"
                        accept="image/*"
                        className="hidden"
                        ref={avatarInputRef}
                        onChange={(e) => {
                          const f = e.target.files?.[0] ?? null;
                          // allow selecting same file again
                          e.currentTarget.value = '';
                          handleAvatarUpload(f);
                        }}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => avatarInputRef.current?.click()}
                        disabled={uploadingAvatar}
                        className="gap-2"
                      >
                        {uploadingAvatar ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                        {uploadingAvatar ? 'Uploading…' : 'Upload'}
                      </Button>
                    </div>
                  </div>
                </div>
                <div className="flex-1 text-center sm:text-left min-w-0">
                  <h3 className="font-display text-xl font-semibold text-foreground truncate">
                    {displayUser?.name || 'User'}
                  </h3>
                  <p className="text-sm text-muted-foreground truncate mt-0.5">{displayUser?.email}</p>
                  <div className="flex flex-wrap justify-center sm:justify-start gap-2 mt-3">
                    <Badge variant="secondary" className="font-medium">
                      {roleLabels[displayUser?.role ?? ''] ?? displayUser?.role}
                    </Badge>
                    {displayUser?.onboarding_completed !== false && (
                      <Badge variant="outline" className="text-green-600 border-green-600/30 bg-green-500/10">
                        <CheckCircle className="w-3 h-3 mr-1" /> Onboarded
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Personal information */}
        <Card className="border-border shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <UserIcon className="w-5 h-5 text-primary" /> Personal information
            </CardTitle>
            <CardDescription>Update your contact details and professional profile. Email is managed by your account and cannot be changed here.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="profile-name">Display name</Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-title">Title</Label>
                <Input
                  id="profile-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Master Admin, Operations Lead"
                />
              </div>
              <div className="space-y-2">
                <Label className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="w-4 h-4" /> Email address
                </Label>
                <Input value={displayUser?.email ?? ''} disabled className="bg-muted" />
                <p className="text-xs text-muted-foreground">Email cannot be changed. Contact support if you need to update it.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-phone">Phone</Label>
                <Input
                  id="profile-phone"
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(sanitizePhone(e.target.value))}
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData.getData('text');
                    setPhone(sanitizePhone(pasted));
                  }}
                  placeholder="98xxxxxxxx"
                />
                {phone && !isPhoneValid(phone) && (
                  <p className="text-xs text-destructive">Mobile number must contain exactly 10 digits.</p>
                )}
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-bio">Professional bio</Label>
              <Textarea
                id="profile-bio"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a short summary of your role and responsibilities"
                className="min-h-[120px]"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="profile-address">Address</Label>
                <Input
                  id="profile-address"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, building, suite"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-city">City</Label>
                <Input
                  id="profile-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Pune"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-state">State</Label>
                <Input
                  id="profile-state"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  placeholder="Maharashtra"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-country">Country</Label>
                <Input
                  id="profile-country"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="India"
                />
              </div>
              <div className="space-y-2">
                <Label>Timezone</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select timezone" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">Asia/Kolkata (IST)</SelectItem>
                    <SelectItem value="Asia/Dubai">Asia/Dubai (GST)</SelectItem>
                    <SelectItem value="Europe/London">Europe/London (GMT)</SelectItem>
                    <SelectItem value="America/New_York">America/New_York (ET)</SelectItem>
                    <SelectItem value="America/Los_Angeles">America/Los_Angeles (PT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Language</Label>
                <Select value={language} onValueChange={setLanguage}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                    <SelectItem value="hi">Hindi</SelectItem>
                    <SelectItem value="mr">Marathi</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button
              onClick={handleSaveProfile}
              disabled={saving || !isPhoneValid(phone)}
              className="gradient-primary border-0 text-primary-foreground"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Save changes
            </Button>
          </CardContent>
        </Card>

        {/* Role & access */}
        <Card className="border-border shadow-card">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Shield className="w-5 h-5 text-primary" /> Role & access
            </CardTitle>
            <CardDescription>Your role and assigned gym. Changes require an administrator.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">Role</p>
                <p className="font-semibold text-foreground mt-1">
                  {roleLabels[displayUser?.role ?? ''] ?? displayUser?.role}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-4">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> Gym
                </p>
                <p className="font-semibold text-foreground mt-1 truncate">
                  {displayUser?.gym_name || (displayUser?.gym_id ? `ID: ${displayUser.gym_id}` : '—')}
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {displayUser?.role === 'gym_admin' && (
          <Card className="border-border shadow-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Building2 className="w-5 h-5 text-primary" /> Gym profile
              </CardTitle>
              <CardDescription>Business details, map location, and photos are managed on the dedicated Gym Profile page.</CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild className="gradient-primary border-0 text-primary-foreground">
                <Link to="/dashboard/gym-profile">Open Gym Profile</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Security */}
        <Card id="password" className="border-border shadow-card scroll-mt-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Lock className="w-5 h-5 text-primary" /> Security
            </CardTitle>
            <CardDescription>
              Change your password to keep your account secure. Use at least 6 characters. If you signed in with Google, set a password here to also sign in with email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg border border-border bg-muted/20">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-primary/10 p-2">
                  <KeyRound className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="font-medium text-foreground">Password</p>
                  <p className="text-sm text-muted-foreground">Last changed in account settings</p>
                </div>
              </div>
              <Button variant="outline" onClick={() => setChangePwOpen(true)}>
                Change password
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={changePwOpen} onOpenChange={setChangePwOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change password</DialogTitle>
            <DialogDescription>
              Enter your current password and choose a new one. You will use the new password the next time you sign in.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Current password</Label>
              <div className="relative">
                <Input
                  type={showCurrentPw ? 'text' : 'password'}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Current password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowCurrentPw(!showCurrentPw)}
                >
                  {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>New password</Label>
              <div className="relative">
                <Input
                  type={showNewPw ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0 h-full px-3"
                  onClick={() => setShowNewPw(!showNewPw)}
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Confirm new password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangePwOpen(false)}>Cancel</Button>
            <Button
              onClick={handleChangePassword}
              disabled={changingPw}
              className="gradient-primary border-0 text-primary-foreground"
            >
              {changingPw ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Update password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
}
