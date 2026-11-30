import Stripe from "stripe";

export class ModelTestStripeConfigurationError extends Error {
  constructor() {
    super("Models checkout disabled: STRIPE_TEST_SECRET_KEY is missing or must start with sk_test_. No live-key fallback is allowed.");
    this.name = "ModelTestStripeConfigurationError";
  }
}

/** Models must never use the site's existing billing credentials or connector. */
export function getModelTestStripeClient(): Stripe {
  const key = process.env.STRIPE_TEST_SECRET_KEY;
  if (!key?.startsWith("sk_test_")) {
    throw new ModelTestStripeConfigurationError();
  }
  return new Stripe(key);
}
