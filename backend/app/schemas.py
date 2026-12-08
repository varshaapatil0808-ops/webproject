from datetime import date
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator


def _strip_required(v: str) -> str:
    return v.strip()


class RegisterInput(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@")[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned


class LoginInput(BaseModel):
    email: str = Field(min_length=5, max_length=255)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        return v.strip().lower()


class PasswordResetRequestInput(BaseModel):
    email: str = Field(min_length=5, max_length=255)

    @field_validator("email")
    @classmethod
    def clean_email(cls, v: str) -> str:
        return v.strip().lower()


class PasswordResetConfirmInput(BaseModel):
    token: str = Field(min_length=8, max_length=200)
    new_password: str = Field(min_length=8, max_length=128)


class ChangePasswordInput(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class BusinessSetupInput(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    business_type: str = Field(min_length=2, max_length=100)
    location: str = Field(min_length=2, max_length=160)
    target_audience: str = Field(min_length=2, max_length=500)
    brand_tone: str = Field(default="Warm & friendly", max_length=80)
    social_handles: dict[str, str] = Field(default_factory=dict)
    monthly_budget_inr: int = Field(default=2000, ge=0, le=10_000_000)
    tagline: str = Field(default="Your marketing, made simple.", max_length=200)
    plain_words_enabled: bool = True

    @field_validator("name", "business_type", "location", "target_audience", "brand_tone", "tagline", mode="before")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class BusinessUpdateInput(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    business_type: str | None = Field(default=None, min_length=2, max_length=100)
    location: str | None = Field(default=None, min_length=2, max_length=160)
    target_audience: str | None = Field(default=None, min_length=2, max_length=500)
    brand_tone: str | None = Field(default=None, min_length=2, max_length=80)
    social_handles: dict[str, str] | None = None
    monthly_budget_inr: int | None = Field(default=None, ge=0, le=10_000_000)
    tagline: str | None = Field(default=None, min_length=1, max_length=200)
    plain_words_enabled: bool | None = None

    @field_validator("name", "business_type", "location", "target_audience", "brand_tone", "tagline", mode="before")
    @classmethod
    def strip_opt(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v


class ProductInput(BaseModel):
    name: str = Field(min_length=1, max_length=160)
    price: float = Field(gt=0, le=10_000_000)
    cost: float | None = Field(default=None, ge=0, le=10_000_000)
    description: str = Field(default="", max_length=1000)
    data_quality_label: Literal["entered", "imported", "sample_data"] = "entered"

    @field_validator("name", "description", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class ContentGenerateInput(BaseModel):
    product_id: int | None = None
    content_type: Literal["caption", "hashtags", "promo", "festival"] = "caption"
    tone: str = Field(default="Warm & friendly", max_length=64)
    length: Literal["short", "medium", "long"] = "medium"
    occasion: str = Field(default="", max_length=120)
    extra_context: str = Field(default="", max_length=300)


class ContentUpdateInput(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    body: str | None = Field(default=None, min_length=1, max_length=4000)
    hashtags: list[str] | None = None
    status: Literal["draft", "approved", "archived"] | None = None

    @field_validator("title", "body", mode="before")
    @classmethod
    def strip_opt(cls, v: str | None) -> str | None:
        return v.strip() if isinstance(v, str) else v


class AIContentOutput(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    body: str = Field(min_length=10, max_length=3000)
    hashtags: list[str] = Field(default_factory=list, max_length=15)
    review_note: str = Field(
        default="AI draft ready for owner review. Check prices and details before posting."
    )


class CampaignSuggestInput(BaseModel):
    product_id: int | None = None
    goal: str = Field(min_length=2, max_length=200)
    budget_inr: int = Field(ge=0, le=10_000_000)
    duration_weeks: int = Field(default=2, ge=1, le=8)
    season: str = Field(default="everyday", max_length=64)

    @field_validator("goal", "season", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class CampaignSlotInput(BaseModel):
    week_number: int = Field(default=1, ge=1, le=12)
    day_label: str = Field(default="Week 1", min_length=1, max_length=40)
    slot_type: str = Field(default="post", min_length=1, max_length=40)
    task_title: str = Field(default="Publish post", min_length=1, max_length=200)
    suggested_caption: str = Field(default="", max_length=2000)


class CampaignCreateInput(BaseModel):
    product_id: int | None = None
    title: str = Field(min_length=2, max_length=200)
    goal: str = Field(min_length=2, max_length=200)
    budget_inr: int = Field(default=0, ge=0, le=10_000_000)
    duration_weeks: int = Field(default=2, ge=1, le=8)
    start_date: date | None = None
    reasoning_plain: str = Field(default="", max_length=2000)
    slots: list[CampaignSlotInput] = Field(default_factory=list)

    @field_validator("title", "goal", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class CustomerInput(BaseModel):
    display_name: str = Field(min_length=1, max_length=120)
    channel: Literal["phone", "email", "instagram", "walk_in"] = "walk_in"
    contact: str = Field(default="", max_length=120)
    marketing_consent: bool = False
    total_visits: int = Field(default=1, ge=0, le=100_000)
    total_spend: float = Field(default=0.0, ge=0, le=100_000_000)
    last_visit_days_ago: int = Field(default=5, ge=0, le=3650)
    preferred_day: Literal["weekday", "weekend"] = "weekday"
    favorite_product_id: int | None = None

    @field_validator("display_name", "contact", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class CustomerUpdateInput(BaseModel):
    marketing_consent: bool | None = None
    total_visits: int | None = Field(default=None, ge=0, le=100_000)
    total_spend: float | None = Field(default=None, ge=0, le=100_000_000)
    preferred_day: Literal["weekday", "weekend"] | None = None


class MarginPreviewInput(BaseModel):
    product_id: int | None = None
    discount_type: Literal["percent", "flat", "bundle"] = "percent"
    discount_value: float = Field(default=0.0, ge=0, le=1_000_000)


class OfferInput(BaseModel):
    product_id: int | None = None
    segment_id: int | None = None
    title: str = Field(min_length=2, max_length=180)
    discount_type: Literal["percent", "flat", "bundle"] = "percent"
    discount_value: float = Field(ge=0, le=1_000_000)
    expiry_date: date | None = None
    redemption_notes: str = Field(default="", max_length=500)
    confirm_loss_making: bool = False

    @field_validator("title", "redemption_notes", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class CampaignMetricInput(BaseModel):
    campaign_id: int | None = None
    label: str = Field(default="Weekly update", min_length=1, max_length=160)
    period_start: date
    period_end: date
    reach: int = Field(ge=0, le=100_000_000)
    clicks: int = Field(ge=0, le=100_000_000)
    enquiries: int = Field(ge=0, le=100_000_000)
    sales_count: int = Field(ge=0, le=100_000_000)
    revenue: float = Field(ge=0, le=1_000_000_000)
    has_photo: bool = True
    data_quality_label: Literal["entered", "imported", "measured", "estimated", "sample_data"] = "entered"

    @model_validator(mode="after")
    def check_date_order(self) -> "CampaignMetricInput":
        if self.period_end < self.period_start:
            raise ValueError("End date must be on or after start date.")
        return self


class PlanUpdateInput(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    price_inr: int | None = Field(default=None, ge=0, le=1_000_000)
    summary: str | None = Field(default=None, max_length=255)
    monthly_ai_limit: int | None = Field(default=None, ge=1, le=100_000)
    daily_ai_limit: int | None = Field(default=None, ge=1, le=10_000)
    max_outlets: int | None = Field(default=None, ge=1, le=500)
    is_placeholder: bool | None = None
    is_active: bool | None = None


class TemplateCreateInput(BaseModel):
    slug: str = Field(min_length=2, max_length=80)
    name: str = Field(min_length=2, max_length=140)
    category: str = Field(min_length=2, max_length=64)
    prompt_version: str = Field(default="v1", min_length=1, max_length=32)
    system_instructions: str = Field(min_length=5, max_length=2000)

    @field_validator("slug", "name", "category", "system_instructions", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class TemplateUpdateInput(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=140)
    system_instructions: str | None = Field(default=None, min_length=5, max_length=2000)
    is_active: bool | None = None


class ActiveShopInput(BaseModel):
    business_id: int = Field(ge=1)


class BrokerLeadInput(BaseModel):
    business_id: int | None = None
    lead_name: str = Field(min_length=1, max_length=140)
    contact: str = Field(default="", max_length=120)
    interest_note: str = Field(default="", max_length=1000)
    status: Literal["new", "contacted", "qualified", "converted"] = "new"

    @field_validator("lead_name", "contact", "interest_note", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v


class BrokerLeadUpdateInput(BaseModel):
    status: Literal["new", "contacted", "qualified", "converted"] | None = None
    interest_note: str | None = Field(default=None, max_length=1000)


class AreaInsightInput(BaseModel):
    area_name: str = Field(min_length=2, max_length=160)
    category: Literal["demand_trend", "festival_season", "competitor_pricing"] = "demand_trend"
    title: str = Field(min_length=3, max_length=200)
    summary: str = Field(min_length=5, max_length=2000)
    pricing_note: str = Field(default="", max_length=255)

    @field_validator("area_name", "title", "summary", "pricing_note", mode="before")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        return v.strip() if isinstance(v, str) else v
