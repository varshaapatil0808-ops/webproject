from tests.conftest import register_and_setup


def test_profit_guard_blocks_loss_making_discount(client):
    csrf, _ = register_and_setup(client, "profit@example.com", "Profit Bakery")
    p = client.post(
        "/api/v1/products",
        headers={"X-CSRF-Token": csrf},
        json={"name": "Cake Slice", "price": 100, "cost": 70, "description": "Slice"},
    ).get_json()["product"]

    # 40% off 100 = 60, minus 70 cost = -10 loss -> blocked unless explicitly confirmed
    preview = client.post(
        "/api/v1/offers/preview-margin",
        headers={"X-CSRF-Token": csrf},
        json={"product_id": p["id"], "discount_type": "percent", "discount_value": 40},
    ).get_json()
    assert preview["is_loss_making"] is True
    assert preview["estimated_profit_per_item"] == -10.0

    blocked = client.post(
        "/api/v1/offers",
        headers={"X-CSRF-Token": csrf},
        json={
            "product_id": p["id"],
            "title": "40% off Cake",
            "discount_type": "percent",
            "discount_value": 40,
        },
    )
    assert blocked.status_code == 422
    assert blocked.get_json()["profit_guard"]["is_loss_making"] is True

    # Safe 10% off 100 = 90, minus 70 cost = +20 profit -> allowed
    allowed = client.post(
        "/api/v1/offers",
        headers={"X-CSRF-Token": csrf},
        json={
            "product_id": p["id"],
            "title": "10% off Cake",
            "discount_type": "percent",
            "discount_value": 10,
        },
    )
    assert allowed.status_code == 201
    assert allowed.get_json()["offer"]["estimated_profit_per_item"] == 20.0
    assert allowed.get_json()["offer"]["is_loss_making"] is False
