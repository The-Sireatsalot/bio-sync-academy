import { Router, type Request, type Response } from "express";
import { getAuthUserId } from "../lib/auth";
import { adminSettings } from "../lib/adminSettings";

const router = Router();

export interface Comment {
  id: string;
  author: string;
  content: string;
  createdAt: string;
}

export interface Thread {
  id: string;
  title: string;
  category: string;
  author: string;
  content: string;
  votes: number;
  comments: Comment[];
  createdAt: string;
  status?: "pending" | "approved" | "removed";
  flagged?: boolean;
}

export let threads: Thread[] = [
  { id: "t1", title: "Best memory tricks for cardiac drugs?", category: "pharmacology", author: "NurseStudent22", content: "I always mix up beta blockers vs calcium channel blockers. Anyone have good mnemonics?", votes: 24, comments: [], createdAt: "2026-06-15" },
  { id: "t2", title: "NCLEX prioritization — how do you approach it?", category: "nclex", author: "FutureRN2026", content: "The prioritization questions are killing me. ABC, Maslow, SATA — how do you decide what order to think in?", votes: 31, comments: [], createdAt: "2026-06-16" },
  { id: "t3", title: "Digoxin toxicity signs — share your clinical experience", category: "pharmacology", author: "ICUResident", content: "I had a patient last week presenting with nausea and visual changes. Yellow-green halos — classic digoxin toxicity. What other signs have you seen?", votes: 18, comments: [], createdAt: "2026-06-17" },
  { id: "t4", title: "How I passed NCLEX in 75 questions — study plan inside", category: "success-stories", author: "PassedRN", content: "After 3 months of using MAIA daily and doing 50 NCLEX questions per day by category, I finally passed! Here is my full study plan...", votes: 87, comments: [], createdAt: "2026-06-18" },
  { id: "t5", title: "Understanding fluid and electrolytes — resource list", category: "fundamentals", author: "StudyBuddy", content: "Compiled all the best F&E resources in one place. Hypo vs hypernatremia, potassium shifts, the works.", votes: 45, comments: [], createdAt: "2026-06-19" }
];

router.get("/community/threads", (req, res) => {
  if (!adminSettings.contentDiscovery) {
    res.status(503).json({ error: "Community content discovery is currently disabled by an administrator." });
    return;
  }
  // Exclude removed threads from the public listing
  const visible = threads.filter(t => t.status !== "removed");
  const sorted = [...visible].sort((a, b) => b.votes - a.votes);
  res.json(sorted);
});

router.post("/community/threads", (req, res) => {
  if (!adminSettings.communityPosting) {
    res.status(503).json({ error: "Community posting is currently disabled by an administrator." });
    return;
  }

  if (!req.session?.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const { title, category, content } = req.body;
  const newThread: Thread = {
    id: `t${threads.length + 1}`,
    title,
    category,
    content,
    author: req.session.user.name,
    votes: 0,
    comments: [],
    createdAt: new Date().toISOString().split("T")[0]
  };

  threads.push(newThread);
  res.json(newThread);
});

router.get("/community/threads/:id", (req, res) => {
  const thread = threads.find(t => t.id === req.params.id);
  if (!thread || thread.status === "removed") {
    res.status(404).json({ error: "Thread not found" });
    return;
  }
  res.json(thread);
});

router.post("/community/threads/:id/comments", (req, res) => {
  if (!adminSettings.communityPosting) {
    res.status(503).json({ error: "Community posting is currently disabled by an administrator." });
    return;
  }

  if (!req.session?.user) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const thread = threads.find(t => t.id === req.params.id);
  if (!thread) {
    res.status(404).json({ error: "Thread not found" });
    return;
  }

  const { content } = req.body;
  const newComment: Comment = {
    id: `c${thread.comments.length + 1}`,
    author: req.session.user.name,
    content,
    createdAt: new Date().toISOString()
  };

  thread.comments.push(newComment);
  res.json(newComment);
});

router.post("/community/threads/:id/vote", (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }

  const thread = threads.find(t => t.id === req.params.id);
  if (!thread) {
    res.status(404).json({ error: "Thread not found" });
    return;
  }

  const { direction } = req.body;
  if (direction === "up") thread.votes += 1;
  else if (direction === "down") thread.votes -= 1;

  res.json({ votes: thread.votes });
});

export default router;
