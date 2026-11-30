import {
  CHEAT_SHEET_REQUEST_FORM_URL,
  CONTACT_HREF,
  trackCheatSheetRequestClick,
} from "../../lib/contact";
import { Outlet, Link } from "react-router-dom";
import { X, Flame } from "lucide-react";
import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import Navbar from "./Navbar";
import MaiaFloatingWindow from "../maia/MaiaFloatingWindow";
import { useAuth } from "../../contexts/AuthContext";
import { api } from "../../lib/api";
import { PATHWAYS_RELATED_ROUTES, usePathwaysAvailability } from "../../lib/pathwayVisibility";

const ReferralBanner = () => {
  const [banner, setBanner] = useState<{ name: string } | null>(null);

  useEffect(() => {
    const dismissed = sessionStorage.getItem("referral_banner_dismissed");
    if (dismissed) return;
    const stored = localStorage.getItem("referral_affiliate_name");
    if (stored) setBanner({ name: stored });
  }, []);

  if (!banner) return null;

  return (
    <div className="bg-[#D1A84B]/10 border-b border-[#D1A84B]/20 px-4 py-2.5 flex items-center justify-between gap-4">
      <p className="text-sm text-white text-center flex-1">
        You were referred by <span className="font-semibold text-[#D1A84B]">{banner.name}</span>{" "}
        — sign up and start your nursing journey.
      </p>
      <button
        onClick={() => {
          sessionStorage.setItem("referral_banner_dismissed", "1");
          setBanner(null);
        }}
        className="text-[#8A9BB0] hover:text-white transition-colors shrink-0"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

const ReviewStreakBanner = () => {
  const { isAuthenticated } = useAuth();
  const [dismissed, setDismissed] = useState(false);

  const { data } = useQuery<{ dueCount: number; currentStreak: number }>({
    queryKey: ["review-summary"],
    queryFn: () => api.review.summary(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!isAuthenticated || dismissed || !data || data.dueCount === 0) return null;

  return (
    <div className="bg-orange-500/10 border-b border-orange-500/20 px-4 py-2.5 flex items-center justify-between gap-4">
      <Link to="/review" className="flex items-center gap-2 text-sm text-white flex-1 justify-center hover:underline">
        <Flame className="w-4 h-4 text-orange-400" />
        <span>
          <span className="font-semibold text-orange-400">{data.dueCount}</span> item{data.dueCount === 1 ? "" : "s"} due for review
          {data.currentStreak > 0 && (
            <span className="text-[#8A9BB0]"> · {data.currentStreak}-day streak</span>
          )}
        </span>
      </Link>
      <button
        onClick={() => setDismissed(true)}
        className="text-[#8A9BB0] hover:text-white transition-colors shrink-0"
        aria-label="Dismiss"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

const Footer = () => {
  const { canAccessPathways } = usePathwaysAvailability();
  const showLink = (path: string) =>
    canAccessPathways ||
    !PATHWAYS_RELATED_ROUTES.some(route => path === route || path.startsWith(`${route}/`));

  return (
  <footer className="border-t border-[#1B2331] bg-[#070B14] mt-auto">
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      {/* Sitemap — always-rendered crawlable links for all core public routes */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 mb-8 text-xs">
        <div>
          <p className="text-[#8A9BB0] font-semibold uppercase tracking-wider mb-2">Study</p>
          <ul className="space-y-1.5">
            {showLink("/pathways") && <li><Link to="/pathways" className="text-[#8A9BB0] hover:text-white transition-colors">Study Pathways</Link></li>}
            <li><Link to="/nclex" className="text-[#8A9BB0] hover:text-white transition-colors">NCLEX Practice</Link></li>
            <li><Link to="/learn" className="text-[#8A9BB0] hover:text-white transition-colors">Learn</Link></li>
            <li><Link to="/maia" className="text-[#8A9BB0] hover:text-white transition-colors">MAIA AI Tutor</Link></li>
            <li><Link to="/medmathquestions" className="text-[#8A9BB0] hover:text-white transition-colors">Med Math Practice</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[#8A9BB0] font-semibold uppercase tracking-wider mb-2">Tools</p>
          <ul className="space-y-1.5">
            <li><Link to="/clinical" className="text-[#8A9BB0] hover:text-white transition-colors">Clinical Tools</Link></li>
            <li><Link to="/drugs" className="text-[#8A9BB0] hover:text-white transition-colors">FDA Drug Index</Link></li>
            {showLink("/knowledge-web") && <li><Link to="/knowledge-web" className="text-[#8A9BB0] hover:text-white transition-colors">Knowledge Web</Link></li>}
            <li><Link to="/review" className="text-[#8A9BB0] hover:text-white transition-colors">Review Queue</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[#8A9BB0] font-semibold uppercase tracking-wider mb-2">Community</p>
          <ul className="space-y-1.5">
            {showLink("/community") && <li><Link to="/community" className="text-[#8A9BB0] hover:text-white transition-colors">Community</Link></li>}
            {showLink("/discovery") && <li><Link to="/discovery" className="text-[#8A9BB0] hover:text-white transition-colors">Discovery Hub</Link></li>}
            {showLink("/marketplace") && <li><Link to="/marketplace" className="text-[#8A9BB0] hover:text-white transition-colors">Marketplace</Link></li>}
            <li><Link to="/blog" className="text-[#8A9BB0] hover:text-white transition-colors">Blog</Link></li>
          </ul>
        </div>
        <div>
          <p className="text-[#8A9BB0] font-semibold uppercase tracking-wider mb-2">Company</p>
          <ul className="space-y-1.5">
            <li><Link to="/pricing" className="text-[#8A9BB0] hover:text-white transition-colors">Pricing</Link></li>
            <li><Link to="/models" className="text-[#8A9BB0] hover:text-white transition-colors">Models</Link></li>
            <li><Link to="/affiliate" className="text-[#8A9BB0] hover:text-white transition-colors">Affiliate Program</Link></li>
            <li><Link to="/teams" className="text-[#8A9BB0] hover:text-white transition-colors">For schools</Link></li>
            <li>
              <a
                href={CHEAT_SHEET_REQUEST_FORM_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackCheatSheetRequestClick("footer")}
                className="text-[#8A9BB0] hover:text-white transition-colors"
              >
                Request a cheat sheet
              </a>
            </li>
            <li><Link to="/privacy" className="text-[#8A9BB0] hover:text-white transition-colors">Privacy Policy</Link></li>
            <li><Link to="/terms" className="text-[#8A9BB0] hover:text-white transition-colors">Terms of Service</Link></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-[#1B2331] pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-[#D1A84B] font-bold text-sm">Bio-Sync Academy</span>
          <span className="text-[#4A5568] text-xs">by Endgame Enhancements LLC</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-[#8A9BB0]">
          <Link to="/refund" className="hover:text-white transition-colors">Refund Policy</Link>
          <Link to="/notifications" className="hover:text-white transition-colors">Notifications</Link>
          <a href={CONTACT_HREF} className="hover:text-white transition-colors">Contact</a>
        </div>
        <p className="text-[#4A5568] text-xs">© {new Date().getFullYear()} Endgame Enhancements LLC</p>
      </div>
    </div>
  </footer>
  );
};

export default function Layout() {
  return (
    <div className="min-h-screen bg-[#070B14] font-sans selection:bg-[#D1A84B]/30 flex flex-col">
      <ReferralBanner />
      <ReviewStreakBanner />
      <Navbar />
      <main className="flex-grow flex flex-col relative">
        <Outlet />
      </main>
      <Footer />
      <MaiaFloatingWindow />
    </div>
  );
}
