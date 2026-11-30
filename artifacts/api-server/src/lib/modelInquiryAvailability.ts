/** Explicit development opt-in only. Production must not depend on inquiry tables. */
export function areModelInquiriesEnabled(): boolean {
  return process.env.NODE_ENV === "development"
    && process.env.FEATURE_MODEL_INQUIRIES === "true";
}
