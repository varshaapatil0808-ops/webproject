from tests.conftest import register_and_setup


def test_cross_tenant_isolation(app, client):
    # Create Owner A and Business A data
    csrf_a, _ = register_and_setup(client, "owner_a@example.com", "Shop Alpha")
    prod_res = client.post(
        "/api/v1/products",
        headers={"X-CSRF-Token": csrf_a},
        json={"name": "Alpha Brownie", "price": 100, "cost": 40, "description": "Fudge brownie"},
    )
    assert prod_res.status_code == 201
    prod_id = prod_res.get_json()["product"]["id"]

    content_res = client.post(
        "/api/v1/content/generate",
        headers={"X-CSRF-Token": csrf_a},
        json={"product_id": prod_id, "content_type": "caption"},
    )
    assert content_res.status_code == 201
    content_id = content_res.get_json()["item"]["id"]

    cust_res = client.post(
        "/api/v1/customers",
        headers={"X-CSRF-Token": csrf_a},
        json={"display_name": "Secret Customer A", "marketing_consent": True},
    )
    assert cust_res.status_code == 201
    cust_id = cust_res.get_json()["customer"]["id"]

    # Create Owner B in a fresh client session
    client_b = app.test_client()
    csrf_b, _ = register_and_setup(client_b, "owner_b@example.com", "Shop Beta")

    # Owner B lists must NEVER contain Alpha items
    assert client_b.get("/api/v1/products").get_json()["products"] == []
    assert client_b.get("/api/v1/content").get_json()["items"] == []
    assert client_b.get("/api/v1/customers").get_json()["customers"] == []

    # Direct ID access across tenants must fail with 404
    assert (
        client_b.patch(
            f"/api/v1/products/{prod_id}",
            headers={"X-CSRF-Token": csrf_b},
            json={"name": "Hacked", "price": 10},
        ).status_code
        == 404
    )
    assert (
        client_b.delete(
            f"/api/v1/products/{prod_id}",
            headers={"X-CSRF-Token": csrf_b},
        ).status_code
        == 404
    )
    assert (
        client_b.post(
            f"/api/v1/content/{content_id}/approve",
            headers={"X-CSRF-Token": csrf_b},
        ).status_code
        == 404
    )
    assert (
        client_b.delete(
            f"/api/v1/customers/{cust_id}",
            headers={"X-CSRF-Token": csrf_b},
        ).status_code
        == 404
    )
