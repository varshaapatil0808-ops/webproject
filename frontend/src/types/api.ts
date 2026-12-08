export type DataQualityLabel = 'entered' | 'imported' | 'measured' | 'estimated' | 'sample_data';

export type UserRole = 'SELLER' | 'BROKER' | 'AREA_EXPERT' | 'ADMIN';

export interface User {
  id: number;
  email: string;
  email_verified: boolean;
  is_platform_admin: boolean;
  role: UserRole;
  assigned_area?: string;
  is_verified_expert?: boolean;
}

export interface Plan {
  id: number;
  slug: string;
  name: string;
  price_inr: number;
  billing_label: string;
  is_placeholder: boolean;
  summary: string;
  monthly_ai_limit: number;
  daily_ai_limit: number;
  max_outlets: number;
  features: string[];
}

export interface Business {
  id: number;
  name: string;
  business_type: string;
  location: string;
  target_audience: string;
  brand_tone: string;
  social_handles: Record<string, string>;
  monthly_budget_inr: number;
  tagline: string;
  plain_words_enabled: boolean;
  completeness_score: number;
  missing_fields: string[];
  plan: Plan | null;
}

export interface Product {
  id: number;
  name: string;
  price: number;
  cost: number | null;
  margin: number | null;
  description: string;
  photo_url: string | null;
  data_quality_label: DataQualityLabel;
}

export interface ContentItem {
  id: number;
  product_id: number | null;
  content_type: 'caption' | 'hashtags' | 'promo' | 'festival';
  tone: string;
  length: string;
  title: string;
  body: string;
  hashtags: string[];
  status: 'draft' | 'approved' | 'archived';
  is_ai_generated: boolean;
  ai_provider: string;
  prompt_template_version: string;
  approved_at: string | null;
  created_at: string;
  review_notice: string;
}

export interface CampaignSlot {
  id: number;
  week_number: number;
  day_label: string;
  slot_type: string;
  task_title: string;
  suggested_caption: string;
  content_item_id: number | null;
  status: 'pending' | 'ready' | 'completed';
}

export interface Campaign {
  id: number;
  product_id: number | null;
  title: string;
  goal: string;
  budget_inr: number;
  duration_weeks: number;
  start_date: string | null;
  end_date: string | null;
  reasoning_plain: string;
  status: string;
  data_quality_label: DataQualityLabel;
  slots: CampaignSlot[];
}

export interface Customer {
  id: number;
  display_name: string;
  channel: string;
  contact_masked: string;
  marketing_consent: boolean;
  consent_recorded_at: string | null;
  total_visits: number;
  total_spend: number;
  last_visit_at: string | null;
  preferred_day: 'weekday' | 'weekend';
  favorite_product_id: number | null;
  data_quality_label: DataQualityLabel;
}

export interface CustomerSegment {
  id: number;
  rule_key: string;
  everyday_name: string;
  ai_explanation: string;
  member_count: number;
  top_product_name: string;
  criteria: Record<string, unknown>;
  status: 'computed' | 'insufficient_data';
}

export interface Offer {
  id: number;
  product_id: number | null;
  segment_id: number | null;
  title: string;
  discount_type: 'percent' | 'flat' | 'bundle';
  discount_value: number;
  estimated_profit_per_item: number | null;
  is_loss_making: boolean;
  profit_guard_warning: string;
  expiry_date: string | null;
  redemption_notes: string;
  status: string;
}

export interface MetricRow {
  id: number;
  campaign_id: number | null;
  label: string;
  period_start: string;
  period_end: string;
  reach: number;
  clicks: number;
  enquiries: number;
  sales_count: number;
  revenue: number;
  has_photo: boolean;
  data_quality_label: DataQualityLabel;
}

export interface AnalyticsOverview {
  has_data: boolean;
  totals: {
    reach: number;
    clicks: number;
    enquiries: number;
    sales_count: number;
    revenue: number;
  };
  wow_change: {
    reach_pct: number | null;
    clicks_pct: number | null;
    enquiries_pct: number | null;
    sales_pct: number | null;
  } | null;
  data_quality_breakdown: Record<string, number>;
  series: MetricRow[];
  note: string;
}

export interface ImprovementSuggestion {
  id: number;
  campaign_id: number | null;
  rule_key: string;
  headline: string;
  plain_explanation: string;
  evidence: Record<string, unknown>;
  status: 'open' | 'done' | 'dismissed';
  applied_at: string | null;
  followup_comparison: Record<string, unknown>;
  created_at: string;
}

export interface ShopSummary {
  id: number;
  name: string;
  business_type: string;
  location: string;
}

export interface BrokerLead {
  id: number;
  broker_user_id: number;
  business_id: number;
  business_name: string;
  lead_name: string;
  contact_masked: string;
  interest_note: string;
  status: 'new' | 'contacted' | 'qualified' | 'converted';
  created_at: string;
}

export interface AreaInsight {
  id: number;
  author_user_id: number;
  author_email: string;
  author_verified: boolean;
  area_name: string;
  category: 'demand_trend' | 'festival_season' | 'competitor_note' | 'pricing_note';
  title: string;
  summary: string;
  pricing_note: string;
  created_at: string;
}

export interface RagRecommendation {
  id: string;
  source_type: 'product' | 'offer' | 'insight' | 'shop';
  source_id: number;
  title: string;
  subtitle: string;
  blurb: string;
  badge: string;
  area: string;
  category: string;
  score: number;
  image_url?: string | null;
  target_path: string;
}
