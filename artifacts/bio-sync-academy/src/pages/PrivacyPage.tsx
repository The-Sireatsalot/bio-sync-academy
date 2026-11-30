import PageMeta from "../components/PageMeta";
import { SUPPORT_EMAIL } from "../lib/contact";
import { areModelInquiriesEnabled } from "../lib/modelShop";

export default function PrivacyPage() {
  const inquiriesEnabled = areModelInquiriesEnabled();
  const sections = [
    {
      id: "information-we-collect",
      title: "1. Information We Collect",
      paragraphs: [
        "Account information: your name, email address, profile image, and an account ID, provided through our sign-in provider (such as Google sign-in).",
        "Study activity: practice and quiz results, pathway progress, medication-math answers, review items, saved library items, flashcards, and study streaks. Some study progress and preferences are stored in your browser.",
        "MAIA conversations: the messages you send to MAIA and MAIA's replies are saved to your account so you can return to them. You can delete individual conversations in the app.",
        "Uploaded files: files you upload, text we extract from them, and study material generated from them, such as pathways and practice questions. You can delete your files in the app.",
        "Community and shared content: threads and comments you post, shown with your display name, and pathways you choose to publish or share. Content you publish may be visible to other people.",
        "Affiliate and referral information: if you apply to our Affiliate Program, the information in your application. When someone visits through a referral link, we record the referral code, IP address, and browser information to credit referrals.",
        "Billing information: payments are processed by Stripe. We store your Stripe customer and subscription identifiers and invoice records, and we do not store your full card number or security code.",
        "Usage and technical information: records of AI feature use and credits consumed, request logs (such as time, page or API path, and status), IP address, and browser and device information.",
        "Request form: the topic you request and, if you choose, your email and whether you are an instructor, collected through Google Forms.",
        ...(inquiriesEnabled ? [
          "Models inquiry forms: If you submit a school quote request or request a different model, we collect the information you provide, such as your name, organization, role, email, optional phone number, requested model or anatomy, quantity, needed-by date, purchase-order or invoice needs, tax-exempt status, teaching use, and notes. We use this information only to respond to and manage your inquiry. Do not include personal or health information about students or patients.",
        ] : [
          "Models quote requests: The quote-by-email link opens your email app. No Models quote form data is collected on this site. If you send an email, we use the information you provide to respond to and manage your request.",
        ]),
      ],
    },
    {
      id: "how-we-use-your-information",
      title: "2. How We Use Your Information",
      paragraphs: [
        "To provide, secure, and improve the platform; personalize your study experience; process payments and credits; operate the Affiliate Program; prevent fraud, abuse, and misuse of usage limits; respond to support requests; and analyze usage trends to improve content. Account and receipt emails are sent by our providers, such as Clerk and Stripe.",
      ],
    },
    {
      id: "ai-features-and-your-content",
      title: "3. AI Features and Your Content",
      paragraphs: [
        "To produce MAIA responses, generate study materials, and read text from images and scanned documents, we send your inputs, including your messages, relevant portions of your uploaded study material, and uploaded images or scanned pages, to third-party AI providers that process them on our behalf. These include OpenAI, accessed through our platform provider Replit, and Recraft for illustrations. These providers have their own privacy practices and retention terms. Do not enter patient-identifying information or other protected health information. AI output can be inaccurate; see our Terms of Service.",
      ],
    },
    {
      id: "who-we-share-information-with",
      title: "4. Who We Share Information With",
      paragraphs: [
        `We do not sell your personal information. We share information with service providers that process it on our behalf to run the platform: Clerk (sign-in and account identity), Google (if you sign in with Google, for analytics and fonts, and as the provider of Google Forms for the request information described above), ${inquiriesEnabled ? "Gmail (for owner notifications about Models inquiries), " : ""}Stripe (payments), Replit (hosting, database, file storage, and AI access), OpenAI and Recraft (AI processing described above), and Cloudflare (security and performance). Our team members with administrative access can view account and usage information as needed to operate and support the platform. We may disclose information if required by law or to protect the rights, safety, and security of our users and the platform.`,
      ],
    },
    {
      id: "cookies-analytics-and-browser-storage",
      title: "5. Cookies, Analytics, and Browser Storage",
      paragraphs: [
        "We use essential cookies to keep you signed in and remember interface preferences; our session cookie lasts up to seven days. We use your browser's local storage for study progress, filters, referral attribution, and preferences. We use Google Analytics to understand how the site is used, which may set cookies and collect information such as pages visited, device and browser details, and approximate location, and we load fonts from Google Fonts. You can block or delete cookies in your browser settings, and Google provides tools to opt out of Google Analytics. Blocking essential cookies may prevent sign-in from working.",
      ],
    },
    {
      id: "retention-and-deletion",
      title: "6. Retention and Deletion",
      paragraphs: [
        "We keep your information while your account is active and as needed to provide the service. You can delete individual MAIA conversations and uploaded files in the app. To delete your account and associated data, contact us; we handle account deletion requests manually, and we will remove your information from our systems and request deletion from our providers where applicable. We may keep certain records, such as billing and invoice records, for legal, tax, fraud-prevention, and dispute purposes. Deleted information may remain in provider backups for a limited time, and content you have published or shared may remain visible until removed.",
      ],
    },
    {
      id: "security",
      title: "7. Security",
      paragraphs: [
        "We use measures such as encrypted connections (HTTPS), secure session management, and access controls. No method of transmission or storage is completely secure.",
      ],
    },
    {
      id: "your-choices-and-rights",
      title: "8. Your Choices and Rights",
      paragraphs: [
        "You can ask to access, correct, or delete your information, to receive a copy of it, or to opt out of non-essential communications. Depending on where you live, you may have additional rights. Contact us at the address below. We aim to respond within 45 days and may need to verify your identity.",
      ],
    },
    {
      id: "children",
      title: "9. Children",
      paragraphs: [
        "Bio-Sync Academy is for users 18 and older. We do not knowingly collect information from anyone under 18. If you believe a minor has given us information, contact us and we will delete it.",
      ],
    },
    {
      id: "where-data-is-processed",
      title: "10. Where Data Is Processed",
      paragraphs: [
        "Our providers may process data in the United States and other countries.",
      ],
    },
    {
      id: "changes-to-this-policy",
      title: "11. Changes to This Policy",
      paragraphs: [
        "We may update this policy from time to time. We will notify you of material changes by email or a prominent notice on the platform.",
      ],
    },
    {
      id: "contact",
      title: "12. Contact",
      paragraphs: [
        `For privacy questions or requests, contact us at ${SUPPORT_EMAIL}.`,
      ],
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 w-full">
      <PageMeta
        title="Privacy Policy — Bio-Sync Academy"
        description="Read the Bio-Sync Academy privacy policy to understand how we collect, use, and protect your personal information."
        path="/privacy"
      />
      <h1 className="text-3xl font-bold text-white mb-2">Privacy Policy</h1>
      <p className="text-[#8A9BB0] text-sm mb-10">Last updated: October 1, 2026</p>

      {sections.map(section => (
        <div key={section.title} className="mb-8">
          <h2 id={section.id} className="text-lg font-semibold text-white mb-3">{section.title}</h2>
          <div className="space-y-3">
            {section.paragraphs.map(paragraph => (
              <p key={paragraph} className="text-[#8A9BB0] leading-relaxed">{paragraph}</p>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
