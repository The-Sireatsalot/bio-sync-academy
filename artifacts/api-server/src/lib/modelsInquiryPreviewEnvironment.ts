export const MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES = new Set([
  "DATABASE_URL",
  "SESSION_SECRET",
  "CLERK_PUBLISHABLE_KEY",
  "CLERK_SECRET_KEY",
  "NODE_ENV",
  "PORT",
  "PATH",
  "HOME",
]);

/** Reject credentials outside the approved scope, including connector identity. */
export function prepareModelsInquiryPreviewEnvironment(env: NodeJS.ProcessEnv): void {
  if (env.NODE_ENV !== "development") {
    throw new Error("The Models inquiry preview can run only in development.");
  }
  if (Object.keys(env).some((name) => /^STRIPE_/i.test(name))) {
    throw new Error("The Models inquiry preview must be launched without Stripe environment variables.");
  }

  // The Node launcher adds these shell bookkeeping variables even after env -i.
  // Remove them; do not expand the permitted environment.
  delete env.PWD;
  delete env.SHLVL;

  if (Object.keys(env).some((name) => !MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES.has(name))) {
    throw new Error("The Models inquiry preview received an environment variable outside its allowlist.");
  }
}
