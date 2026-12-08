from dataclasses import dataclass

from app.models import CustomerSegment, Product
from app.security import scoped_query


@dataclass
class ProfitGuardResult:
    selling_price: float
    unit_cost: float | None
    effective_price: float
    discount_amount: float
    estimated_profit_per_item: float | None
    is_loss_making: bool
    warning: str


def evaluate_profit_guard(
    *,
    product: Product | None,
    discount_type: str,
    discount_value: float,
) -> ProfitGuardResult:
    if product is None:
        return ProfitGuardResult(
            selling_price=0.0,
            unit_cost=None,
            effective_price=0.0,
            discount_amount=0.0,
            estimated_profit_per_item=None,
            is_loss_making=False,
            warning="No specific product selected — enter a product with cost to check per-item profit.",
        )

    selling_price = float(product.price)
    unit_cost = float(product.cost) if product.cost is not None else None

    if discount_type == "percent":
        discount_amount = round(selling_price * (discount_value / 100.0), 2)
    elif discount_type == "flat":
        discount_amount = round(discount_value, 2)
    else:
        # Bundle: discount_value represents % off bundled unit
        discount_amount = round(selling_price * (discount_value / 100.0), 2)

    effective_price = round(max(0.0, selling_price - discount_amount), 2)

    if effective_price <= 0:
        return ProfitGuardResult(
            selling_price=selling_price,
            unit_cost=unit_cost,
            effective_price=effective_price,
            discount_amount=discount_amount,
            estimated_profit_per_item=(round(effective_price - unit_cost, 2) if unit_cost is not None else None),
            is_loss_making=True,
            warning="Loss alert: this discount reduces the selling price to ₹0 or below.",
        )

    if unit_cost is None:
        return ProfitGuardResult(
            selling_price=selling_price,
            unit_cost=None,
            effective_price=effective_price,
            discount_amount=discount_amount,
            estimated_profit_per_item=None,
            is_loss_making=False,
            warning="Cost not entered for this item — discount price shown, profit per item unverified.",
        )

    profit = round(effective_price - unit_cost, 2)
    if profit <= 0:
        return ProfitGuardResult(
            selling_price=selling_price,
            unit_cost=unit_cost,
            effective_price=effective_price,
            discount_amount=discount_amount,
            estimated_profit_per_item=profit,
            is_loss_making=True,
            warning=(
                f"Profit guard warning: after this discount (₹{effective_price:.2f}) minus your cost "
                f"(₹{unit_cost:.2f}), you lose/make ₹{profit:.2f} per item."
            ),
        )

    margin_pct = (profit / effective_price) * 100.0
    warning = ""
    if margin_pct < 15.0:
        warning = f"Thin margin notice: leaves ₹{profit:.2f} per item ({margin_pct:.1f}% margin)."

    return ProfitGuardResult(
        selling_price=selling_price,
        unit_cost=unit_cost,
        effective_price=effective_price,
        discount_amount=discount_amount,
        estimated_profit_per_item=profit,
        is_loss_making=False,
        warning=warning,
    )


def recommend_safe_offers(business_id: int) -> list[dict]:
    products = scoped_query(Product, business_id).order_by(Product.id.asc()).all()
    segments = (
        scoped_query(CustomerSegment, business_id)
        .filter(CustomerSegment.status == "computed")
        .all()
    )
    recommendations: list[dict] = []
    if not products:
        return recommendations

    target_seg = next((s for s in segments if s.member_count > 0), None)
    for product in products[:4]:
        # Pick highest safe percent discount (20%, 15%, 10%, 5%) that leaves positive profit
        chosen_pct = 10.0
        guard = evaluate_profit_guard(product=product, discount_type="percent", discount_value=chosen_pct)
        for pct in (15.0, 10.0, 5.0):
            candidate = evaluate_profit_guard(product=product, discount_type="percent", discount_value=pct)
            if not candidate.is_loss_making:
                chosen_pct = pct
                guard = candidate
                break

        if guard.is_loss_making:
            # Suggest bundle instead of loss-making discount
            recommendations.append(
                {
                    "product_id": product.id,
                    "product_name": product.name,
                    "segment_id": target_seg.id if target_seg else None,
                    "segment_name": target_seg.everyday_name if target_seg else "All walk-in customers",
                    "title": f"Combo add-on featuring {product.name}",
                    "discount_type": "bundle",
                    "discount_value": 5.0,
                    "estimated_profit_per_item": guard.estimated_profit_per_item,
                    "is_loss_making": False,
                    "reason": "Direct discounts cut below cost, so pairing as a combo protects margin.",
                }
            )
        else:
            recommendations.append(
                {
                    "product_id": product.id,
                    "product_name": product.name,
                    "segment_id": target_seg.id if target_seg else None,
                    "segment_name": target_seg.everyday_name if target_seg else "All walk-in customers",
                    "title": f"{int(chosen_pct)}% off {product.name}",
                    "discount_type": "percent",
                    "discount_value": chosen_pct,
                    "estimated_profit_per_item": guard.estimated_profit_per_item,
                    "is_loss_making": False,
                    "reason": (
                        f"Leaves ₹{guard.estimated_profit_per_item:.2f} profit per item."
                        if guard.estimated_profit_per_item is not None
                        else "Safe starter offer (enter unit cost to verify exact profit)."
                    ),
                }
            )
    return recommendations
