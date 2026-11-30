import { getUncachableStripeClient } from "./stripeClient";

const PLANS = [
  {
    name: "Pro",
    description: "Perfect for dedicated nursing students. 20 MAIA chats/day, 5 study pathways/month, 20 document slots.",
    price: 2999,
    metadata: { tier: "pro", maiaPerDay: "20", pathwaysPerMonth: "5", docSlots: "20" },
  },
  {
    name: "Pro Plus",
    description: "For serious exam preppers. 50 MAIA chats/day, 20 study pathways/month, 100 document slots.",
    price: 5999,
    metadata: { tier: "pro-plus", maiaPerDay: "50", pathwaysPerMonth: "20", docSlots: "100" },
  },
  {
    name: "Max",
    description: "Unlimited power for nursing educators and high achievers. 150 MAIA chats/day, 50 pathways/month, unlimited docs.",
    price: 7999,
    metadata: { tier: "max", maiaPerDay: "150", pathwaysPerMonth: "50", docSlots: "unlimited" },
  },
];

// Semester prices (~20% off the 5-month equivalent)
// CRITICAL: interval_count: 5 means ONE charge per billing cycle (every 5 months).
// Combined with cancel_at set to the academic term end date (≤5 months away),
// this guarantees exactly ONE charge per semester purchase — the subscription
// is cancelled at term end before the second billing cycle ever fires.
// DO NOT change to interval: "month" without interval_count — that would
// bill monthly at the semester amount and massively overcharge customers.
const SEMESTER_PLANS = [
  {
    name: "Pro",
    semesterName: "Pro Semester",
    description: "Pro semester plan — full access for one academic term (~5 months). ~20% off vs monthly.",
    price: 11999, // $119.99 vs $149.95 (5 × $29.99)
    metadata: { tier: "pro", interval: "semester", maiaPerDay: "20", pathwaysPerMonth: "5", docSlots: "20" },
  },
  {
    name: "Pro Plus",
    semesterName: "Pro Plus Semester",
    description: "Pro Plus semester plan — full access for one academic term (~5 months). ~20% off vs monthly.",
    price: 23999, // $239.99 vs $299.95 (5 × $59.99)
    metadata: { tier: "pro-plus", interval: "semester", maiaPerDay: "50", pathwaysPerMonth: "20", docSlots: "100" },
  },
  {
    name: "Max",
    semesterName: "Max Semester",
    description: "Max semester plan — full access for one academic term (~5 months). ~20% off vs monthly.",
    price: 31999, // $319.99 vs $399.95 (5 × $79.99)
    metadata: { tier: "max", interval: "semester", maiaPerDay: "150", pathwaysPerMonth: "50", docSlots: "unlimited" },
  },
];

async function seedProducts() {
  const stripe = await getUncachableStripeClient();

  console.log("=== Seeding monthly plans ===");
  for (const plan of PLANS) {
    const existing = await stripe.products.search({
      query: `name:'${plan.name}' AND active:'true'`,
    });

    if (existing.data.length > 0) {
      console.log(`${plan.name} already exists (${existing.data[0].id}) — skipping`);
      continue;
    }

    const product = await stripe.products.create({
      name: plan.name,
      description: plan.description,
      metadata: plan.metadata,
    });

    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: plan.price,
      currency: "usd",
      recurring: { interval: "month" },
    });

    console.log(`Created ${plan.name}: product=${product.id} price=${price.id} ($${plan.price / 100}/mo)`);
  }

  console.log("\n=== Seeding semester plans ===");
  for (const plan of SEMESTER_PLANS) {
    const existing = await stripe.products.search({
      query: `name:'${plan.semesterName}' AND active:'true'`,
    });

    if (existing.data.length > 0) {
      const existingProduct = existing.data[0];
      const prices = await stripe.prices.list({ product: existingProduct.id, active: true });
      const existingPrice = prices.data[0];
      console.log(`${plan.semesterName} already exists — product=${existingProduct.id} price=${existingPrice?.id ?? "none"}`);
      if (existingPrice) {
        const envKey = `STRIPE_PRICE_${plan.name.replace(" ", "_").toUpperCase()}_SEMESTER`;
        console.log(`  ${envKey}=${existingPrice.id}`);
      }
      continue;
    }

    const product = await stripe.products.create({
      name: plan.semesterName,
      description: plan.description,
      metadata: plan.metadata,
    });

    // interval_count: 5 = one charge per 5-month billing cycle.
    // cancel_at (set via webhook after checkout) ensures the subscription
    // is cancelled at term end before the second 5-month cycle fires.
    // Customers are charged exactly once per semester purchase.
    const price = await stripe.prices.create({
      product: product.id,
      unit_amount: plan.price,
      currency: "usd",
      recurring: { interval: "month", interval_count: 5 },
    });

    const envKey = `STRIPE_PRICE_${plan.name.replace(" ", "_").toUpperCase()}_SEMESTER`;
    console.log(`Created ${plan.semesterName}: product=${product.id} price=${price.id} ($${plan.price / 100}/semester)`);
    console.log(`  ${envKey}=${price.id}`);
  }

  console.log("\nDone.");
  console.log("Copy the STRIPE_PRICE_*_SEMESTER lines above into your environment variables.");
  console.log("Webhooks will sync products to the database automatically.");
}

seedProducts().catch((err) => {
  console.error(err);
  process.exit(1);
});
