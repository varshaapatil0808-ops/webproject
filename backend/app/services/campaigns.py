from app.models import Business, Product


def build_campaign_suggestion(
    *,
    business: Business,
    product: Product | None,
    goal: str,
    budget_inr: int,
    duration_weeks: int,
    season: str,
) -> dict:
    item_label = product.name if product else f"{business.business_type} favourites"
    season_label = season.strip() or "everyday"

    if budget_inr == 0:
        budget_reasoning = (
            "Your budget is ₹0, so every slot focuses on free organic steps: shopfront photos, "
            "WhatsApp status updates, and local hashtags."
        )
    elif budget_inr < 1500:
        budget_reasoning = (
            f"With ₹{budget_inr}, keep 80% organic and use a small ₹{budget_inr} local radius boost "
            f"around {business.location} on your best-performing Week 1 photo."
        )
    else:
        budget_reasoning = (
            f"With ₹{budget_inr}, run organic stories early each week and put ₹{int(budget_inr / duration_weeks)} "
            f"per week behind your top offer for {business.target_audience}."
        )

    reasoning_plain = (
        f"Suggested for {business.name} ({business.business_type} in {business.location}) focusing on "
        f"'{item_label}' for the {season_label} season with goal: '{goal}'. {budget_reasoning}"
    )

    slot_templates = [
        ("photo_post", "Post a clear daylight photo", f"Fresh {item_label} ready today at {business.name} in {business.location}."),
        ("story_update", "Share a quick behind-the-scenes story", f"Making {item_label} for {business.target_audience} — reply to reserve yours."),
        ("offer_reminder", "Highlight customer benefit or safe offer", f"Visit {business.name} this week for {item_label} ({season_label} pick)."),
    ]

    slots: list[dict] = []
    for week in range(1, duration_weeks + 1):
        for idx, (slot_type, task_title, caption) in enumerate(slot_templates, start=1):
            day_label = f"Week {week} · {['Mon', 'Thu', 'Sat'][idx - 1]}"
            slots.append(
                {
                    "week_number": week,
                    "day_label": day_label,
                    "slot_type": slot_type,
                    "task_title": f"{task_title} (Week {week})",
                    "suggested_caption": caption,
                    "status": "pending",
                }
            )

    return {
        "title": f"{season_label.title()} {item_label} — {duration_weeks}-Week Plan",
        "goal": goal,
        "budget_inr": budget_inr,
        "duration_weeks": duration_weeks,
        "reasoning_plain": reasoning_plain,
        "slots": slots,
    }
