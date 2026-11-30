import Stripe from "stripe";
import { pathToFileURL } from "node:url";
import { getModelTestStripeClient, ModelTestStripeConfigurationError } from "../stripe/modelTestStripeClient";
import { MODEL_SHOP_FAMILY, MODEL_VARIANTS } from "../stripe/modelShopConfig";

export async function seedTestProducts(): Promise<{ stripeMode: "test"; productIds: Record<string, string>; priceIds: Record<string, string> }> {
  if (process.env.NODE_ENV !== "development") {
    throw new Error("Refusing to create model products outside NODE_ENV=development.");
  }

  const stripe = getModelTestStripeClient();
  const products: Stripe.Product[] = [];
  for await (const product of stripe.products.list({ active: true, limit: 100 })) {
    products.push(product);
  }

  const priceIds: Record<string, string> = {};
  const productIds: Record<string, string> = {};
  for (const variant of Object.values(MODEL_VARIANTS)) {
    let product: Stripe.Product | undefined = products.find(candidate =>
      candidate.metadata.model_shop_family === MODEL_SHOP_FAMILY &&
      candidate.metadata.model_variant_id === variant.id,
    );
    if (!product) {
      product = await stripe.products.create({
        name: variant.stripeProductName,
        description: "Made-to-order, 3D-printed educational Turner syndrome heart model.",
        metadata: {
          model_shop_family: MODEL_SHOP_FAMILY,
          model_variant_id: variant.id,
        },
      }, { idempotencyKey: `model-shop-test-product-${variant.id}` });
      products.push(product);
    }
    if (product.livemode || product.name !== variant.stripeProductName) {
      throw new Error("Model sandbox product verification failed.");
    }

    const activePrices: Stripe.Price[] = [];
    for await (const price of stripe.prices.list({ product: product.id, active: true, limit: 100 })) {
      activePrices.push(price);
    }
    let price = activePrices.find(candidate =>
      candidate.currency === "usd" &&
      candidate.unit_amount === variant.unitAmount &&
      candidate.type === "one_time" &&
      candidate.metadata.model_variant_id === variant.id,
    );
    if (!price) {
      price = await stripe.prices.create({
        product: product.id,
        unit_amount: variant.unitAmount,
        currency: "usd",
        metadata: {
          model_shop_family: MODEL_SHOP_FAMILY,
          model_variant_id: variant.id,
        },
      }, { idempotencyKey: `model-shop-test-price-${variant.id}-${variant.unitAmount}-usd` });
    }
    if (price.livemode) throw new Error("Model sandbox price verification failed.");
    productIds[variant.id] = product.id;
    priceIds[variant.id] = price.id;
  }

  // Price IDs are public identifiers, not credentials; only the test-mode IDs
  // are printed so they can be wired into the development-only server config.
  return { stripeMode: "test", productIds, priceIds };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  seedTestProducts().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
    // Only fixed configuration errors are safe to print; never dump SDK errors.
    console.error(error instanceof ModelTestStripeConfigurationError
      ? error.message
      : "Model sandbox product seeding failed. No live-key fallback was used.");
    process.exitCode = 1;
  });
}
