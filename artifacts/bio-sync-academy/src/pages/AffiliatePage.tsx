import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { Link2, DollarSign, Users, TrendingUp, ChevronRight, CheckCircle2, Loader2 } from "lucide-react";

const PLATFORMS = ["Instagram", "TikTok", "YouTube", "Twitter/X", "Facebook", "LinkedIn", "Pinterest", "Other"];
const NICHES = [
  "NCLEX Prep", "Nursing School Tips", "Pharmacology", "Med-Surg", "Pediatrics",
  "OB/Maternal", "Mental Health Nursing", "Critical Care", "General Nursing", "Other"
];

export default function AffiliatePage() {
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "", email: "", socialHandle: "", platform: "", audienceSize: "", niche: ""
  });

  const update = (field: string, value: string) => setForm(prev => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!form.name || !form.email || !form.socialHandle || !form.platform || !form.audienceSize || !form.niche) {
      setError("Please fill in all fields.");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/affiliates/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...form, audienceSize: parseInt(form.audienceSize, 10) }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Application failed");
      }
      setSubmitted(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <div className="max-w-lg mx-auto px-4 py-24 text-center w-full">
        <div className="w-16 h-16 rounded-full bg-green-500/10 border border-green-500/20 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-8 h-8 text-green-400" />
        </div>
        <h2 className="text-2xl font-bold text-white mb-3">Application Received</h2>
        <p className="text-[#8A9BB0] mb-6">
          Thank you for applying to the Bio-Sync Academy Affiliate Program. We review applications
          within 2–3 business days and will reach out via email once a decision is made.
        </p>
        <Link2 className="w-4 h-4 inline mr-2 text-[#D1A84B]" />
        <a href="/" className="text-[#D1A84B] hover:underline text-sm">Return to home</a>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 w-full">
      <PageMeta
        title="Affiliate Program — Bio-Sync Academy"
        description="Earn commissions by referring nursing students to Bio-Sync Academy. Join our affiliate program and help more students pass the NCLEX."
        path="/affiliate"
      />

      {/* Hero */}
      <div className="text-center max-w-2xl mx-auto mb-16">
        <div className="inline-flex items-center gap-2 bg-[#D1A84B]/10 border border-[#D1A84B]/20 rounded-full px-4 py-1.5 mb-6">
          <TrendingUp className="w-4 h-4 text-[#D1A84B]" />
          <span className="text-[#D1A84B] text-sm font-medium">Affiliate Program</span>
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-white mb-4">
          Earn 20% recurring commission
        </h1>
        <p className="text-xl text-[#8A9BB0]">
          Partner with Bio-Sync Academy and earn every month your referred subscribers stay subscribed.
          No cap. No expiry. Just passive income tied to student success.
        </p>
      </div>

      {/* How it works */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-16">
        {[
          {
            icon: Link2,
            title: "Get your unique link",
            desc: "Once approved, you receive a personalized referral link to share on your platforms.",
          },
          {
            icon: Users,
            title: "Students sign up",
            desc: "Your referral cookie lasts 30 days — anyone who signs up within that window is attributed to you.",
          },
          {
            icon: DollarSign,
            title: "Earn 20% every month",
            desc: "You earn 20% of every monthly payment from your referred subscribers, for as long as they stay subscribed.",
          },
        ].map(({ icon: Icon, title, desc }) => (
          <div key={title} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
            <div className="w-10 h-10 rounded-xl bg-[#D1A84B]/10 border border-[#D1A84B]/20 flex items-center justify-center mb-4">
              <Icon className="w-5 h-5 text-[#D1A84B]" />
            </div>
            <h3 className="text-white font-semibold mb-2">{title}</h3>
            <p className="text-[#8A9BB0] text-sm leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>

      {/* Commission breakdown */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 mb-16">
        <h2 className="text-xl font-bold text-white mb-6">Commission breakdown</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1B2331]">
                <th className="text-left text-[#8A9BB0] font-medium py-3 pr-8">Plan</th>
                <th className="text-left text-[#8A9BB0] font-medium py-3 pr-8">Monthly price</th>
                <th className="text-left text-[#8A9BB0] font-medium py-3 pr-8">Your commission</th>
                <th className="text-left text-[#8A9BB0] font-medium py-3">Annual (if they stay)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1B2331]">
              {[
                { plan: "Pro", price: "$29.99", commission: "$6.00", annual: "$72.00" },
                { plan: "Pro Plus", price: "$59.99", commission: "$12.00", annual: "$144.00" },
                { plan: "Max", price: "$79.99", commission: "$16.00", annual: "$192.00" },
              ].map(row => (
                <tr key={row.plan} className="hover:bg-[#1B2331]/20">
                  <td className="py-3.5 pr-8 text-white font-medium">{row.plan}</td>
                  <td className="py-3.5 pr-8 text-[#8A9BB0]">{row.price}/mo</td>
                  <td className="py-3.5 pr-8 text-[#D1A84B] font-semibold">{row.commission}/mo</td>
                  <td className="py-3.5 text-green-400 font-semibold">{row.annual}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-6 pt-6 border-t border-[#1B2331] grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm text-[#8A9BB0]">
          <div><span className="text-white font-medium">Payout method:</span> Bank transfer or PayPal</div>
          <div><span className="text-white font-medium">Payout schedule:</span> Manual, monthly</div>
          <div><span className="text-white font-medium">Attribution window:</span> 30-day cookie</div>
        </div>
      </div>

      {/* Application form */}
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <h2 className="text-2xl font-bold text-white mb-2">Apply to become a partner</h2>
          <p className="text-[#8A9BB0]">We review all applications within 2–3 business days.</p>
        </div>

        <form onSubmit={handleSubmit} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Full name</label>
              <input
                type="text"
                value={form.name}
                onChange={e => update("name", e.target.value)}
                placeholder="Jane Smith"
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white placeholder-[#4A5568] text-sm focus:outline-none focus:border-[#D1A84B]/40"
              />
            </div>
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Email address</label>
              <input
                type="email"
                value={form.email}
                onChange={e => update("email", e.target.value)}
                placeholder="jane@example.com"
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white placeholder-[#4A5568] text-sm focus:outline-none focus:border-[#D1A84B]/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Primary platform</label>
              <select
                value={form.platform}
                onChange={e => update("platform", e.target.value)}
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#D1A84B]/40"
              >
                <option value="">Select platform</option>
                {PLATFORMS.map(p => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Handle / username</label>
              <input
                type="text"
                value={form.socialHandle}
                onChange={e => update("socialHandle", e.target.value)}
                placeholder="@nursejanecreates"
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white placeholder-[#4A5568] text-sm focus:outline-none focus:border-[#D1A84B]/40"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Estimated audience size</label>
              <input
                type="number"
                value={form.audienceSize}
                onChange={e => update("audienceSize", e.target.value)}
                placeholder="10000"
                min="1"
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white placeholder-[#4A5568] text-sm focus:outline-none focus:border-[#D1A84B]/40"
              />
            </div>
            <div>
              <label className="block text-[#8A9BB0] text-sm mb-1.5">Nursing niche</label>
              <select
                value={form.niche}
                onChange={e => update("niche", e.target.value)}
                className="w-full bg-[#1B2331] border border-[#1B2331] rounded-xl px-4 py-3 text-white text-sm focus:outline-none focus:border-[#D1A84B]/40"
              >
                <option value="">Select niche</option>
                {NICHES.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-400 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold py-3.5 rounded-full transition-colors flex items-center justify-center gap-2"
          >
            {loading ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Submitting…</>
            ) : (
              <><ChevronRight className="w-4 h-4" /> Submit Application</>
            )}
          </button>

          <p className="text-center text-[#4A5568] text-xs">
            By applying you agree to our{" "}
            <a href="/terms" className="text-[#D1A84B] hover:underline">Terms of Service</a>.
            Commission payouts are manual — we'll contact you each month.
          </p>
        </form>
      </div>
    </div>
  );
}
