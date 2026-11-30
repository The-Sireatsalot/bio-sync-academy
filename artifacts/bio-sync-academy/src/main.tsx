import { createRoot } from "react-dom/client";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HelmetProvider } from "react-helmet-async";
import { Toaster } from "sonner";
import { ClerkProvider } from "@clerk/react";
import { dark } from "@clerk/themes";
import App from "./App";
import "./index.css";
import { resolveClerkPublishableKey } from "./lib/clerkConfig";

const queryClient = new QueryClient();
const clerkPubKey = resolveClerkPublishableKey(
  window.location.hostname,
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY,
);
const clerkProxyUrl = import.meta.env.VITE_CLERK_PROXY_URL;
const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

if (!clerkPubKey) {
  throw new Error("Missing VITE_CLERK_PUBLISHABLE_KEY");
}

function stripBase(path: string): string {
  return basePath && path.startsWith(basePath)
    ? path.slice(basePath.length) || "/"
    : path;
}

const clerkAppearance = {
  baseTheme: dark,
  cssLayerName: "clerk",
  options: {
    logoPlacement: "inside" as const,
    logoLinkUrl: basePath || "/",
    logoImageUrl: `${window.location.origin}${basePath}/logo.svg`,
  },
  variables: {
    colorPrimary: "#D1A84B",
    colorForeground: "#FFFFFF",
    colorMutedForeground: "#8A9BB0",
    colorDanger: "#EF4444",
    colorBackground: "#0D1422",
    colorInput: "#1B2331",
    colorInputForeground: "#FFFFFF",
    colorNeutral: "#1B2331",
    fontFamily: "Inter, system-ui, sans-serif",
    borderRadius: "0.75rem",
  },
  elements: {
    rootBox: "w-full flex justify-center",
    cardBox: "bg-[#0D1422] border border-[#1B2331] rounded-2xl w-[440px] max-w-full overflow-hidden shadow-2xl",
    card: "!shadow-none !border-0 !bg-transparent !rounded-none",
    footer: "!shadow-none !border-0 !bg-transparent !rounded-none",
    headerTitle: "text-white",
    headerSubtitle: "text-[#8A9BB0]",
    socialButtonsBlockButtonText: "text-white",
    socialButtonsBlockButton: "bg-[#1B2331] border border-[#1B2331] hover:bg-[#243044] text-white",
    formFieldLabel: "text-[#8A9BB0]",
    formFieldInput: "bg-[#1B2331] border-[#1B2331] text-white placeholder:text-[#4A5568]",
    formButtonPrimary: "bg-[#D1A84B] hover:bg-[#B8912F] text-[#070B14] font-semibold",
    footerActionLink: "text-[#D1A84B] hover:text-[#B8912F]",
    footerActionText: "text-[#8A9BB0]",
    dividerText: "text-[#8A9BB0]",
    dividerLine: "bg-[#1B2331]",
    identityPreviewEditButton: "text-[#D1A84B]",
    formFieldSuccessText: "text-green-400",
    alertText: "text-white",
    alert: "bg-[#1B2331] border-[#1B2331]",
    otpCodeFieldInput: "bg-[#1B2331] border-[#1B2331] text-white",
    logoBox: "flex justify-center",
    logoImage: "w-10 h-10",
    footerAction: "bg-[#0D1422]",
    main: "gap-4",
    formFieldRow: "gap-2",
  },
};

function RootProviders() {
  const navigate = useNavigate();

  return (
    <ClerkProvider
      publishableKey={clerkPubKey}
      proxyUrl={clerkProxyUrl}
      appearance={clerkAppearance}
      signInUrl={`${basePath}/sign-in`}
      signUpUrl={`${basePath}/sign-up`}
      routerPush={(to) => navigate(stripBase(to))}
      routerReplace={(to) => navigate(stripBase(to), { replace: true })}
    >
      <QueryClientProvider client={queryClient}>
        <App />
        <Toaster theme="dark" position="bottom-right" />
      </QueryClientProvider>
    </ClerkProvider>
  );
}

createRoot(document.getElementById("root")!).render(
  <HelmetProvider>
    <BrowserRouter>
      <RootProviders />
    </BrowserRouter>
  </HelmetProvider>
);
