export function BusinessCasePage() {
  return (
    <div className="space-y-6">
      <div className="mm-card">
        <h1 className="text-2xl font-bold">MarketMate AI — Business Case</h1>
        <p className="mt-1 text-sm text-ink-muted dark:text-slate-300">
          Overview of target customers, revenue model, owner value, placeholder competitor positioning, and expansion roadmap.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <section className="mm-card space-y-2">
          <h2 className="text-lg font-bold">1. Target Customers</h2>
          <p className="text-sm text-ink-muted dark:text-slate-300">
            Independent neighbourhood businesses — cafés, bakeries, restaurants, salons, boutiques, coaching centres, and home-based food or craft sellers — run by an owner who handles marketing between customer visits on a phone.
          </p>
        </section>

        <section className="mm-card space-y-2">
          <h2 className="text-lg font-bold">2. Revenue Model (Placeholder Tiers)</h2>
          <p className="text-sm text-ink-muted dark:text-slate-300">
            Freemium SaaS stored as editable database plans: Free (₹0 placeholder), Starter (₹499/mo placeholder for solo shops), and Growth (₹1,499/mo placeholder for multi-outlet teams, CSV imports, and PDF exports). All pricing and quotas remain unverified placeholders until confirmed by the business owner.
          </p>
        </section>

        <section className="mm-card space-y-2">
          <h2 className="text-lg font-bold">3. Benefit to Small Businesses</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted dark:text-slate-300">
            <li>Replaces agency retainers and jargon-heavy dashboards with 5-minute setup and Plain-Words Mode.</li>
            <li>Keeps the owner in control: every draft requires human approval before sharing.</li>
            <li>Protects shop margins with Offer Lab Profit Guard before running discounts.</li>
            <li>Builds evidence habits by separating entered/measured data from estimates and sample data.</li>
          </ul>
        </section>

        <section className="mm-card space-y-2">
          <h2 className="text-lg font-bold">4. Expansion Plan</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-ink-muted dark:text-slate-300">
            <li>Phase 1: Single-owner local shops using browser PWA and manual/CSV analytics.</li>
            <li>Phase 2: Multi-staff access (data model already supports <code className="text-xs">business_members</code>) and multi-outlet support.</li>
            <li>Phase 3: Regional language templates and optional local business-association partnerships.</li>
          </ul>
        </section>
      </div>

      <section className="mm-card overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold">5. Competitor Comparison</h2>
          <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-semibold text-amber-900 dark:bg-amber-900/40 dark:text-amber-200">
            Placeholder — to be verified with market research
          </span>
        </div>
        <table className="mt-4 w-full text-left text-sm">
          <thead>
            <tr className="border-b border-warm-border text-xs uppercase text-ink-subtle dark:border-night-border">
              <th className="py-2 pr-4">Option</th>
              <th className="py-2 pr-4">Plain-Words &amp; Profit Guard</th>
              <th className="py-2 pr-4">Human-Approved Only</th>
              <th className="py-2">Verification Status</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-warm-border/60 dark:border-night-border/60">
              <td className="py-2.5 pr-4 font-semibold">MarketMate AI</td>
              <td className="py-2.5 pr-4">Built-in</td>
              <td className="py-2.5 pr-4">Yes</td>
              <td className="py-2.5">Implemented in prototype</td>
            </tr>
            <tr className="border-b border-warm-border/60 dark:border-night-border/60">
              <td className="py-2.5 pr-4">Generic social schedulers (Placeholder)</td>
              <td className="py-2.5 pr-4">Not typical (to verify)</td>
              <td className="py-2.5 pr-4">Auto-posting focus (to verify)</td>
              <td className="py-2.5">Placeholder — verify pricing &amp; features</td>
            </tr>
            <tr>
              <td className="py-2.5 pr-4">Local marketing agencies (Placeholder)</td>
              <td className="py-2.5 pr-4">Varies by agency</td>
              <td className="py-2.5 pr-4">Managed service</td>
              <td className="py-2.5">Placeholder — verify local quotes</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  );
}
