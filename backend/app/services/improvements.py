from datetime import UTC, datetime

from app.extensions import db
from app.models import CampaignMetric, CustomerSegment, ImprovementSuggestion, Offer
from app.security import scoped_query

MIN_METRICS_FOR_SUGGESTIONS = 3


def evaluate_improvement_suggestions(business_id: int) -> list[ImprovementSuggestion]:
    """Run deterministic evidence checks first; only emit suggestions backed by real numbers."""
    metrics = (
        scoped_query(CampaignMetric, business_id)
        .order_by(CampaignMetric.period_start.asc(), CampaignMetric.id.asc())
        .all()
    )
    existing_open_keys = {
        s.rule_key
        for s in scoped_query(ImprovementSuggestion, business_id)
        .filter(ImprovementSuggestion.status == "open")
        .all()
    }

    new_suggestions: list[ImprovementSuggestion] = []

    if len(metrics) < MIN_METRICS_FOR_SUGGESTIONS:
        if "insufficient_data" not in existing_open_keys:
            s = ImprovementSuggestion(
                business_id=business_id,
                rule_key="insufficient_data",
                headline="Not enough campaign data yet for conclusions",
                plain_explanation=(
                    f"You have {len(metrics)} campaign result entry(s). Enter at least "
                    f"{MIN_METRICS_FOR_SUGGESTIONS} weekly entries so MarketMate can compare what worked."
                ),
                evidence_json={
                    "entries_count": len(metrics),
                    "min_required": MIN_METRICS_FOR_SUGGESTIONS,
                    "data_sources": list({m.data_quality_label for m in metrics}) or ["none"],
                },
                status="open",
            )
            db.session.add(s)
            new_suggestions.append(s)
        db.session.commit()
        return scoped_query(ImprovementSuggestion, business_id).order_by(ImprovementSuggestion.id.desc()).all()

    # Clear prior insufficient_data notice once threshold is met
    db.session.query(ImprovementSuggestion).filter(
        ImprovementSuggestion.business_id == business_id,
        ImprovementSuggestion.rule_key == "insufficient_data",
        ImprovementSuggestion.status == "open",
    ).update({"status": "dismissed"})

    # Rule 1: Posts with a photo vs without a photo
    photo_rows = [m for m in metrics if m.has_photo]
    no_photo_rows = [m for m in metrics if not m.has_photo]
    if len(photo_rows) >= 2 and len(no_photo_rows) >= 1:
        avg_photo_enq = sum(m.enquiries for m in photo_rows) / len(photo_rows)
        avg_no_photo_enq = sum(m.enquiries for m in no_photo_rows) / len(no_photo_rows)
        if avg_no_photo_enq > 0 and avg_photo_enq >= avg_no_photo_enq * 1.4:
            ratio = round(avg_photo_enq / avg_no_photo_enq, 1)
            if "photo_enquiry_lift" not in existing_open_keys:
                s = ImprovementSuggestion(
                    business_id=business_id,
                    campaign_id=photo_rows[-1].campaign_id,
                    rule_key="photo_enquiry_lift",
                    headline=f"Posts with a photo averaged {ratio}x more enquiries",
                    plain_explanation=(
                        f"Across your last {len(metrics)} recorded updates, entries with a photo averaged "
                        f"{avg_photo_enq:.1f} enquiries vs {avg_no_photo_enq:.1f} without a photo. "
                        "Try attaching a clear product photo to your next scheduled post."
                    ),
                    evidence_json={
                        "photo_entries": len(photo_rows),
                        "no_photo_entries": len(no_photo_rows),
                        "avg_photo_enquiries": round(avg_photo_enq, 2),
                        "avg_no_photo_enquiries": round(avg_no_photo_enq, 2),
                        "multiplier": ratio,
                        "data_sources": sorted({m.data_quality_label for m in metrics}),
                    },
                    status="open",
                )
                db.session.add(s)
                new_suggestions.append(s)

    # Rule 2: High clicks but low enquiries (< 8% click-to-enquiry)
    total_clicks = sum(m.clicks for m in metrics)
    total_enquiries = sum(m.enquiries for m in metrics)
    if total_clicks >= 30 and (total_enquiries / total_clicks) < 0.08:
        rate_pct = round((total_enquiries / total_clicks) * 100, 1)
        if "click_to_enquiry_gap" not in existing_open_keys:
            s = ImprovementSuggestion(
                business_id=business_id,
                campaign_id=metrics[-1].campaign_id,
                rule_key="click_to_enquiry_gap",
                headline="People are clicking, but few are messaging you",
                plain_explanation=(
                    f"You recorded {total_clicks} clicks and {total_enquiries} enquiries ({rate_pct}% enquiry rate). "
                    "Add a clearer call-to-action such as your price range and a direct WhatsApp/phone prompt."
                ),
                evidence_json={
                    "total_clicks": total_clicks,
                    "total_enquiries": total_enquiries,
                    "enquiry_rate_pct": rate_pct,
                    "data_sources": sorted({m.data_quality_label for m in metrics}),
                },
                status="open",
            )
            db.session.add(s)
            new_suggestions.append(s)

    # Rule 3: Lapsed customers with no active offer
    lapsed_seg = (
        scoped_query(CustomerSegment, business_id)
        .filter(CustomerSegment.rule_key == "lapsed_60_days", CustomerSegment.status == "computed")
        .first()
    )
    active_offers = (
        scoped_query(Offer, business_id)
        .filter(Offer.status == "active")
        .count()
    )
    if (
        lapsed_seg
        and lapsed_seg.member_count >= 2
        and active_offers == 0
        and "lapsed_customer_offer" not in existing_open_keys
    ):
        s = ImprovementSuggestion(
            business_id=business_id,
            rule_key="lapsed_customer_offer",
            headline=f"{lapsed_seg.member_count} past customers haven't visited in 60 days",
            plain_explanation=(
                f"Your '{lapsed_seg.everyday_name}' group has {lapsed_seg.member_count} customers and no active "
                "offer right now. Consider creating a safe small-margin welcome-back offer in Offer Lab."
            ),
            evidence_json={
                "segment_name": lapsed_seg.everyday_name,
                "member_count": lapsed_seg.member_count,
                "active_offers": active_offers,
                "data_sources": ["entered_customers"],
            },
            status="open",
        )
        db.session.add(s)
        new_suggestions.append(s)

    db.session.commit()
    return scoped_query(ImprovementSuggestion, business_id).order_by(ImprovementSuggestion.id.desc()).all()


def update_suggestion_status(
    suggestion: ImprovementSuggestion,
    *,
    status: str,
) -> ImprovementSuggestion:
    suggestion.status = status
    if status == "done":
        suggestion.applied_at = datetime.now(UTC)
        # Attach non-causal comparison if a newer metric entry exists after prior baseline
        metrics = (
            scoped_query(CampaignMetric, suggestion.business_id)
            .order_by(CampaignMetric.period_start.asc(), CampaignMetric.id.asc())
            .all()
        )
        if len(metrics) >= 2:
            prev = metrics[-2]
            latest = metrics[-1]
            suggestion.followup_campaign_id = latest.campaign_id
            suggestion.followup_comparison_json = {
                "baseline_label": prev.label,
                "baseline_enquiries": prev.enquiries,
                "latest_label": latest.label,
                "latest_enquiries": latest.enquiries,
                "note": "Observed comparison only — external factors (season, timing, pricing) may also affect results.",
            }
    db.session.commit()
    return suggestion
