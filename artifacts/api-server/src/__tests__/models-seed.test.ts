import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const mocks = vi.hoisted(() => ({ getClient: vi.fn() }));
vi.mock("../stripe/modelTestStripeClient", async importOriginal => {
  const original = await importOriginal<typeof import("../stripe/modelTestStripeClient")>();
  return { ...original, getModelTestStripeClient: mocks.getClient };
});

import { seedTestProducts } from "../scripts/seed-model-test-products";
import { MODEL_VARIANTS } from "../stripe/modelShopConfig";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("NODE_ENV", "development");
});
afterEach(() => vi.unstubAllEnvs());

describe("Models sandbox seed", () => {
  it("reuses all three products and prices when run twice", async () => {
    const products: Stripe.Product[] = [];
    const prices: Stripe.Price[] = [];
    const createProduct = vi.fn(async (params: Stripe.ProductCreateParams) => {
      const product = { ...params, id: `prod_fixture_${products.length}`, livemode: false } as Stripe.Product;
      products.push(product);
      return product;
    });
    const createPrice = vi.fn(async (params: Stripe.PriceCreateParams) => {
      const price = { ...params, id: `price_fixture_${prices.length}`, livemode: false, type: "one_time" } as unknown as Stripe.Price;
      prices.push(price);
      return price;
    });
    mocks.getClient.mockReturnValue({
      products: {
        list: async function* () { yield* products; },
        create: createProduct,
      },
      prices: {
        list: async function* ({ product }: { product: string }) {
          yield* prices.filter(price => price.product === product);
        },
        create: createPrice,
      },
    });

    const first = await seedTestProducts();
    const second = await seedTestProducts();
    expect(second).toEqual(first);
    expect(createProduct).toHaveBeenCalledTimes(3);
    expect(createPrice).toHaveBeenCalledTimes(3);
    expect(Object.keys(first.priceIds)).toEqual(Object.keys(MODEL_VARIANTS));
    for (const variant of Object.values(MODEL_VARIANTS)) {
      expect(createProduct).toHaveBeenCalledWith(
        expect.objectContaining({ name: variant.stripeProductName }),
        { idempotencyKey: `model-shop-test-product-${variant.id}` },
      );
      expect(createPrice).toHaveBeenCalledWith(
        expect.objectContaining({ unit_amount: variant.unitAmount, currency: "usd" }),
        { idempotencyKey: `model-shop-test-price-${variant.id}-${variant.unitAmount}-usd` },
      );
    }
  });
});
