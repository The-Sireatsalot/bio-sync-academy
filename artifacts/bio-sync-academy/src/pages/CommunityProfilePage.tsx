import PageMeta from "../components/PageMeta";
import { useParams, Link } from "react-router-dom";
import { User, Star, ThumbsUp, BookOpen, Trophy, ArrowLeft, Layers } from "lucide-react";

const MOCK_PROFILES: Record<string, {
  id: string;
  name: string;
  initials: string;
  badge: string;
  joinedDate: string;
  stats: { pathways: number; questions: number; votes: number; rating: number };
  content: { id: string; title: string; type: string; votes: number; rating: number; category: string }[];
}> = {
  "sarah-n": {
    id: "sarah-n",
    name: "Sarah N.",
    initials: "SN",
    badge: "Pro",
    joinedDate: "Jan 2026",
    stats: { pathways: 8, questions: 145, votes: 892, rating: 4.8 },
    content: [
      { id: "c1", title: "NCLEX Priority Delegation — Complete Guide", type: "pathway", votes: 312, rating: 4.9, category: "Prioritization" },
      { id: "c2", title: "Cardiovascular Pharm High-Yield", type: "pathway", votes: 224, rating: 4.8, category: "Pharmacology" },
      { id: "c3", title: "Fluid & Electrolytes NCLEX Deck (50 questions)", type: "questions", votes: 189, rating: 4.7, category: "Med-Surg" },
    ],
  },
  "mark-t": {
    id: "mark-t",
    name: "Mark T.",
    initials: "MT",
    badge: "Pro Plus",
    joinedDate: "Mar 2026",
    stats: { pathways: 3, questions: 60, votes: 421, rating: 4.6 },
    content: [
      { id: "c4", title: "Pharmacology Drug Suffix Cheat Sheet", type: "pathway", votes: 421, rating: 4.6, category: "Pharmacology" },
    ],
  },
};

const BADGE_STYLES: Record<string, string> = {
  Free: "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]",
  Pro: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  "Pro Plus": "bg-purple-500/20 text-purple-400 border-purple-500/30",
  Max: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
};

function TypeIcon({ type }: { type: string }) {
  if (type === "pathway") return <BookOpen className="w-4 h-4 text-[#D1A84B]" />;
  if (type === "questions") return <Layers className="w-4 h-4 text-purple-400" />;
  return <BookOpen className="w-4 h-4 text-[#8A9BB0]" />;
}

export default function CommunityProfilePage() {
  const { userId } = useParams<{ userId: string }>();
  const profile = userId ? MOCK_PROFILES[userId] : null;

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <User className="w-12 h-12 text-[#8A9BB0] mx-auto mb-4" />
        <h1 className="text-2xl font-bold text-white mb-3">Profile Not Found</h1>
        <p className="text-[#8A9BB0] mb-6">This user doesn't exist or hasn't published any content.</p>
        <Link to="/community" className="text-[#D1A84B] hover:underline">← Back to Community</Link>
      </div>
    );
  }

  const badgeCls = BADGE_STYLES[profile.badge] ?? BADGE_STYLES.Free;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={`${profile.name} — Community — Bio-Sync Academy`}
        description={`View ${profile.name}'s nursing study profile on Bio-Sync Academy — ${profile.stats.pathways} published pathways, ${profile.stats.votes.toLocaleString()} community upvotes.`}
        path={`/community/profile/${userId}`}
        noIndex
      />
      <Link to="/community" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white text-sm mb-8 transition-colors">
        <ArrowLeft className="w-4 h-4" /> Back to Community
      </Link>

      {/* Profile card */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div className="w-16 h-16 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold text-xl shrink-0">
          {profile.initials}
        </div>
        <div className="flex-1">
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <h1 className="text-2xl font-bold text-white">{profile.name}</h1>
            <span className={`text-xs font-semibold px-3 py-1 rounded-full border ${badgeCls}`}>
              {profile.badge}
            </span>
          </div>
          <p className="text-[#8A9BB0] text-sm">Member since {profile.joinedDate}</p>
        </div>

        {/* Stats row */}
        <div className="flex gap-6 shrink-0">
          <div className="text-center">
            <div className="text-xl font-bold text-white">{profile.stats.pathways}</div>
            <div className="text-xs text-[#8A9BB0]">Pathways</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold text-white">{profile.stats.votes.toLocaleString()}</div>
            <div className="text-xs text-[#8A9BB0]">Upvotes</div>
          </div>
          <div className="text-center">
            <div className="text-xl font-bold text-white flex items-center gap-1 justify-center">
              {profile.stats.rating}
              <Star className="w-4 h-4 text-[#D1A84B] fill-[#D1A84B]" />
            </div>
            <div className="text-xs text-[#8A9BB0]">Avg Rating</div>
          </div>
        </div>
      </div>

      {/* Published content */}
      <div>
        <h2 className="text-white font-bold text-lg mb-4">
          Published Content ({profile.content.length})
        </h2>
        <div className="space-y-3">
          {profile.content.map(item => (
            <div
              key={item.id}
              className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#D1A84B]/30 transition-colors"
            >
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 rounded-xl bg-[#1B2331] flex items-center justify-center shrink-0 mt-0.5">
                  <TypeIcon type={item.type} />
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-white font-semibold text-sm mb-1 leading-snug">{item.title}</h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#8A9BB0]">
                    <span className="capitalize px-2 py-0.5 rounded-full bg-[#1B2331]">{item.type}</span>
                    <span>{item.category}</span>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-4 text-sm text-[#8A9BB0]">
                  <span className="flex items-center gap-1">
                    <ThumbsUp className="w-3.5 h-3.5" /> {item.votes}
                  </span>
                  <span className="flex items-center gap-1">
                    <Star className="w-3.5 h-3.5 text-[#D1A84B]" /> {item.rating}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Achievement */}
      {profile.stats.votes > 500 && (
        <div className="mt-8 bg-gradient-to-r from-[#D1A84B]/10 to-[#0D1422] border border-[#D1A84B]/25 rounded-2xl p-5 flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#D1A84B]/20 flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6 text-[#D1A84B]" />
          </div>
          <div>
            <div className="text-white font-semibold">Top Contributor</div>
            <div className="text-[#8A9BB0] text-sm">
              {profile.name} has received over 500 upvotes from the community.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
