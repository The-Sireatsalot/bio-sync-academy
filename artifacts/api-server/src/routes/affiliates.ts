import { Router } from "express";
import type { Request, Response } from "express";
import { getAuth, clerkClient } from "@clerk/express";
import { db } from "@workspace/db";
import {
  affiliates,
  referralClicks,
  referralCommissions,
} from "@workspace/db/schema";
import { eq, sql, desc } from "drizzle-orm";
import { isAdmin } from "../lib/admin";

const COMMISSION_RATE = 0.20;

const router = Router();

function getAuthUserId(req: Request): string | null {
  const clerkAuth = getAuth(req);
  if (clerkAuth?.userId) return clerkAuth.userId;
  const sessionUser = (req.session as any)?.user;
  return sessionUser?.id || null;
}

function generateCode(name: string): string {
  const base = name.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base}${rand}`;
}

// GET /api/referral/track?ref=CODE — click tracking (public)
router.get("/referral/track", async (req: Request, res: Response) => {
  const code = req.query["ref"] as string;
  if (!code) {
    res.status(400).json({ error: "Missing ref code" });
    return;
  }
  try {
    const [affiliate] = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.referralCode, code))
      .limit(1);

    if (!affiliate || affiliate.status !== "approved") {
      res.status(404).json({ error: "Invalid referral code" });
      return;
    }

    await db.insert(referralClicks).values({
      affiliateId: affiliate.id,
      userAgent: req.headers["user-agent"] || null,
      ip: (req.headers["x-forwarded-for"] as string || req.socket.remoteAddress || null),
    });

    res.json({ ok: true, affiliateName: affiliate.name });
  } catch (err) {
    req.log.error({ err }, "referral track error");
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /api/affiliates/apply — public application
router.post("/affiliates/apply", async (req: Request, res: Response) => {
  const { name, email, socialHandle, platform, audienceSize, niche } = req.body as {
    name?: string; email?: string; socialHandle?: string;
    platform?: string; audienceSize?: number; niche?: string;
  };

  if (!name || !email || !socialHandle || !platform || !audienceSize || !niche) {
    res.status(400).json({ error: "All fields are required" });
    return;
  }

  // Capture userId if the applicant is already signed in
  const userId = getAuthUserId(req);

  try {
    const existing = await db
      .select({ id: affiliates.id })
      .from(affiliates)
      .where(eq(affiliates.email, email))
      .limit(1);

    if (existing.length > 0) {
      res.status(409).json({ error: "An application with this email already exists" });
      return;
    }

    let code = generateCode(name);
    let attempts = 0;
    while (attempts < 5) {
      const conflict = await db
        .select({ id: affiliates.id })
        .from(affiliates)
        .where(eq(affiliates.referralCode, code))
        .limit(1);
      if (conflict.length === 0) break;
      code = generateCode(name);
      attempts++;
    }

    const [affiliate] = await db.insert(affiliates).values({
      name,
      email,
      socialHandle,
      platform,
      audienceSize: Number(audienceSize),
      niche,
      referralCode: code,
      status: "pending",
      ...(userId ? { userId } : {}),
    }).returning();

    res.json({ ok: true, id: affiliate.id });
  } catch (err) {
    req.log.error({ err }, "affiliate apply error");
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /api/affiliates/me — auth-gated, returns current user's affiliate info + stats
router.get("/affiliates/me", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  try {
    // Primary lookup: by userId
    let affiliate = await db
      .select()
      .from(affiliates)
      .where(eq(affiliates.userId, userId))
      .limit(1)
      .then(rows => rows[0] ?? null);

    // Fallback: auto-link by email (covers pre-linked applications and Dev Login)
    if (!affiliate) {
      let userEmail: string | null = null;

      const clerkAuth = getAuth(req);
      if (clerkAuth?.userId) {
        try {
          const client = clerkClient;
          const clerkUser = await client.users.getUser(clerkAuth.userId);
          userEmail = clerkUser.emailAddresses[0]?.emailAddress ?? null;
        } catch {
          // Non-fatal — continue without email lookup
        }
      } else {
        const sessionUser = (req.session as any)?.user;
        userEmail = sessionUser?.email ?? null;
      }

      if (userEmail) {
        const byEmail = await db
          .select()
          .from(affiliates)
          .where(eq(affiliates.email, userEmail))
          .limit(1)
          .then(rows => rows[0] ?? null);

        if (byEmail) {
          // Auto-link: record the userId so future lookups are fast
          await db
            .update(affiliates)
            .set({ userId })
            .where(sql`id = ${byEmail.id}`);
          affiliate = { ...byEmail, userId };
        }
      }
    }

    if (!affiliate) {
      res.status(404).json({ error: "No affiliate profile found" });
      return;
    }

    const clickResult = await db.execute(
      sql`SELECT COUNT(*)::int AS total FROM referral_clicks WHERE affiliate_id = ${affiliate.id}`
    );
    const clickCount = (clickResult.rows[0] as { total?: number })?.total ?? 0;

    const signups = await db
      .select()
      .from(referralCommissions)
      .where(eq(referralCommissions.affiliateId, affiliate.id));

    const signupCount = signups.filter(r => r.stripeInvoiceId === null).length;
    const activeSubscribers = new Set(
      signups.filter(r => r.stripeInvoiceId !== null).map(r => r.referredUserId)
    ).size;
    const totalEarned = signups.reduce((sum, r) => sum + parseFloat(r.commissionAmount as string), 0);

    // Monthly breakdown
    const monthlyMap = new Map<string, { revenue: number; commission: number; count: number }>();
    for (const r of signups.filter(r => r.stripeInvoiceId !== null)) {
      const date = r.billingPeriodStart || r.recordedAt;
      const key = date ? `${new Date(date).getFullYear()}-${String(new Date(date).getMonth() + 1).padStart(2, "0")}` : "Unknown";
      const prev = monthlyMap.get(key) || { revenue: 0, commission: 0, count: 0 };
      monthlyMap.set(key, {
        revenue: prev.revenue + parseFloat(r.revenueAmount as string),
        commission: prev.commission + parseFloat(r.commissionAmount as string),
        count: prev.count + 1,
      });
    }

    const monthlyBreakdown = Array.from(monthlyMap.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, data]) => ({ month, ...data }));

    const host = `${req.protocol}://${req.get("host")}`;
    const referralLink = `${host}?ref=${affiliate.referralCode}`;

    res.json({
      affiliate,
      referralLink,
      stats: {
        clicks: clickCount,
        signups: signupCount,
        activeSubscribers,
        totalEarned: totalEarned.toFixed(2),
        pendingPayout: totalEarned.toFixed(2),
      },
      monthlyBreakdown,
    });
  } catch (err) {
    req.log.error({ err }, "affiliates me error");
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /api/affiliates/attribute — auth-gated, record referral attribution after signup
// Called from the frontend immediately after Clerk signup if localStorage has a referral code
router.post("/affiliates/attribute", async (req: Request, res: Response) => {
  const userId = getAuthUserId(req);
  if (!userId) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }

  const { referralCode } = req.body as { referralCode?: string };
  if (!referralCode) {
    res.status(400).json({ error: "referralCode is required" });
    return;
  }

  try {
    // Idempotent: if already attributed, return ok
    const already = await db
      .select({ id: referralCommissions.id })
      .from(referralCommissions)
      .where(eq(referralCommissions.referredUserId, userId))
      .limit(1);

    if (already.length > 0) {
      res.json({ ok: true, alreadyAttributed: true });
      return;
    }

    const result = await recordSignupAttribution({ referredUserId: userId, referralCode });
    res.json({ ok: true, attributed: !!result });
  } catch (err) {
    req.log.error({ err }, "affiliate attribute error");
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /api/affiliates — admin only, all affiliates with stats
router.get("/affiliates", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  try {
    const all = await db.select().from(affiliates).orderBy(desc(affiliates.createdAt));

    const withStats = await Promise.all(all.map(async (affiliate) => {
      const clickResult = await db.execute(
        sql`SELECT COUNT(*)::int AS total FROM referral_clicks WHERE affiliate_id = ${affiliate.id}`
      );
      const clicks = (clickResult.rows[0] as { total?: number })?.total ?? 0;

      const commissions = await db
        .select()
        .from(referralCommissions)
        .where(eq(referralCommissions.affiliateId, affiliate.id));

      const signupCount = commissions.filter(r => r.stripeInvoiceId === null).length;
      const activeSubscribers = new Set(
        commissions.filter(r => r.stripeInvoiceId !== null).map(r => r.referredUserId)
      ).size;
      const totalEarned = commissions.reduce((sum, r) => sum + parseFloat(r.commissionAmount as string), 0);

      return {
        ...affiliate,
        clicks,
        signups: signupCount,
        activeSubscribers,
        totalEarned: totalEarned.toFixed(2),
      };
    }));

    res.json({ affiliates: withStats });
  } catch (err) {
    req.log.error({ err }, "affiliates list error");
    res.status(500).json({ error: "Internal error" });
  }
});

// PATCH /api/affiliates/:id — admin only, approve/reject
router.patch("/affiliates/:id", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !["approved", "rejected", "pending"].includes(status)) {
    res.status(400).json({ error: "status must be approved, rejected, or pending" });
    return;
  }

  try {
    const [updated] = await db
      .update(affiliates)
      .set({ status })
      .where(sql`id = ${id}`)
      .returning();

    if (!updated) {
      res.status(404).json({ error: "Affiliate not found" });
      return;
    }

    res.json({ ok: true, affiliate: updated });
  } catch (err) {
    req.log.error({ err }, "affiliates patch error");
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /api/affiliates/:id/commissions — admin only, paginated commission ledger
router.get("/affiliates/:id/commissions", async (req: Request, res: Response) => {
  if (!await isAdmin(req)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const { id } = req.params;
  const page = parseInt(req.query["page"] as string || "1", 10);
  const limit = parseInt(req.query["limit"] as string || "20", 10);
  const offset = (page - 1) * limit;

  try {
    const commissions = await db
      .select()
      .from(referralCommissions)
      .where(sql`affiliate_id = ${id}`)
      .orderBy(desc(referralCommissions.recordedAt))
      .limit(limit)
      .offset(offset);

    const countResult = await db.execute(
      sql`SELECT COUNT(*)::int AS total FROM referral_commissions WHERE affiliate_id = ${id}`
    );
    const total = (countResult.rows[0] as { total?: number })?.total ?? 0;

    res.json({
      commissions,
      total,
      page,
      limit,
    });
  } catch (err) {
    req.log.error({ err }, "affiliates commissions error");
    res.status(500).json({ error: "Internal error" });
  }
});

// Internal helper: record commission on Stripe invoice payment
export async function recordCommissionForInvoice(opts: {
  referredUserId: string;
  stripeInvoiceId: string;
  revenueAmount: number;
  billingPeriodStart?: Date;
  billingPeriodEnd?: Date;
}) {
  const commissions = await db
    .select()
    .from(referralCommissions)
    .where(eq(referralCommissions.referredUserId, opts.referredUserId))
    .limit(1);

  if (commissions.length === 0) return null;

  const affiliateId = commissions[0].affiliateId;

  const alreadyRecorded = await db
    .select({ id: referralCommissions.id })
    .from(referralCommissions)
    .where(eq(referralCommissions.stripeInvoiceId, opts.stripeInvoiceId))
    .limit(1);

  if (alreadyRecorded.length > 0) return null;

  const commissionAmount = opts.revenueAmount * COMMISSION_RATE;

  const [commission] = await db.insert(referralCommissions).values({
    affiliateId,
    referredUserId: opts.referredUserId,
    stripeInvoiceId: opts.stripeInvoiceId,
    revenueAmount: opts.revenueAmount.toFixed(2),
    commissionAmount: commissionAmount.toFixed(2),
    billingPeriodStart: opts.billingPeriodStart,
    billingPeriodEnd: opts.billingPeriodEnd,
  }).returning();

  return commission;
}

// Internal helper: record signup attribution (no money yet)
export async function recordSignupAttribution(opts: {
  referredUserId: string;
  referralCode: string;
}) {
  const [affiliate] = await db
    .select()
    .from(affiliates)
    .where(eq(affiliates.referralCode, opts.referralCode))
    .limit(1);

  if (!affiliate || affiliate.status !== "approved") return null;

  await db.insert(referralCommissions).values({
    affiliateId: affiliate.id,
    referredUserId: opts.referredUserId,
    stripeInvoiceId: null,
    revenueAmount: "0",
    commissionAmount: "0",
  });

  return affiliate;
}

export default router;
