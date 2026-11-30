import PageMeta from "../components/PageMeta";
import { SignUp } from "@clerk/react";

const basePath = import.meta.env.BASE_URL.replace(/\/$/, "");

function getReferralUnsafeMetadata(): Record<string, string> {
  try {
    const code = localStorage.getItem("referral_code");
    const expiry = localStorage.getItem("referral_code_expiry");
    if (code && expiry && Date.now() < parseInt(expiry, 10)) {
      return { referralCode: code };
    }
  } catch {
    // localStorage unavailable
  }
  return {};
}

export default function SignUpPage() {
  const unsafeMetadata = getReferralUnsafeMetadata();

  return (
    <div className="min-h-screen bg-[#070B14] flex flex-col items-center justify-center px-4 py-12">
      <PageMeta
        title="Create Account — Bio-Sync Academy"
        description="Create your free Bio-Sync Academy account and start your NCLEX prep journey."
        path="/sign-up"
        noIndex={true}
      />
      <SignUp
        routing="path"
        path={`${basePath}/sign-up`}
        signInUrl={`${basePath}/sign-in`}
        fallbackRedirectUrl={`${basePath}/`}
        unsafeMetadata={unsafeMetadata}
      />
    </div>
  );
}
