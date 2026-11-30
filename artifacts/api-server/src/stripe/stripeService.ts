import type Stripe from "stripe";
import { storage } from "./storage";
import { getUncachableStripeClient } from "./stripeClient";

export class StripeService {
  async createCustomer(email: string, userId: string) {
    const stripe = await getUncachableStripeClient();
    return stripe.customers.create({ email, metadata: { userId } });
  }

  async createCheckoutSession(
    customerId: string,
    priceId: string,
    successUrl: string,
    cancelUrl: string,
    options?: {
      mode?: "subscription" | "payment";
      metadata?: Record<string, string>;
    }
  ) {
    const stripe = await getUncachableStripeClient();
    const mode = options?.mode ?? "subscription";

    const params: Stripe.Checkout.SessionCreateParams = {
      customer: customerId,
      payment_method_types: ["card"],
      line_items: [{ price: priceId, quantity: 1 }],
      mode,
      success_url: successUrl,
      cancel_url: cancelUrl,
    };

    if (options?.metadata) {
      params.metadata = options.metadata;
    }

    return stripe.checkout.sessions.create(params);
  }

  async createCustomerPortalSession(customerId: string, returnUrl: string) {
    const stripe = await getUncachableStripeClient();
    return stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
  }

  async getOrCreateCustomer(userId: string, email: string) {
    let user = await storage.getUser(userId);
    if (!user) {
      user = await storage.upsertUser(userId, email);
    }

    if (user.stripeCustomerId) return user.stripeCustomerId;

    const customer = await this.createCustomer(email, userId);
    await storage.updateUserStripeInfo(userId, { stripeCustomerId: customer.id });
    return customer.id;
  }
}

export const stripeService = new StripeService();
