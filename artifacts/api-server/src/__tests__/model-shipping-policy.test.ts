import { describe, expect, it } from "vitest";
import { getModelShippingReview } from "../lib/modelShippingPolicy";

const destination = {
  shippingAddressLine1: "1 Test St", shippingAddressCity: "Hereford",
  shippingAddressCountry: "US", shippingAddressState: "AZ", shippingAddressPostalCode: "85615",
};

describe("Models shipping eligibility", () => {
  it.each("AL AZ AR CA CO CT DE FL GA ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "))(
    "supports %s", state => {
      expect(getModelShippingReview({ ...destination, shippingAddressState: state }).shippingReviewRequired).toBe(false);
    },
  );
  it.each(["District of Columbia", " washington, dc ", "dc", " Arizona "])("normalizes supported names: %s", state => {
    expect(getModelShippingReview({ ...destination, shippingAddressState: state }).shippingReviewRequired).toBe(false);
  });
  it.each(["AK", "Alaska", "HI", "Hawaii", "PR", "GU", "VI", "AS", "MP", "UM", "FM", "MH", "PW", "AA", "AE", "AP", "", "unknown"])(
    "requires review for %s", state => {
      expect(getModelShippingReview({ ...destination, shippingAddressState: state }).shippingReviewRequired).toBe(true);
    },
  );
  it.each(["APO", "fpo", "DPO"])("detects military address tokens even with an allowed state (%s)", city => {
    expect(getModelShippingReview({ ...destination, shippingAddressCity: city }).shippingReviewRequired).toBe(true);
    expect(getModelShippingReview({ ...destination, shippingAddressLine2: `${city} BOX 42` }).shippingReviewRequired).toBe(true);
  });
  it.each(["09012", "34001", "96201", "00901", "00801", "96799", "96910", "99501", "96801"])(
    "flags out-of-area postal codes even with an allowed state (%s)", postal => {
      expect(getModelShippingReview({ ...destination, shippingAddressPostalCode: postal }).shippingReviewRequired).toBe(true);
    },
  );
  it("flags absent/incomplete addresses and non-US countries without mutating input", () => {
    expect(getModelShippingReview({}).shippingReviewRequired).toBe(true);
    expect(getModelShippingReview({ ...destination, shippingAddressLine1: "" }).shippingReviewRequired).toBe(true);
    expect(getModelShippingReview({ ...destination, shippingAddressCountry: "CA" }).shippingReviewRequired).toBe(true);
    expect(getModelShippingReview(destination).shippingReviewRequired).toBe(false);
    expect(destination.shippingAddressState).toBe("AZ");
  });
});
