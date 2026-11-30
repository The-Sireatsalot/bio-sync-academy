declare module "*.mjs" {
  export const ACK: string;
  export function assertProductionAcknowledgement(value?: string): void;
  export function validateProductionUrl(raw: string): URL;
  export function assertSafeFixtureEnvironment(
    env?: NodeJS.ProcessEnv,
  ): void;
  export function createBillingFixtureServer(): unknown;
}