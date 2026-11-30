import PageMeta from "../components/PageMeta";
import { Link } from "react-router-dom";
import { SUPPORT_EMAIL } from "../lib/contact";

export default function TermsPage() {
  const sections = [
    {
      id: "acceptance-of-terms",
      title: "1. Acceptance of Terms",
      paragraphs: [
        `By accessing or using Bio-Sync Academy ("Bio-Sync Academy," "we," or "us"), you agree to be bound by these Terms of Service and our Privacy Policy. If you do not agree, do not use the platform. Additional terms may apply to certain features, such as the Marketplace and the Affiliate Program, and will be presented to you when they apply.`,
      ],
    },
    {
      id: "educational-purpose",
      title: "2. Educational Purpose",
      paragraphs: [
        `Bio-Sync Academy provides educational content and AI-powered study tools for nursing students and healthcare professionals. Content is for educational purposes only and does not constitute medical advice. The platform is not a medical device and must not be used for patient care. Always consult qualified healthcare professionals and your institution's current protocols for clinical decisions.`,
      ],
    },
    {
      id: "eligibility-and-accounts",
      title: "3. Eligibility and Accounts",
      paragraphs: [
        `You must be at least 18 years old to use Bio-Sync Academy. You are responsible for maintaining the confidentiality of your account credentials and for all activity under your account. You agree to notify us immediately of any unauthorized use.`,
      ],
    },
    {
      id: "ai-tools-and-exam-preparation",
      title: "4. AI Tools and Exam Preparation",
      paragraphs: [
        `4.1 MAIA and our other AI features can produce incorrect, incomplete, or outdated information. Verify what you learn with your instructors and current official references.`,
        `4.2 Do not enter patient-identifying information or other protected health information into the platform.`,
        `4.3 To provide AI features, we send your inputs, such as messages and uploaded files, to third-party service providers that process them on our behalf.`,
        `4.4 We do not guarantee any exam result, including passing the NCLEX. NCLEX is a registered trademark of the National Council of State Boards of Nursing (NCSBN). Bio-Sync Academy is not affiliated with or endorsed by NCSBN.`,
      ],
    },
    {
      id: "subscriptions-credits-billing",
      title: "5. Subscriptions, Credits, and Billing",
      paragraphs: [
        `5.1 Subscriptions. Paid subscriptions renew automatically each month at the then-current price until canceled. We will give notice of price changes before they take effect. You may cancel at any time from your account's billing page. Cancellation takes effect at the end of the current billing period, and you keep access until then. We do not prorate partial months.`,
        `5.2 Credits. Some features use credits. Each account receives 45 free credits per month, and unused free credits expire at the end of each month. Paid credits purchased through a subscription or a credit pack do not expire while your account remains in good standing, have no cash value, and cannot be transferred or redeemed for cash. Credit costs, features, and plan allotments may change, and current details are shown on the Pricing page.`,
        <>5.3 Refunds. Refunds are governed by our <Link to="/refund">Refund Policy</Link>, which is part of these terms. Nothing in these terms limits any refund rights you have under applicable law.</>,
        `5.4 Payment disputes. Please contact us before filing a chargeback with your bank. We may suspend an account while a disputed payment is being resolved.`,
        `5.5 Payment processing. Payments are processed by Stripe. We do not store your full card details.`,
      ],
    },
    {
      id: "acceptable-use",
      title: "6. Acceptable Use",
      paragraphs: [
        `You agree not to misuse the platform, including attempting to scrape content, circumvent usage limits or credit limits, share or resell your account, upload copyrighted material without authorization, post harmful or inappropriate community content, or interfere with platform operations.`,
      ],
    },
    {
      id: "content-and-copyright",
      title: "7. Content and Copyright",
      paragraphs: [
        `Platform content, including NCLEX-style questions, drug cards, procedures, and pathways, is owned by Bio-Sync Academy or its licensors. User-uploaded content remains your property; you grant us a license to use it to provide the service. You represent that you have the rights to any content you upload.`,
      ],
    },
    {
      id: "suspension-and-termination",
      title: "8. Suspension and Termination",
      paragraphs: [
        `We may suspend or terminate accounts that violate these terms, involve fraud or abuse, or have unresolved payment disputes. You may stop using the platform and close your account at any time.`,
      ],
    },
    {
      id: "disclaimers-and-limitation-of-liability",
      title: "9. Disclaimers and Limitation of Liability",
      paragraphs: [
        `Bio-Sync Academy is provided "as is" and "as available," without warranties of any kind. We are not liable for any indirect, incidental, or consequential damages arising from your use of the platform. Our total liability shall not exceed the amount paid by you in the preceding 12 months. Some jurisdictions do not allow certain limitations, in which case our liability is limited to the extent permitted by law.`,
      ],
    },
    {
      id: "changes-to-terms",
      title: "10. Changes to Terms",
      paragraphs: [
        `We may update these terms from time to time. We will notify you of material changes via email or a prominent notice on the platform. Continued use after changes constitutes acceptance.`,
      ],
    },
    {
      id: "contact",
      title: "11. Contact",
      paragraphs: [
        `For questions about these terms, or to request a refund, contact us at ${SUPPORT_EMAIL}.`,
      ],
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 w-full">
      <PageMeta
        title="Terms of Service — Bio-Sync Academy"
        description="Review the Bio-Sync Academy terms of service that govern your use of our nursing education platform."
        path="/terms"
      />
      <h1 className="text-3xl font-bold text-white mb-2">Terms of Service</h1>
      <p className="text-[#8A9BB0] text-sm mb-10">Last updated: October 1, 2026</p>

      {sections.map(section => (
        <div key={section.id} className="mb-8">
          <h2 id={section.id} className="text-lg font-semibold text-white mb-3">{section.title}</h2>
          <div className="space-y-3">
            {section.paragraphs.map((paragraph, index) => (
              <p key={typeof paragraph === "string" ? paragraph : `${section.id}-${index}`} className="text-[#8A9BB0] leading-relaxed">{paragraph}</p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
