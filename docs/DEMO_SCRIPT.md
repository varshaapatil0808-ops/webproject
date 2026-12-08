# Demo Walkthrough Script (5 Minutes)

1. Open `http://localhost:8080`.
2. **Option A (Instant Sample Data Tour):** Click **Explore Sample Data Shop** to view `Chai & Crumb Café (Sample data)`. Every sample item is clearly badged `Sample data`.
3. **Option B (New Owner Flow):**
   - Click **Start 5-minute setup** -> Register a new email -> click **Verify email now** (or inspect Mailpit at `http://localhost:8025`).
   - Complete **Five-Minute Shop Setup** and watch the live profile preview update.
   - Go to **Products** and add a product with Selling Price `₹100` and Cost `₹70`.
   - Go to **Content Studio**, draft a caption, edit a line, and click **Approve** (note it starts as `Draft — needs review`).
   - Go to **Campaigns**, click **Suggest weekly campaign**, save it, and click **Export PDF**.
   - Go to **Customers**, check the `"Not enough data yet"` threshold guard before 6 customers, then add or import 6+ customers to see `"Weekend regulars"` and `"Haven't visited in 60 days"`.
   - Go to **Offer Lab**, test a `40%` discount to trigger the **Profit Guard** loss alert, then save a safe `10%` offer.
   - Go to **Analytics**, log 3+ weekly results (`has_photo=true` vs `false`), then open **Improvements** to inspect `"Why this suggestion?"` and mark it done.
4. Open **Account** to export JSON/CSV or delete the test account cleanly.
