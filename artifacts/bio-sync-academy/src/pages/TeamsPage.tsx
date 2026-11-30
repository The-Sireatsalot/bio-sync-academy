import PageMeta from "../components/PageMeta";
import { CONTACT_HREF } from "../lib/contact";
import { Users, Plus, Crown, Mail, Lock, ChevronRight } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";
import { Link } from "react-router-dom";

export default function TeamsPage() {
  const { isAuthenticated, login } = useAuth();

  const handleCreate = () => toast.info("Team creation coming soon! Stay tuned.");
  const handleJoin = () => toast.info("Enter an invite code to join a team — feature coming soon.");

  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <div className="w-20 h-20 bg-[#1B2331] rounded-full flex items-center justify-center mx-auto mb-6">
          <Users className="w-10 h-10 text-[#8A9BB0]" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-4">Teams & Cohorts</h1>
        <p className="text-[#8A9BB0] mb-8">Log in to create or join a study team with your nursing cohort.</p>
        <button onClick={login} className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-medium transition-colors">
          Log In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Study Teams — Bio-Sync Academy"
        description="Create or join nursing study teams and collaborate with your cohort."
        path="/teams"
        noIndex={true}
      />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <Users className="w-8 h-8 text-[#D1A84B]" />
            Teams & Cohorts
          </h1>
          <p className="text-[#8A9BB0] mt-1">Study together, share pathways, track collective progress</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleJoin}
            className="px-4 py-2 rounded-full border border-[#1B2331] text-white text-sm hover:bg-[#1B2331]/50 transition-colors"
          >
            Join with Code
          </button>
          <button
            onClick={handleCreate}
            className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Team
          </button>
        </div>
      </div>

      {/* Empty state */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-10 text-center mb-8">
        <div className="w-16 h-16 bg-[#1B2331] rounded-full flex items-center justify-center mx-auto mb-4">
          <Users className="w-8 h-8 text-[#8A9BB0]" />
        </div>
        <h2 className="text-white font-bold text-xl mb-2">No teams yet</h2>
        <p className="text-[#8A9BB0] mb-6 max-w-md mx-auto text-sm">
          Create a team for your nursing cohort and share pathways, compete on leaderboards, and study together toward your NCLEX date.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={handleCreate}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
          >
            <Plus className="w-4 h-4" /> Create Your First Team
          </button>
          <button
            onClick={handleJoin}
            className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-full border border-[#1B2331] text-white text-sm hover:bg-[#1B2331]/50 transition-colors"
          >
            <Mail className="w-4 h-4" /> Join with Invite Code
          </button>
        </div>
      </div>

      {/* What teams include */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 mb-8">
        {[
          { icon: Crown, title: "Leaderboards", desc: "Compete on NCLEX accuracy, pathway completions, and study streaks within your cohort." },
          { icon: Users, title: "Shared Pathways", desc: "Build a pathway and share it instantly with your entire team. One generation, shared forever." },
          { icon: Lock, title: "Private Study Groups", desc: "Invite-only teams with a shared content library, discussion threads, and group progress tracking." },
        ].map(item => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5">
              <div className="w-10 h-10 rounded-xl bg-[#1B2331] flex items-center justify-center mb-3">
                <Icon className="w-5 h-5 text-[#D1A84B]" />
              </div>
              <h3 className="text-white font-semibold mb-1">{item.title}</h3>
              <p className="text-[#8A9BB0] text-xs leading-relaxed">{item.desc}</p>
            </div>
          );
        })}
      </div>

      {/* Outreach CTA */}
      <div className="bg-gradient-to-r from-purple-600/10 to-[#0D1422] border border-purple-500/25 rounded-2xl p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-white font-bold mb-1">Using this for your cohort?</h3>
          <p className="text-[#8A9BB0] text-sm">Reach out for custom institutional pricing and early access to team features.</p>
        </div>
        <a
          href={CONTACT_HREF}
          className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full border border-purple-500/30 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20 text-sm font-medium transition-colors"
        >
          <Mail className="w-4 h-4" /> Contact Us
          <ChevronRight className="w-4 h-4" />
        </a>
      </div>
    </div>
  );
}
