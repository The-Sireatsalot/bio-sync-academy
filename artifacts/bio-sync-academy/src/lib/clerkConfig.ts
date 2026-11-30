import { publishableKeyFromHost } from "@clerk/react/internal";

export function resolveClerkPublishableKey(hostname: string, fallbackKey: string | undefined) {
  return publishableKeyFromHost(hostname, fallbackKey);
}