import PageMeta from "../components/PageMeta";
import { SUPPORT_EMAIL } from "../lib/contact";

export default function RefundPage() {
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 w-full">
      <PageMeta
        title="Refund Policy — Bio-Sync Academy"
        description="Bio-Sync Academy refund policy — learn about our satisfaction guarantee and how to request a refund."
        path="/refund"
      />
      <h1 className="text-3xl font-bold text-white mb-2">Refund Policy</h1>
      <p className="text-[#8A9BB0] text-sm mb-10">Last updated: October 5, 2026</p>

      {[
        {
          title: "Our Commitment",
          body: `We want you to be satisfied with Bio-Sync Academy. If something isn't working for you, contact us first and we will do our best to make it right.`,
        },
        {
          title: "1. First-Time Subscriptions and Credit Packs",
          body: `You may request a full refund within 14 days of your first subscription payment, or within 14 days of a credit pack purchase, if you have used less than 10% of the credits granted by that payment.`,
        },
        {
          title: "2. Renewals",
          body: `Subscriptions renew automatically each month. You may request a refund of a renewal charge within 48 hours of the charge if you have not used any credits granted by that renewal. You can cancel at any time to prevent future charges. Cancellation takes effect at the end of your current billing period, and you keep access until then.`,
        },
        {
          title: "3. Credits",
          body: `Credits you have already used are not refundable. When we issue a refund, we remove the unused credits granted by that payment from your account. Refunding a subscription payment also cancels that subscription.`,
        },
        {
          title: "4. How to Request a Refund",
          body: `Email ${SUPPORT_EMAIL} from your account email with the reason for your request. We review requests within 2 business days. Approved refunds are returned to your original payment method and typically appear within 5-10 business days, depending on your bank.`,
        },
        {
          title: "5. Exceptions",
          body: `Refunds may be declined for accounts terminated for violating our Terms of Service, and for purchases made with promotional or discounted pricing, except where the law requires otherwise. Nothing in this policy limits any refund rights you have under applicable law.`,
        },
      ].map(section => (
        <div key={section.title} className="mb-8">
          <h2 className="text-lg font-semibold text-white mb-3">{section.title}</h2>
          <p className="text-[#8A9BB0] leading-relaxed">{section.body}</p>
        </div>
      ))}
    </div>
  );
}
