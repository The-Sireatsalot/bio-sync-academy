import PageMeta from "../components/PageMeta";
import { Link, useParams } from "react-router-dom";
import { MessageSquare, ThumbsUp, ArrowLeft, Clock } from "lucide-react";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const threads = [
  {
    id: 1,
    title: "Tips for passing NCLEX on 75 questions?",
    author: "Sarah N.",
    category: "NCLEX Prep",
    votes: 124,
    comments: 45,
    timeAgo: "2h ago",
    body: "Sitting for the NCLEX next week and I keep hearing that 75 questions is the magic number — both for passing and failing. What strategies actually helped you stay confident when the exam stopped early? I've been using Uworld and feel solid on my rationales but second-guessing myself when I hit a stretch of tough questions.",
  },
  {
    id: 2,
    title: "How do you memorize pharmacology endings?",
    author: "Mark T.",
    category: "Study Strategies",
    votes: 89,
    comments: 22,
    timeAgo: "5h ago",
    body: "I've been trying to get the drug suffix patterns down — -olol for beta-blockers, -pril for ACE inhibitors, -sartan for ARBs — but there are SO many and the exceptions trip me up constantly. Does anyone have a system that actually sticks? Flash cards, mnemonics, drawing it out? Would love to hear what worked for you before your NCLEX.",
  },
  {
    id: 3,
    title: "First day of clinicals tomorrow - nervous!",
    author: "Jessica R.",
    category: "Clinicals",
    votes: 210,
    comments: 56,
    timeAgo: "12h ago",
    body: "Tomorrow is my very first clinical day in med-surg and I genuinely cannot sleep. I know the theory but actually being in the room with a patient feels completely different. Any advice from people who've already been through their first clinical day? What do you wish you'd known, what helped you feel less lost, and what's a normal amount of nervousness vs. too much?",
  },
  {
    id: 4,
    title: "Which NCLEX category trips you up the most?",
    author: "Chris W.",
    category: "NCLEX Prep",
    votes: 67,
    comments: 34,
    timeAgo: "1d ago",
    body: "I've done close to 1,000 practice questions now and I notice that Psychosocial Integrity and Management of Care keep wrecking my percentages. Especially therapeutic communication — I feel like I understand the concept but my answer selection is inconsistent. Which category gives you the most trouble, and what did you do to improve in it specifically?",
  },
  {
    id: 5,
    title: "Sharing my ABG interpretation cheat sheet — free",
    author: "Emily K.",
    category: "Study Strategies",
    votes: 312,
    comments: 88,
    timeAgo: "2d ago",
    body: "I made a one-page ABG interpretation flowchart that my whole clinical group has been using and wanted to share it here too. It walks through the 5-step process: check pH, check PaCO2, check HCO3, determine primary problem, then assess for compensation. I've included the normal values, common clinical scenarios (COPD, DKA, hyperventilation), and a quick compensation cheat section at the bottom. Happy to answer questions about the format.",
  },
  {
    id: 6,
    title: "How do you stay motivated during nursing school?",
    author: "Priya M.",
    category: "Wellness",
    votes: 145,
    comments: 63,
    timeAgo: "3d ago",
    body: "Honest question — I'm in my third semester and the burnout is real. I went into nursing because I genuinely want to help people, but right now I'm just grinding through content I'm not retaining and it feels meaningless. How do you reconnect with your purpose when nursing school gets this exhausting? What keeps you going when it feels like the finish line is nowhere in sight?",
  },
];

const CATEGORY_COLORS: Record<string, string> = {
  "NCLEX Prep": "bg-[#D1A84B]/15 text-[#D1A84B] border-[#D1A84B]/30",
  "Study Strategies": "bg-blue-500/15 text-blue-400 border-blue-500/30",
  "Clinicals": "bg-green-500/15 text-green-400 border-green-500/30",
  "Wellness": "bg-purple-500/15 text-purple-400 border-purple-500/30",
};

export default function CommunityThreadPage() {
  const { slug } = useParams<{ slug: string }>();
  const thread = threads.find(t => slugify(t.title) === slug);

  if (!thread) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-3">Thread not found</h1>
        <p className="text-[#8A9BB0] mb-6">This thread may have been removed or the link is invalid.</p>
        <Link to="/community" className="text-[#D1A84B] hover:underline">Back to Community Hub</Link>
      </div>
    );
  }

  const catCls = CATEGORY_COLORS[thread.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]";

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={`${thread.title} — Community — Bio-Sync Academy`}
        description={thread.body.slice(0, 160)}
        path={`/community/thread/${slug}`}
        noIndex
      />
      <Link to="/community" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Community Hub
      </Link>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <div className="flex items-start gap-5">
          <div className="flex flex-col items-center gap-1 text-[#8A9BB0] shrink-0 pt-1">
            <ThumbsUp className="w-5 h-5" />
            <span className="font-medium text-sm">{thread.votes}</span>
          </div>
          <div className="flex-1 min-w-0">
            <span className={`inline-block px-2.5 py-0.5 rounded-full border text-xs font-medium mb-3 ${catCls}`}>
              {thread.category}
            </span>
            <h1 className="text-2xl font-bold text-white leading-snug mb-3">{thread.title}</h1>
            <div className="flex flex-wrap items-center gap-3 text-sm text-[#8A9BB0] mb-6">
              <span>Posted by <span className="text-white">{thread.author}</span></span>
              <span className="flex items-center gap-1">
                <MessageSquare className="w-4 h-4" /> {thread.comments} comments
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" /> {thread.timeAgo}
              </span>
            </div>
            <p className="text-[#8A9BB0] leading-relaxed">{thread.body}</p>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#1B2331]">
          <p className="text-[#8A9BB0] text-sm text-center">
            Join the discussion —{" "}
            <Link to="/community" className="text-[#D1A84B] hover:underline">sign in to reply</Link>
            {" "}or{" "}
            <Link to="/community" className="text-[#D1A84B] hover:underline">browse all threads</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
