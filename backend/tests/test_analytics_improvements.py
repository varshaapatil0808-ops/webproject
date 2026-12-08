from tests.conftest import register_and_setup


def test_analytics_suggestions_and_full_owner_flow(client):
    csrf, _ = register_and_setup(client, "flow@example.com", "Flow Books")

    # Below 3 metrics -> insufficient_data suggestion
    client.post(
        "/api/v1/analytics/metrics",
        headers={"X-CSRF-Token": csrf},
        json={
            "label": "Week 1",
            "period_start": "2026-11-01",
            "period_end": "2026-11-07",
            "reach": 200,
            "clicks": 10,
            "enquiries": 2,
            "sales_count": 1,
            "revenue": 400,
            "has_photo": False,
        },
    )
    sugg_early = client.get("/api/v1/improvements").get_json()["suggestions"]
    assert any(s["rule_key"] == "insufficient_data" for s in sugg_early)

    # Add 2 more photo entries with higher enquiries
    for label, start, end, reach, enq in [
        ("Week 2 Photo", "2026-11-08", "2026-11-14", 400, 8),
        ("Week 3 Photo", "2026-11-15", "2026-11-21", 450, 10),
    ]:
        client.post(
            "/api/v1/analytics/metrics",
            headers={"X-CSRF-Token": csrf},
            json={
                "label": label,
                "period_start": start,
                "period_end": end,
                "reach": reach,
                "clicks": 25,
                "enquiries": enq,
                "sales_count": 4,
                "revenue": 1600,
                "has_photo": True,
            },
        )

    overview = client.get("/api/v1/analytics/overview").get_json()
    assert overview["has_data"] is True
    assert overview["totals"]["enquiries"] == 20
    assert overview["data_quality_breakdown"]["entered"] == 3

    suggs = client.get("/api/v1/improvements").get_json()["suggestions"]
    photo_sugg = next(s for s in suggs if s["rule_key"] == "photo_enquiry_lift")
    assert photo_sugg["evidence"]["multiplier"] == 4.5

    done = client.patch(
        f"/api/v1/improvements/{photo_sugg['id']}",
        headers={"X-CSRF-Token": csrf},
        json={"status": "done"},
    )
    assert done.status_code == 200
    assert done.get_json()["suggestion"]["status"] == "done"

    # Campaign + PDF export
    camp = client.post(
        "/api/v1/campaigns",
        headers={"X-CSRF-Token": csrf},
        json={
            "title": "Weekend Reading Campaign",
            "goal": "Get more weekend visitors",
            "budget_inr": 500,
            "duration_weeks": 2,
            "slots": [{"week_number": 1, "day_label": "Week 1 · Sat", "task_title": "Post shelf photo"}],
        },
    )
    assert camp.status_code == 201
    camp_id = camp.get_json()["campaign"]["id"]
    pdf_resp = client.get(f"/api/v1/campaigns/{camp_id}/export-pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.data.startswith(b"%PDF")

    # Account data export
    export_resp = client.get("/api/v1/account/export?format=json")
    assert export_resp.status_code == 200
    assert export_resp.get_json()["business"]["name"] == "Flow Books"
