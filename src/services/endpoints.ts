import api from './api';

export interface LoginPayload {
  email: string;
  password: string;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  phone?: string | null;
  role?: string;
  gym_name?: string;
  gym_location?: string;
  gym_id?: string;
}

export interface User {
  id: number | string;
  name: string;
  email: string;
  role: 'master_admin' | 'gym_admin' | 'trainer' | 'member';
  gym_id?: number | string;
  gym_name?: string | null;
  onboarding_completed?: boolean;
  phone?: string | null;
  title?: string | null;
  bio?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  timezone?: string | null;
  language?: string | null;
  profile_image_url?: string | null;
  preferences?: {
    theme?: 'light' | 'dark' | 'system';
    notifications_enabled?: boolean;
    email_digest?: boolean;
    product_updates?: boolean;
    security_alerts?: boolean;
    timezone?: string | null;
    language?: string | null;
    platform_name?: string | null;
    support_email?: string | null;
    support_phone?: string | null;
    company_address?: string | null;
  };
}

export const authService = {
  login: (data: LoginPayload) => api.post('/login', data),
  checkEmail: (email: string) => api.get<{ available: boolean }>('/check-email', { params: { email: email.trim().toLowerCase() } }),
  register: (data: RegisterPayload) => api.post('/register', data),
  getProfile: () => api.get<User>('/profile'),
  completeOnboarding: (data: { role: string; gym_name?: string; gym_location?: string; gym_id?: string; phone?: string | null }) =>
    api.patch<{ user: User }>('/auth/onboarding', data),
  sendRegistrationOtp: (data: { email: string }) =>
    api.post<{ detail: string }>('/send-registration-otp', data),
  verifyRegistrationOtp: (data: { email: string; otp: string }) =>
    api.post<{ detail: string }>('/verify-registration-otp', data),
  resendRegistrationOtp: (data: { email: string }) =>
    api.post<{ detail: string }>('/resend-registration-otp', data),
};

export const profileService = {
  updateProfile: (data: {
    name: string;
    phone?: string | null;
    title?: string | null;
    bio?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    country?: string | null;
    timezone?: string | null;
    language?: string | null;
  }) => api.patch<User>('/profile', data),
  updatePreferences: (data: {
    theme?: 'light' | 'dark' | 'system';
    notifications_enabled?: boolean;
    email_digest?: boolean;
    product_updates?: boolean;
    security_alerts?: boolean;
    timezone?: string | null;
    language?: string | null;
    platform_name?: string | null;
    support_email?: string | null;
    support_phone?: string | null;
    company_address?: string | null;
  }) => api.patch<User>('/profile/preferences', data),
  uploadAvatar: (data: { data_url: string }) => api.post<{ profile_image_url: string }>('/profile/avatar', data),
  changePassword: (data: { current_password: string; new_password: string }) =>
    api.post<{ detail: string }>('/profile/change-password', data),
};

export const authExtraService = {
  verifyEmail: (data: { email: string; code: string }) => api.post('/verify-email', data),
  resendVerification: (data: { email: string }) => api.post<{ detail: string; retry_after_seconds?: number }>('/resend-verification', data),
  forgotPassword: (data: { email: string }) => api.post('/forgot-password', data),
  resetPassword: (data: { email: string; code: string; new_password: string }) =>
    api.post('/reset-password', data),
};

export interface Gym {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  logo_url?: string | null;
  plan?: string;
  status?: string;
  subscription_expiry?: string | null;
  subscription_status?: string | null;
  current_plan_id?: string | null;
  trial_started_at?: string | null;
  trial_expires_at?: string | null;
  is_verified?: boolean;
  verified_at?: string | null;
  created_at?: string;
  member_count?: number;
  business_photos?: string[];
  location?: { lat: number; lng: number } | null;
}

export const gymService = {
  create: (data: { name: string; address?: string; plan?: string; status?: string; subscription_expiry?: string }) =>
    api.post<Gym>('/gym/create', data),
  list: () => api.get<Gym[]>('/gym/list'),
  listPublic: () => api.get<Array<{ id: string; name: string; address?: string | null; city?: string | null; logo_url?: string | null }>>('/gym/list-public'),
  me: () => api.get<Gym>('/gym/me'),
  updateMe: (data: Partial<{ name: string; address: string | null; lat: number; lng: number }>) => api.patch<Gym>('/gym/me', data),
  updateMyLogo: (data: { data_url: string }) => api.post<Gym>('/gym/me/logo', data),
  addBusinessPhoto: (data: { data_url: string }) => api.post<Gym>('/gym/me/photos', data),
  deleteBusinessPhoto: (index: number) => api.delete<Gym>(`/gym/me/photos/${index}`),
  update: (id: string, data: Partial<{ name: string; address: string; plan: string; status: string; subscription_expiry: string; is_verified: boolean }>) =>
    api.put<Gym>(`/gym/${id}`, data),
  /** Master admin — fresh gym row + member count */
  get: (id: string) => api.get<Gym>(`/gym/${id}`),
  /** Master admin — Razorpay subscription orders placed by this gym's admins */
  razorpayOrdersForGym: (id: string) =>
    api.get<
      Array<{
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        status: string;
        plan_id: string | null;
        payment_id: string | null;
        created_at: string;
        paid_at: string | null;
        billing_mode: string | null;
        duration_months: number | null;
        duration_days: number | null;
      }>
    >(`/gym/${id}/razorpay-orders`),
  pending: () =>
    api.get<Array<{ id: string; name: string; address?: string | null; city?: string | null; plan?: string; status?: string; created_at?: string; created_by?: string | null; created_by_name?: string | null; created_by_email?: string | null }>>('/gym/pending'),
  rejected: () =>
    api.get<Array<{ id: string; name: string; address?: string | null; city?: string | null; plan?: string; status?: string; created_at?: string; created_by?: string | null; created_by_name?: string | null; created_by_email?: string | null; rejection_reason?: string | null; rejected_at?: string | null; rejected_by?: string | null }>>('/gym/rejected'),
  verify: (id: string) =>
    api.put<{ message: string; gym: Gym }>(`/gym/${id}/verify`),
  reject: (id: string, data?: { reason?: string }) =>
    api.put<{ message: string; gym: Gym }>(`/gym/${id}/reject`, data ?? {}),
  delete: (id: string) => api.delete(`/gym/${id}`),
  getDashboard: () =>
    api.get<{
      total_members: number;
      total_gyms: number;
      verified_gyms?: number;
      pending_gyms?: number;
      total_payments: number;
      active_memberships: number;
      total_trainers?: number;
      pending_approvals?: number;
      revenue_by_day?: Array<{ date: string; total: number }>;
    }>('/gym/dashboard'),
};

export interface PlatformUser {
  id: string;
  name: string;
  email: string;
  role: string;
  gym_id?: string | null;
  gym_name?: string | null;
  is_active?: boolean;
  onboarding_completed?: boolean;
  created_by?: string | null;
  created_by_name?: string | null;
  created_by_email?: string | null;
  created_via?: string | null;
  created_at?: string;
  updated_at?: string;
}

export const userService = {
  list: (params?: { role?: string; gym_id?: string }) =>
    api.get<PlatformUser[]>('/users/list', { params }),
  add: (data: { name: string; email: string; password: string; role: string; gym_name?: string; gym_location?: string; gym_id?: string }) =>
    api.post<PlatformUser>('/users/add', data),
  sendEmailOtp: (data: { email: string }) =>
    api.post<{ detail: string; retry_after_seconds?: number; expires_minutes?: number }>('/users/email-otp/send', data),
  verifyEmailOtp: (data: { email: string; code: string }) =>
    api.post<{ detail: string; verified: boolean }>('/users/email-otp/verify', data),
  update: (id: string, data: Partial<{ role: string; gym_id: string | null; is_active: boolean }>) =>
    api.put<PlatformUser>(`/users/${id}`, data),
  updateAccessExpiryByEmail: (data: { email: string; expires_at: string | null }) =>
    api.patch('/users/access-expiry', data),
  delete: (id: string) => api.delete(`/users/${id}`),
};

export const memberService = {
  add: (data: {
    name: string;
    email?: string;
    phone?: string;
    password?: string | null;
    send_credentials?: boolean;
    access_expires_at?: string | null;
    status?: 'active' | 'inactive' | 'cancelled';
    trainer_id?: string | null;
    gym_id?: string;
    joining_date?: string | null;
  }) =>
    api.post('/members/add', data),
  list: (params?: { gym_id?: string }) => api.get('/members/list', { params }),
  update: (id: number | string, data: Partial<{ name: string; email: string; phone: string; status: string }>) => api.put(`/members/update/${id}`, data),
  assignTrainer: (id: number | string, trainer_id: string | null) =>
    api.put(`/members/assign-trainer/${id}`, { trainer_id }),
  delete: (id: number | string) => api.delete(`/members/delete/${id}`),
};

export const trainerService = {
  add: (data: { name: string; email: string; phone?: string | null; password: string; send_credentials?: boolean; gym_id?: string }) =>
    api.post('/trainers/add', data),
  list: (params?: { gym_id?: string }) => api.get('/trainers/list', { params }),
  update: (id: number | string, data: Partial<{ name: string; email: string; is_active: boolean; access_expires_at: string | null }>) =>
    api.put(`/trainers/update/${id}`, data),
  delete: (id: number | string) => api.delete(`/trainers/delete/${id}`),
};

export const membershipService = {
  create: (data: Record<string, unknown>) => api.post('/membership/create', data),
  list: () => api.get('/membership/list'),
};

export const paymentService = {
  add: (data: Record<string, unknown>) => api.post('/payment/add', data),
  history: () => api.get('/payment/history'),
};

export interface FitnessProfile {
  age?: number;
  gender?: 'Male' | 'Female' | 'Other';
  height?: string;
  weight?: string;
  bmi?: number;
  body_fat_pct?: string;
  fitness_goal?: string;
  activity_level?: string;
  experience?: 'Beginner' | 'Intermediate' | 'Advanced';
  medical_conditions?: string;
  equipment?: string;
  workout_location?: string;
  workout_days?: number;
  workout_duration?: string;
  lifestyle?: string;
  sleep_hours?: string;
  water_intake?: string;
}

export interface WorkoutExercise {
  name: string;
  sets: number;
  reps: string;
  rest_seconds: number;
  tips: string;
  technique: string;
}

export interface WorkoutDay {
  day: string;
  focus: string;
  estimated_calories: number;
  duration_minutes: number;
  difficulty: string;
  warm_up: string[];
  exercises: WorkoutExercise[];
  cardio: string | null;
  cool_down: string[];
  stretching: string[];
  motivation: string;
  recovery_tips: string;
}

export interface StructuredPlan {
  split_name: string;
  days: WorkoutDay[];
}

export interface AIPlanResponse {
  plan_id: string;
  member_id: string;
  goal: string | null;
  preferences: FitnessProfile | string | null;
  plan_structured: StructuredPlan | null;
  workout_plan: string | null;
  meal_plan: string | null;
  workout_plan_parsed: Array<{ day: string; routine: string }> | null;
  meal_plan_parsed: Array<{ day: string; meals: string }> | null;
  fitness_data: FitnessProfile | null;
  generated_at: string | null;
}

export interface PlanHistoryItem {
  plan_id: string;
  split_name: string;
  goal: string | null;
  generated_at: string | null;
}

export const aiService = {
  generatePlan: (data: {
    member_id: string;
    goal?: string;
    preferences?: string;
    fitness_profile?: FitnessProfile;
  }) => api.post<AIPlanResponse>('/ai/generate-plan', data),

  getMemberPlan: (id: number | string) => api.get<AIPlanResponse>(`/ai/member-plan/${id}`),

  getPlanHistory: (id: number | string) => api.get<PlanHistoryItem[]>(`/ai/member-plan/${id}/history`),

  /** Member self-service: own plan + trainer info */
  getMyPlan: () => api.get<{
    member: { id: string; name: string; email: string | null; phone: string | null; status: string; created_at: string | null } | null;
    trainer: { id: string; name: string; email: string; phone: string | null; profile_image_url: string | null } | null;
    plan: (AIPlanResponse & { plan_id: string }) | null;
  }>('/ai/my-plan'),

  /** Member self-service: fitness/health metadata */
  getMyFitnessData: () => api.get<{
    member_id: string | null;
    fitness_data: FitnessProfile | null;
    plan_goal: string | null;
    plan_preferences: string | null;
    plan_generated_at: string | null;
  }>('/ai/my-fitness-data'),
};

// ── Meal Plan (Nutrition Coach) ───────────────────────────────────────────────

export interface NutritionProfile {
  age?: number;
  gender?: string;
  weight?: string;
  height?: string;
  goal?: string;
  diet_type?: string;
  allergies?: string;
  food_preferences?: string;
  budget?: 'Low' | 'Medium' | 'High';
  medical_conditions?: string;
  activity_level?: string;
  target_calories?: number;
}

export interface MealItem {
  name: string;
  ingredients: string[];
  preparation: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number;
  sodium_mg: number;
  serving_size: string;
  cooking_time_min: number;
  hydration_reminder: string;
  fruit_recommendation: string;
  vegetable_recommendation: string;
  healthy_fat_source: string;
  protein_source: string;
  micronutrients: string[];
}

export interface MealPlanDay {
  day: string;
  meals: {
    breakfast:     MealItem;
    morning_snack: MealItem;
    lunch:         MealItem;
    evening_snack: MealItem;
    dinner:        MealItem;
    bedtime_snack: MealItem;
  };
  daily_totals: {
    calories:       number;
    protein_g:      number;
    carbs_g:        number;
    fat_g:          number;
    fiber_g:        number;
    water_intake_ml:number;
    vitamin_summary: string[];
    mineral_summary: string[];
  };
}

export interface StructuredMealPlan {
  theme: string;
  days:  MealPlanDay[];
  weekly_summary: {
    avg_calories:          number;
    avg_protein_g:         number;
    avg_carbs_g:           number;
    avg_fat_g:             number;
    avg_fiber_g:           number;
    shopping_list:         string[];
    estimated_grocery_cost:string;
    meal_prep_tips:        string[];
  };
}

export interface MealPlanResponse {
  plan_id:      string;
  member_id:    string;
  meal_plan:    StructuredMealPlan;
  profile:      NutritionProfile;
  generated_at: string | null;
}

export interface MealPlanHistoryItem {
  plan_id:      string;
  theme:        string;
  avg_calories: number;
  generated_at: string | null;
}

export const mealPlanService = {
  generate: (data: { member_id: string; nutrition_profile?: NutritionProfile }) =>
    api.post<MealPlanResponse>('/meal-plan/generate', data),
  get: (memberId: string) =>
    api.get<MealPlanResponse>(`/meal-plan/${memberId}`),
  getHistory: (memberId: string) =>
    api.get<MealPlanHistoryItem[]>(`/meal-plan/${memberId}/history`),
};

export const inquiryService = {
  add: (data: Record<string, unknown>) => api.post('/inquiry/add', data),
  list: () => api.get('/inquiry/list'),
  publicSubmit: (data: {
    name: string;
    email?: string | null;
    phone?: string | null;
    company?: string | null;
    category?: 'general' | 'sales' | 'support' | 'partnership' | 'other';
    message: string;
    page_url?: string | null;
  }) => api.post('/inquiry/public', data),
};

export interface PricingPlan {
  id: string;
  name: string;
  price_display: string;
  period_label: string;
  annual_display: string | null;
  annual_display_alt?: string | null;
  description: string;
  features: string[];
  cta_label?: string | null;
  is_featured?: boolean;
  sort_order?: number;
  /** Amount in paise (₹1 = 100 paise) for Razorpay. Omit for "Talk to sales" plans. */
  amount_paise?: number | null;
  /** One-time annual total in paise (discounted). */
  yearly_amount_paise?: number | null;
  /** Subscription duration in days (e.g. 30, 90, 365) — default term if no order metadata. */
  duration_days?: number;
  max_members?: number | null;
  max_trainers?: number | null;
}

export const pricingService = {
  getPublic: () => api.get<PricingPlan[]>('/plans/public'),
  list: () => api.get<PricingPlan[]>('/plans'),
  get: (id: string) => api.get<PricingPlan>(`/plans/${encodeURIComponent(id)}`),
  create: (data: Omit<PricingPlan, 'id'> & { name: string; price_display: string; description: string; features: string[] }) =>
    api.post<PricingPlan>('/plans', data),
  update: (id: string, data: Partial<Omit<PricingPlan, 'id'>>) => api.put<PricingPlan>(`/plans/${id}`, data),
  delete: (id: string) => api.delete(`/plans/${id}`),
};

export interface RazorpayOrderResponse {
  order_id: string;
  amount: number;
  currency: string;
  key_id: string;
}

export interface Coupon {
  id: string;
  code: string;
  description?: string | null;
  discount_type: 'percent' | 'fixed_paise';
  discount_value: number;
  max_discount_paise?: number | null;
  max_redemptions?: number | null;
  redemption_count?: number;
  valid_from?: string | null;
  valid_until?: string | null;
  applies_to: 'subscription' | 'all';
  plan_ids: string[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export const couponService = {
  list: () => api.get<Coupon[]>('/coupons'),
  create: (data: {
    code: string;
    discount_type: 'percent' | 'fixed_paise';
    discount_value: number;
    description?: string | null;
    max_discount_paise?: number | null;
    max_redemptions?: number | null;
    valid_from?: string | null;
    valid_until?: string | null;
    applies_to?: 'subscription' | 'all';
    plan_ids?: string[];
    is_active?: boolean;
  }) => api.post<Coupon>('/coupons', data),
  update: (id: string, data: Partial<Omit<Coupon, 'id' | 'redemption_count'>>) => api.put<Coupon>(`/coupons/${id}`, data),
  delete: (id: string) => api.delete(`/coupons/${id}`),
  validate: (data: {
    code: string;
    plan_id: string;
    billing_mode?: 'monthly' | 'yearly';
    duration_months?: 1 | 3 | 6 | 12;
  }) =>
    api.post<{
      valid: boolean;
      detail?: string;
      code?: string;
      coupon_id?: string;
      base_amount_paise?: number;
      discount_paise?: number;
      final_amount_paise?: number;
    }>('/coupons/validate', data),
};

export const razorpayService = {
  createOrder: (data: {
    plan_id?: string;
    amount_paise?: number;
    currency?: string;
    billing_mode?: 'monthly' | 'yearly';
    duration_months?: 1 | 3 | 6 | 12;
    coupon_code?: string | null;
  }) => api.post<RazorpayOrderResponse>('/razorpay/create-order', data),
  verify: (data: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string; plan_id?: string }) =>
    api.post<{ detail: string; order_id: string; payment_id: string; amount: number; plan_id: string | null }>('/razorpay/verify', data),
  checkoutEvent: (data: { order_id: string; status: 'cancelled' | 'failed'; reason?: string | null }) =>
    api.post<{ detail: string; order_id: string; status: string }>('/razorpay/checkout-event', data),
  payments: () =>
    api.get<
      Array<{
        id: string;
        order_id: string;
        payment_id: string | null;
        amount: number;
        currency: string;
        status: string;
        plan_id: string | null;
        plan_name?: string | null;
        billing_mode?: string | null;
        duration_months?: number | null;
        duration_days?: number | null;
        failure_reason?: string | null;
        created_at: string;
        paid_at: string | null;
      }>
    >('/razorpay/payments'),
};

export interface PlatformInvoiceSettingsDoc {
  _id: string;
  legal_name?: string | null;
  registered_office?: string | null;
  website?: string | null;
  support_email?: string | null;
  support_phone?: string | null;
  company_gstin?: string | null;
  gst_enabled?: boolean;
  gst_rate_percent?: number;
  invoice_due_days?: number;
  notes_text?: string | null;
  terms_text?: string | null;
  signatory_block?: string | null;
  logo_data_url?: string | null;
  updated_at?: string | null;
}

export const platformInvoiceService = {
  get: () => api.get<PlatformInvoiceSettingsDoc>('/platform/invoice-settings'),
  update: (data: Partial<Omit<PlatformInvoiceSettingsDoc, '_id' | 'updated_at'>>) =>
    api.patch<PlatformInvoiceSettingsDoc>('/platform/invoice-settings', data),
};

export const salesService = {
  meetingRequest: (data: {
    name: string;
    email: string;
    phone?: string | null;
    gym_name?: string | null;
    plan_interest?: string | null;
    preferred_datetime?: string | null;
    message?: string | null;
  }) => api.post('/sales/meeting-request', data),
};

export interface Testimonial {
  id: string;
  name: string;
  role?: string | null;
  text: string;
  rating?: number;
  image?: string | null;
  sort_order?: number;
  created_at?: string;
  updated_at?: string;
}

export const testimonialService = {
  getPublic: () => api.get<Testimonial[]>('/testimonials/public'),
  list: () => api.get<Testimonial[]>('/testimonials'),
  create: (data: { name: string; role?: string; text: string; rating?: number; image?: string; sort_order?: number }) =>
    api.post<Testimonial>('/testimonials', data),
  update: (id: string, data: Partial<{ name: string; role: string; text: string; rating: number; image: string; sort_order: number }>) =>
    api.put<Testimonial>(`/testimonials/${id}`, data),
  delete: (id: string) => api.delete(`/testimonials/${id}`),
};

export interface Ticket {
  id: string;
  subject: string;
  category: string;
  reason?: string | null;
  message: string;
  email: string;
  name?: string | null;
  phone?: string | null;
  user_id?: string | null;
  user_role?: string | null;
  user_created_at?: string | null;
  gym_id?: string | null;
  gym_name?: string | null;
  status: string;
  admin_notes?: string | null;
  solved_at?: string | null;
  created_at: string;
  updated_at: string;
}

export const ticketService = {
  create: (data: {
    subject: string;
    category?: string;
    reason?: string | null;
    message: string;
    email: string;
    name?: string;
    phone?: string;
    company?: string;
    gym_name?: string;
    priority?: 'low' | 'medium' | 'high' | 'urgent';
    preferred_contact?: 'email' | 'phone' | 'whatsapp';
    page_url?: string;
  }) =>
    api.post<Ticket>('/tickets', data),
  contact: (data: { name: string; email: string; phone?: string; company?: string; subject: string; category?: string; message: string }) =>
    api.post<{ detail: string }>('/tickets/contact', data),
  list: () => api.get<Ticket[]>('/tickets'),
  get: (id: string) => api.get<Ticket>(`/tickets/${id}`),
  update: (id: string, data: { status?: string; admin_notes?: string }) =>
    api.patch<Ticket>(`/tickets/${id}`, data),
};

export interface AuditEvent {
  id: string;
  actor_id?: string | null;
  actor_role?: string | null;
  actor_email?: string | null;
  actor_name?: string | null;
  action: string;
  entity_type?: string | null;
  entity_id?: string | null;
  gym_id?: string | null;
  summary?: string | null;
  meta?: any;
  ip?: string | null;
  user_agent?: string | null;
  created_at: string;
}

export const auditService = {
  list: (params?: {
    q?: string;
    action?: string;
    entity_type?: string;
    actor_role?: string;
    gym_id?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  }) => api.get<{ items: AuditEvent[]; total: number; limit: number; offset: number }>('/audit/list', { params }),
};

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: string[];
  status: 'draft' | 'published';
  publish_at?: string | null;
  expires_at?: string | null;
  published_at?: string | null;
  created_by?: string | null;
  created_by_email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmailTemplate {
  id: string;
  name: string;
  key: string;
  category?: string | null;
  subject: string;
  html?: string | null;
  text?: string | null;
  is_active: boolean;
  created_by?: string | null;
  created_by_email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface MessageCampaign {
  id: string;
  title: string;
  channel: 'sms' | 'whatsapp';
  message: string;
  to: string[];
  status: 'draft' | 'sent';
  sent_at?: string | null;
  provider?: string | null;
  provider_meta?: any;
  created_by?: string | null;
  created_by_email?: string | null;
  created_at: string;
  updated_at: string;
}

export const operationsService = {
  announcements: {
    list: (params?: { q?: string; status?: string; limit?: number; offset?: number }) =>
      api.get<{ items: Announcement[]; total: number; limit: number; offset: number }>('/ops/announcements', { params }),
    create: (data: Partial<Announcement> & { title: string; body: string; audience?: string[]; status?: 'draft' | 'published' }) =>
      api.post<Announcement>('/ops/announcements', data),
    update: (id: string, data: Partial<Announcement>) => api.put<Announcement>(`/ops/announcements/${id}`, data),
    delete: (id: string) => api.delete(`/ops/announcements/${id}`),
  },
  emailTemplates: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; type?: string; limit?: number; offset?: number }) =>
      api.get<{ items: EmailTemplate[]; total: number; limit: number; offset: number }>('/ops/email-templates', { params }),
    create: (data: {
      name: string;
      key: string;
      category?: string | null;
      subject: string;
      html?: string | null;
      text?: string | null;
      is_active?: boolean;
    }) => api.post<EmailTemplate>('/ops/email-templates', data),
    update: (id: string, data: Partial<EmailTemplate>) => api.put<EmailTemplate>(`/ops/email-templates/${id}`, data),
    delete: (id: string) => api.delete(`/ops/email-templates/${id}`),
  },
  messageCampaigns: {
    list: (params?: { q?: string; status?: 'draft' | 'sent'; type?: 'sms' | 'whatsapp'; limit?: number; offset?: number }) =>
      api.get<{ items: MessageCampaign[]; total: number; limit: number; offset: number }>('/ops/message-campaigns', { params }),
    create: (data: { title: string; channel: 'sms' | 'whatsapp'; message: string; to: string[]; status?: 'draft' | 'sent' }) =>
      api.post<MessageCampaign>('/ops/message-campaigns', data),
    update: (id: string, data: Partial<MessageCampaign>) => api.put<MessageCampaign>(`/ops/message-campaigns/${id}`, data),
    delete: (id: string) => api.delete(`/ops/message-campaigns/${id}`),
  },
};

export type GymWeeklySchedule = {
  mon: { closed: boolean; open?: string | null; close?: string | null };
  tue: { closed: boolean; open?: string | null; close?: string | null };
  wed: { closed: boolean; open?: string | null; close?: string | null };
  thu: { closed: boolean; open?: string | null; close?: string | null };
  fri: { closed: boolean; open?: string | null; close?: string | null };
  sat: { closed: boolean; open?: string | null; close?: string | null };
  sun: { closed: boolean; open?: string | null; close?: string | null };
};

export type GymSchedule = {
  weekly: GymWeeklySchedule;
  closures: Array<{ date: string; label?: string | null }>;
};

export const gymScheduleService = {
  get: () => api.get<{ gym_id: string; gym_name?: string | null; schedule: GymSchedule }>('/gym/schedule'),
  update: (data: GymSchedule) => api.patch<{ gym_id: string; gym_name?: string | null; schedule: GymSchedule }>('/gym/schedule', data),
};

export interface GymAnnouncement {
  id: string;
  gym_id: string;
  title: string;
  body: string;
  audience: Array<'trainer' | 'member' | 'all'>;
  status: 'draft' | 'published';
  pinned?: boolean;
  publish_at?: string | null;
  expires_at?: string | null;
  published_at?: string | null;
  created_at: string;
  updated_at: string;
  seen?: boolean;
}

export const gymOpsService = {
  announcements: {
    list: (params?: { q?: string; status?: 'draft' | 'published'; limit?: number; offset?: number }) =>
      api.get<{ items: GymAnnouncement[]; total: number; limit: number; offset: number }>('/gym-ops/announcements', { params }),
    create: (data: Partial<GymAnnouncement> & { title: string; body: string }) =>
      api.post<GymAnnouncement>('/gym-ops/announcements', data),
    update: (id: string, data: Partial<GymAnnouncement>) => api.put<GymAnnouncement>(`/gym-ops/announcements/${id}`, data),
    delete: (id: string) => api.delete(`/gym-ops/announcements/${id}`),
    mine: (params?: { limit?: number }) => api.get<{ items: GymAnnouncement[] }>('/gym-ops/announcements/mine', { params }),
    seen: (id: string) => api.post(`/gym-ops/announcements/${id}/seen`, {}),
  },
};

export type WebsiteStatus = 'draft' | 'published';

export interface WebsitePage {
  id: string;
  title: string;
  slug: string;
  status: WebsiteStatus;
  layout?: string | null;
  sections_json?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebsiteMenu {
  id: string;
  location: 'header' | 'footer' | 'dashboard' | 'other';
  name: string;
  items_json: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteContentBlock {
  id: string;
  key: string;
  label?: string | null;
  value?: string | null;
  type: 'text' | 'markdown' | 'json';
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteMediaAsset {
  id: string;
  name: string;
  url: string;
  kind: 'image' | 'video' | 'file' | 'other';
  tags: string[];
  created_at: string;
  updated_at: string;
}

export interface WebsiteSeoEntry {
  id: string;
  path: string;
  title?: string | null;
  description?: string | null;
  canonical_url?: string | null;
  og_title?: string | null;
  og_description?: string | null;
  og_type?: string | null;
  og_image_url?: string | null;
  twitter_card?: 'summary' | 'summary_large_image' | 'app' | 'player' | 'other';
  twitter_title?: string | null;
  twitter_description?: string | null;
  twitter_image_url?: string | null;
  robots_directives?: string[];
  schema_json?: string | null;
  keywords: string[];
  indexable: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteBlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt?: string | null;
  content: string;
  status: WebsiteStatus;
  tags: string[];
  published_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebsitePromotion {
  id: string;
  title: string;
  placement: 'home' | 'pricing' | 'global' | 'other';
  message: string;
  cta_label?: string | null;
  cta_url?: string | null;
  start_at?: string | null;
  end_at?: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteForm {
  id: string;
  name: string;
  key: string;
  fields_json: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteBrandAsset {
  id: string;
  name: string;
  kind: 'logo' | 'icon' | 'color' | 'font' | 'doc' | 'other';
  url?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface WebsiteIntegration {
  id: string;
  provider: string;
  name: string;
  config_json?: string | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface WebsiteAnalyticsSetting {
  id: string;
  key: string;
  value?: string | null;
  type: 'text' | 'json';
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface PendingApprovalUser {
  id: string;
  name: string;
  email: string;
  profile_image_url?: string | null;
  role: 'trainer' | 'member';
  gym_id?: string;
  gym_name?: string | null;
  approval_status: 'pending' | 'approved' | 'rejected';
  rejection_reason?: string | null;
  created_at?: string;
  updated_at?: string;
  access_expires_at?: string | null;
}

export const websiteService = {
  overview: () =>
    api.get<{
      counts: Record<string, number>;
      kpis: {
        pages: { total: number; published: number; draft: number };
        blog: { total: number; published: number; draft: number };
        promotions: { total: number; active: number; inactive: number };
        menus: { total: number; active: number };
        content: { total: number; active: number };
        integrations: { total: number; enabled: number };
        analytics: { total: number; enabled: number };
        seo: { total: number; coverage_ratio: number };
        media: { total: number };
        forms: { total: number };
        branding: { total: number };
      };
      generated_at: string;
    }>('/website/overview'),

  pages: {
    list: (params?: { q?: string; status?: string; limit?: number; offset?: number }) =>
      api.get<{ items: WebsitePage[]; total: number; limit: number; offset: number }>('/website/pages', { params }),
    create: (data: Pick<WebsitePage, 'title' | 'slug' | 'status'> & Partial<Pick<WebsitePage, 'layout' | 'sections_json'>>) =>
      api.post<WebsitePage>('/website/pages', data),
    update: (id: string, data: Partial<WebsitePage>) => api.put<WebsitePage>(`/website/pages/${id}`, data),
    delete: (id: string) => api.delete(`/website/pages/${id}`),
  },

  menus: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteMenu[]; total: number; limit: number; offset: number }>('/website/menus', { params }),
    create: (data: Pick<WebsiteMenu, 'name' | 'items_json' | 'location'> & Partial<Pick<WebsiteMenu, 'is_active'>>) =>
      api.post<WebsiteMenu>('/website/menus', data),
    update: (id: string, data: Partial<WebsiteMenu>) => api.put<WebsiteMenu>(`/website/menus/${id}`, data),
    delete: (id: string) => api.delete(`/website/menus/${id}`),
  },

  content: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteContentBlock[]; total: number; limit: number; offset: number }>('/website/content', { params }),
    create: (data: Pick<WebsiteContentBlock, 'key' | 'type'> & Partial<Pick<WebsiteContentBlock, 'label' | 'value' | 'is_active'>>) =>
      api.post<WebsiteContentBlock>('/website/content', data),
    update: (id: string, data: Partial<WebsiteContentBlock>) => api.put<WebsiteContentBlock>(`/website/content/${id}`, data),
    delete: (id: string) => api.delete(`/website/content/${id}`),
  },

  media: {
    list: (params?: { q?: string; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteMediaAsset[]; total: number; limit: number; offset: number }>('/website/media', { params }),
    create: (data: Pick<WebsiteMediaAsset, 'name' | 'url' | 'kind'> & Partial<Pick<WebsiteMediaAsset, 'tags'>>) =>
      api.post<WebsiteMediaAsset>('/website/media', data),
    update: (id: string, data: Partial<WebsiteMediaAsset>) => api.put<WebsiteMediaAsset>(`/website/media/${id}`, data),
    delete: (id: string) => api.delete(`/website/media/${id}`),
  },

  seo: {
    list: (params?: { q?: string; indexable?: boolean; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteSeoEntry[]; total: number; limit: number; offset: number }>('/website/seo', { params }),
    create: (data: Omit<WebsiteSeoEntry, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsiteSeoEntry>('/website/seo', data),
    update: (id: string, data: Partial<WebsiteSeoEntry>) => api.put<WebsiteSeoEntry>(`/website/seo/${id}`, data),
    delete: (id: string) => api.delete(`/website/seo/${id}`),
  },

  blog: {
    list: (params?: { q?: string; status?: string; tag?: string; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteBlogPost[]; total: number; limit: number; offset: number }>('/website/blog', { params }),
    create: (data: Omit<WebsiteBlogPost, 'id' | 'created_at' | 'updated_at' | 'published_at'> & Partial<Pick<WebsiteBlogPost, 'published_at'>>) =>
      api.post<WebsiteBlogPost>('/website/blog', data),
    update: (id: string, data: Partial<WebsiteBlogPost>) => api.put<WebsiteBlogPost>(`/website/blog/${id}`, data),
    delete: (id: string) => api.delete(`/website/blog/${id}`),
  },

  promotions: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsitePromotion[]; total: number; limit: number; offset: number }>('/website/promotions', { params }),
    create: (data: Omit<WebsitePromotion, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsitePromotion>('/website/promotions', data),
    update: (id: string, data: Partial<WebsitePromotion>) => api.put<WebsitePromotion>(`/website/promotions/${id}`, data),
    delete: (id: string) => api.delete(`/website/promotions/${id}`),
  },

  forms: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteForm[]; total: number; limit: number; offset: number }>('/website/forms', { params }),
    create: (data: Omit<WebsiteForm, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsiteForm>('/website/forms', data),
    update: (id: string, data: Partial<WebsiteForm>) => api.put<WebsiteForm>(`/website/forms/${id}`, data),
    delete: (id: string) => api.delete(`/website/forms/${id}`),
  },

  branding: {
    list: (params?: { q?: string; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteBrandAsset[]; total: number; limit: number; offset: number }>('/website/branding', { params }),
    create: (data: Omit<WebsiteBrandAsset, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsiteBrandAsset>('/website/branding', data),
    update: (id: string, data: Partial<WebsiteBrandAsset>) => api.put<WebsiteBrandAsset>(`/website/branding/${id}`, data),
    delete: (id: string) => api.delete(`/website/branding/${id}`),
  },

  integrations: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteIntegration[]; total: number; limit: number; offset: number }>('/website/integrations', { params }),
    create: (data: Omit<WebsiteIntegration, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsiteIntegration>('/website/integrations', data),
    update: (id: string, data: Partial<WebsiteIntegration>) => api.put<WebsiteIntegration>(`/website/integrations/${id}`, data),
    delete: (id: string) => api.delete(`/website/integrations/${id}`),
  },

  analytics: {
    list: (params?: { q?: string; status?: 'active' | 'inactive'; limit?: number; offset?: number }) =>
      api.get<{ items: WebsiteAnalyticsSetting[]; total: number; limit: number; offset: number }>('/website/analytics', { params }),
    create: (data: Omit<WebsiteAnalyticsSetting, 'id' | 'created_at' | 'updated_at'>) => api.post<WebsiteAnalyticsSetting>('/website/analytics', data),
    update: (id: string, data: Partial<WebsiteAnalyticsSetting>) => api.put<WebsiteAnalyticsSetting>(`/website/analytics/${id}`, data),
    delete: (id: string) => api.delete(`/website/analytics/${id}`),
  },
};

export const approvalsService = {
  list: (params?: { q?: string; role?: 'trainer' | 'member'; status?: 'pending' | 'approved' | 'rejected'; limit?: number; offset?: number }) =>
    api.get<{ items: PendingApprovalUser[]; total: number; limit: number; offset: number }>('/approvals/list', { params }),
  approve: (id: string, data?: { note?: string; expires_at?: string | null }) => api.put<PendingApprovalUser>(`/approvals/${id}/approve`, data || {}),
  reject: (id: string, data: { reason: string }) => api.put<PendingApprovalUser>(`/approvals/${id}/reject`, data),
};

export interface HomeOverviewStats {
  gyms_onboarded: number;
  active_members: number;
  ai_plans_generated: number;
  uptime_seconds: number;
  uptime_display: string;
}

export interface HomeCoverage {
  cities_count: number;
  cities: string[];
}

export interface HomeVerifiedGym {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  member_count: number;
  is_verified: boolean;
  verified_at?: string | null;
}

export interface HomeOverviewResponse {
  stats: HomeOverviewStats;
  coverage: HomeCoverage;
  verified_gyms: HomeVerifiedGym[];
}

export const homeService = {
  getPublicOverview: () => api.get<HomeOverviewResponse>('/gym/public-overview'),
};
