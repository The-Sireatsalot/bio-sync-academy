import PageMeta from "../components/PageMeta";
import { Link } from "react-router-dom";
import { MessageSquare, ThumbsUp, Plus, Flame, Clock } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "../contexts/AuthContext";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const threads = [
  { id: 1, authorSlug: "sarah-n", title: "Tips for passing NCLEX on 75 questions?", author: "Sarah N.", category: "NCLEX Prep", votes: 124, comments: 45, timeAgo: "2h ago" },
  { id: 2, authorSlug: "mark-t", title: "How do you memorize pharmacology endings?", author: "Mark T.", category: "Study Strategies", votes: 89, comments: 22, timeAgo: "5h ago" },
  { id: 3, authorSlug: null, title: "First day of clinicals tomorrow - nervous!", author: "Jessica R.", category: "Clinicals", votes: 210, comments: 56, timeAgo: "12h ago" },
  { id: 4, authorSlug: null, title: "Which NCLEX category trips you up the most?", author: "Chris W.", category: "NCLEX Prep", votes: 67, comments: 34, timeAgo: "1d ago" },
  { id: 5, authorSlug: null, title: "Sharing my ABG interpretation cheat sheet — free", author: "Emily K.", category: "Study Strategies", votes: 312, comments: 88, timeAgo: "2d ago" },
  { id: 6, authorSlug: null, title: "How do you stay motivated during nursing school?", author: "Priya M.", category: "Wellness", votes: 145, comments: 63, timeAgo: "3d ago" },
];

const CATEGORY_COLORS: Record<string, string> = {
  "NCLEX Prep": "bg-[#D1A84B]/15 text-[#D1A84B] border-[#D1A84B]/30",
  "Study Strategies": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "Clinicals": "bg-green-500/15 text-green-400 border-green-500/30",
  "Wellness": "bg-purple-500/15 text-purple-400 border-purple-500/30",
};

const TABS = ["Trending", "Latest", "NCLEX Prep", "Study Strategies", "Clinicals"];

export default function CommunityPage() {
  const { isAuthenticated, login } = useAuth();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Community — Bio-Sync Academy"
        description="Connect with nursing students and new grads. Join forums, read the blog, collaborate in study teams, and share resources with your cohort."
        path="/community"
      />
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <MessageSquare className="w-8 h-8 text-[#D1A84B]" />
            Community Hub
          </h1>
          <p className="text-[#8A9BB0] mt-2">Connect, share, and study together</p>
        </div>
        <button
          onClick={() => isAuthenticated ? toast.info("Thread creation coming soon!") : login()}
          className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-5 py-2.5 rounded-full font-medium flex items-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" /> New Thread
        </button>
      </div>

      {/* Tab bar */}
      <div className="flex gap-2 mb-6 overflow-x-auto pb-2">
        {TABS.map(tab => (
          <button
            key={tab}
            className="px-4 py-1.5 rounded-full text-sm font-medium border border-[#1B2331] bg-[#0D1422] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/30 whitespace-nowrap transition-colors first:bg-[#D1A84B] first:text-white first:border-[#D1A84B]"
          >
            {tab === "Trending" && <span className="inline-flex items-center gap-1"><Flame className="w-3 h-3" /> {tab}</span>}
            {tab !== "Trending" && tab}
          </button>
        ))}
      </div>

      {/* Thread list */}
      <div className="space-y-4">
        {threads.map(thread => {
          const catCls = CATEGORY_COLORS[thread.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]";
          return (
            <div
              key={thread.id}
              className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#D1A84B]/25 transition-colors flex gap-5"
            >
              {/* Vote col */}
              <div className="flex flex-col items-center gap-1 text-[#8A9BB0] shrink-0">
                <button
                  className="hover:text-[#D1A84B] transition-colors"
                  onClick={() => toast.success("Upvoted!")}
                >
                  <ThumbsUp className="w-5 h-5" />
                </button>
                <span className="font-medium text-sm">{thread.votes}</span>
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                  <span className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-medium ${catCls}`}>
                    {thread.category}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-white mb-2 leading-snug">
                  <Link
                    to={`/community/thread/${slugify(thread.title)}`}
                    className="hover:text-[#D1A84B] transition-colors"
                  >
                    {thread.title}
                  </Link>
                </h3>
                <div className="flex flex-wrap items-center gap-3 text-sm text-[#8A9BB0]">
                  <span>
                    Posted by{" "}
                    {thread.authorSlug ? (
                      <Link
                        to={`/community/profile/${thread.authorSlug}`}
                        className="text-white hover:text-[#D1A84B] transition-colors"
                      >
                        {thread.author}
                      </Link>
                    ) : (
                      <span className="text-white">{thread.author}</span>
                    )}
                  </span>
                  <span className="flex items-center gap-1">
                    <MessageSquare className="w-4 h-4" /> {thread.comments} comments
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {thread.timeAgo}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Join CTA */}
      {!isAuthenticated && (
        <div className="mt-10 bg-gradient-to-r from-[#D1A84B]/8 to-[#0D1422] border border-[#D1A84B]/20 rounded-2xl p-6 text-center">
          <h3 className="text-white font-bold text-lg mb-2">Join the conversation</h3>
          <p className="text-[#8A9BB0] text-sm mb-4">Log in to upvote, comment, and start threads with your nursing cohort.</p>
          <button
            onClick={login}
            className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-2.5 rounded-full font-medium transition-colors"
          >
            Log In Free
          </button>
        </div>
      )}
    </div>
  );
}
