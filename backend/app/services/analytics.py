from collections import Counter

import pandas as pd

from app.models import CampaignMetric
from app.security import scoped_query


def compute_analytics_overview(business_id: int) -> dict:
    metrics = (
        scoped_query(CampaignMetric, business_id)
        .order_by(CampaignMetric.period_start.asc(), CampaignMetric.id.asc())
        .all()
    )

    if not metrics:
        return {
            "has_data": False,
            "totals": {
                "reach": 0,
                "clicks": 0,
                "enquiries": 0,
                "sales_count": 0,
                "revenue": 0.0,
            },
            "wow_change": None,
            "data_quality_breakdown": {},
            "series": [],
            "note": "No campaign metrics entered yet. Add weekly results or import a CSV to see charts.",
        }

    rows = [
        {
            "id": m.id,
            "campaign_id": m.campaign_id,
            "label": m.label,
            "period_start": m.period_start.isoformat(),
            "period_end": m.period_end.isoformat(),
            "reach": int(m.reach),
            "clicks": int(m.clicks),
            "enquiries": int(m.enquiries),
            "sales_count": int(m.sales_count),
            "revenue": float(m.revenue),
            "has_photo": bool(m.has_photo),
            "data_quality_label": m.data_quality_label,
        }
        for m in metrics
    ]
    df = pd.DataFrame(rows)
    totals = {
        "reach": int(df["reach"].sum()),
        "clicks": int(df["clicks"].sum()),
        "enquiries": int(df["enquiries"].sum()),
        "sales_count": int(df["sales_count"].sum()),
        "revenue": round(float(df["revenue"].sum()), 2),
    }

    wow_change = None
    if len(df) >= 2:
        prev = df.iloc[-2]
        curr = df.iloc[-1]

        def pct_delta(new_val: float, old_val: float) -> float | None:
            if old_val == 0:
                return None
            return round(((new_val - old_val) / old_val) * 100.0, 1)

        wow_change = {
            "reach_pct": pct_delta(float(curr["reach"]), float(prev["reach"])),
            "clicks_pct": pct_delta(float(curr["clicks"]), float(prev["clicks"])),
            "enquiries_pct": pct_delta(float(curr["enquiries"]), float(prev["enquiries"])),
            "sales_pct": pct_delta(float(curr["sales_count"]), float(prev["sales_count"])),
        }

    quality_counts = dict(Counter(df["data_quality_label"].tolist()))
    return {
        "has_data": True,
        "totals": totals,
        "wow_change": wow_change,
        "data_quality_breakdown": quality_counts,
        "series": rows,
        "note": (
            "Includes Sample data entries."
            if "sample_data" in quality_counts
            else "All figures come directly from your entered or imported results."
        ),
    }
