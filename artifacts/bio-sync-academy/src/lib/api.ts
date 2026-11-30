import type { NclexQuestion, ExamAnswerResponse } from "../types/nclexQuestion";
import type { MaiaHistoryMessage } from "@workspace/api-zod/maia";
import type { MaiaSourceMode, MaiaStudyIntent } from "@workspace/api-zod/maia";

const BASE = "";

export interface NewsHeadline {
  title: string;
  description: string;
  url: string;
  imageUrl: string | null;
  source: string;
  publishedAt: string | null;
}

export interface NursingNewsResponse {
  headlines: NewsHeadline[];
  date: string;
  isStale: boolean;
}

export interface PathwayListResponse {
  pathways: Array<{
    id: string;
    title: string;
    description: string;
    category: string;
    difficulty: string;
    status: "official" | "ai-generated" | "community";
    moduleCount: number;
    lessonCount: number;
    createdAt?: string;
    sourceFiles?: string[];
  }>;
}

export type ModelOrderStatus = "paid" | "needs_review" | "in_production" | "shipped";

export type ModelInquiryStatus = "new" | "replied" | "closed";
export type ModelVersionId = "small-no-stand" | "life-size-no-stand" | "life-size-engraved-stand";
export type ModelInquiryInput = {
  type: "school_quote";
  submissionId: string;
  name: string;
  organization: string;
  role: string;
  email: string;
  phone?: string | null;
  modelVersion: ModelVersionId;
  quantity: number;
  neededBy?: string | null;
  purchaseDocument: "purchase_order" | "invoice" | "both" | "neither";
  taxExempt: "yes" | "no" | "not_sure";
  notes?: string;
  website: string;
} | {
  type: "different_model";
  submissionId: string;
  name: string;
  organization?: string;
  email: string;
  requestedAnatomy: string;
  teachingUse: string;
  quantity: number;
  notes?: string;
  website: string;
};

export interface AdminModelInquiry {
  id: string;
  type: "school_quote" | "different_model";
  fields: Record<string, unknown>;
  status: ModelInquiryStatus;
  notificationStatus: "pending" | "sent" | "failed" | "skipped";
  createdAt: string;
  updatedAt: string;
}

export interface AdminModelOrder {
  id: string;
  checkoutSessionId: string;
  paymentIntentId: string | null;
  modelFamily: string;
  variantId: string;
  variantName: string;
  paidAmount: number;
  shippingAmount: number;
  currency: string;
  livemode: boolean;
  test: boolean;
  customerName: string | null;
  customerEmail: string | null;
  shippingAddressLine1: string | null;
  shippingAddressLine2: string | null;
  shippingAddressCity: string | null;
  shippingAddressState: string | null;
  shippingAddressPostalCode: string | null;
  shippingAddressCountry: string | null;
  status: ModelOrderStatus;
  shippingReviewRequired: boolean;
  shippingReviewReason: string | null;
  trackingNumber: string | null;
  trackingNotificationAttemptedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MissedModelOrderSession {
  sessionId: string;
  variantId: string;
  variantName: string;
  paidAmount: number;
  shippingAmount: number;
  currency: string;
  createdAt: number;
}

export interface ModelCheckoutVerification {
  sessionId: string;
  variantId: "small-no-stand" | "life-size-no-stand" | "life-size-engraved-stand";
  variantName: string;
  amountSubtotal: number;
  shippingAmount: number;
  paidAmount: number;
  currency: string;
  orderRecorded: boolean;
  orderRecordAvailable: boolean;
  orderId: string | null;
  status: ModelOrderStatus | null;
  shippingReviewRequired: boolean;
  shippingReviewReason: string | null;
}

// Dev Login also issues a bearer token (in addition to a cookie session)
// because third-party cookies can be blocked outright by the browser when
// this app is embedded cross-origin (e.g. the Canvas iframe preview). The
// token is not subject to that restriction since it's just app state read
// from localStorage on the app's own origin.
const DEV_TOKEN_KEY = "bsa_dev_token";

function getDevToken(): string | null {
  try {
    return localStorage.getItem(DEV_TOKEN_KEY);
  } catch {
    return null;
  }
}

function setDevToken(token: string | null) {
  try {
    if (token) localStorage.setItem(DEV_TOKEN_KEY, token);
    else localStorage.removeItem(DEV_TOKEN_KEY);
  } catch {
    // ignore (e.g. storage disabled)
  }
}

function authHeaders(): Record<string, string> {
  // Real Clerk web sessions are cookie-based. The bearer header is reserved
  // for the development-only login used by cross-origin Canvas previews.
  const token = getDevToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Error thrown by apiFetch on non-2xx responses; exposes the HTTP status code. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

async function apiFetch(path: string, opts?: RequestInit) {
  const res = await fetch(BASE + path, {
    credentials: "include",
    ...opts,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...opts?.headers },
  });
  if (!res.ok) {
    const text = await res.text();
    let message = `Request failed (${res.status})`;
    try {
      const body = JSON.parse(text);
      if (typeof body?.error === "string") message = body.error;
      else if (typeof body?.message === "string") message = body.message;
    } catch {
      if (text) message = text;
    }
    throw new ApiError(res.status, message);
  }
  return res.json();
}

// Multipart upload — do NOT set Content-Type (browser sets it with boundary)
async function apiUpload(path: string, formData: FormData) {
  const res = await fetch(BASE + path, {
    method: "POST",
    credentials: "include",
    headers: { ...authHeaders() },
    body: formData,
  });
  if (!res.ok) {
    const text = await res.text();
    try {
      const json = JSON.parse(text);
      throw new Error(json.error || json.message || text);
    } catch (parseErr) {
      if (parseErr instanceof SyntaxError) throw new Error(text);
      throw parseErr;
    }
  }
  return res.json();
}

function uploadWithProgress(url: string, file: File, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => xhr.status >= 200 && xhr.status < 300
      ? resolve()
      : reject(new Error(`Storage upload failed (${xhr.status})`));
    xhr.onerror = () => reject(new Error("Storage upload failed. Please retry."));
    xhr.onabort = () => reject(new Error("Storage upload was cancelled."));
    xhr.send(file);
  });
}

export const api = {
  config: {
    features: () => apiFetch("/api/config/features") as Promise<{
      pathwaysPublic: boolean;
    }>,
  },
  auth: {
    me: () => apiFetch("/api/auth/me"),
    clearLocalSession: () => setDevToken(null),
    identityRecoveryReport: () =>
      apiFetch("/api/account-recovery/report", { method: "POST" }) as Promise<{
        reportId: string;
        report: {
          candidates: Array<{
            userId: string;
            rowCounts: Record<string, number>;
            linkedTo: string | null;
          }>;
          conflicts: Array<{ candidateUserId: string; table: string; count?: number; rule: string }>;
          safeToRecover: boolean;
        };
        confirmationRequired: boolean;
        confirmationPhrase: string | null;
      }>,
    identityRecoveryConfirm: (reportId: string, confirmation: string) =>
      apiFetch("/api/account-recovery/confirm", {
        method: "POST",
        body: JSON.stringify({ reportId, confirmation }),
      }),
    loginDev: async () => {
      const data = await apiFetch("/api/auth/login-dev", { method: "POST" });
      if (data?.token) setDevToken(data.token);
      return data;
    },
    logout: async () => {
      const data = await apiFetch("/api/auth/logout", { method: "POST" });
      setDevToken(null);
      return data;
    },
  },
  maia: {
    chat: (body: {
      message: string;
      history?: MaiaHistoryMessage[];
      studyMode?: boolean;
      sourceFileIds?: string[];
      excludedFileIds?: string[];
      prioritizeSyllabus?: boolean;
      sourceMode?: MaiaSourceMode;
      coachState?: {
        objective?: string;
        intent?: MaiaStudyIntent;
        examDate?: string | null;
        availableMinutes?: number | null;
        completedStepIds?: string[];
      };
      conversationId?: string;
      learningState?: Record<string, {
        revealed?: boolean;
        selectedOptionId?: string;
        submitted?: boolean;
        completed?: boolean;
        completedStepIds?: string[];
      }>;
    }, opts?: { signal?: AbortSignal }) =>
      fetch("/api/educator", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
        signal: opts?.signal,
      }),
    illustration: (body: {
      prompt: string;
      studyMode?: boolean;
      sourceFileIds?: string[];
      prioritizeSyllabus?: boolean;
    }, opts?: { signal?: AbortSignal }) =>
      fetch("/api/educator/illustration", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
        signal: opts?.signal,
      }),
    conversations: () => apiFetch("/api/conversations") as Promise<{
      conversations: Array<{
        id: string;
        title: string;
        createdAt: string;
        updatedAt: string;
        settings: {
          studyMode: boolean;
          sourceMode: MaiaSourceMode;
          excludedFileIds: string[];
          coach: any;
          learningState: Record<string, any>;
        };
      }>;
    }>,
    conversation: (id: string) => apiFetch(`/api/conversations/${encodeURIComponent(id)}`) as Promise<{
      conversation: {
        id: string;
        title: string;
        createdAt: string;
        updatedAt: string;
        settings: {
          studyMode: boolean;
          sourceMode: MaiaSourceMode;
          excludedFileIds: string[];
          coach: any;
          learningState: Record<string, any>;
        };
      };
      messages: Array<{
        id: string;
        role: "user" | "assistant";
        content: string;
        createdAt: string;
        studyMode?: boolean;
        blocks?: any[];
        citations?: any[];
        coach?: any;
      }>;
    }>,
    createConversation: (settings?: unknown) => apiFetch("/api/conversations", {
      method: "POST",
      body: JSON.stringify({ settings }),
    }) as Promise<{ conversation: any }>,
    renameConversation: (id: string, title: string) => apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify({ title }),
    }) as Promise<{ conversation: any }>,
    updateConversationSettings: (id: string, settings: unknown) => apiFetch(`/api/conversations/${encodeURIComponent(id)}/settings`, {
      method: "PATCH",
      body: JSON.stringify({ settings }),
    }) as Promise<{ conversation: any }>,
    deleteConversation: (id: string) => apiFetch(`/api/conversations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }) as Promise<{ ok: boolean }>,
  },
  news: {
    nursing: () => apiFetch("/api/news/nursing") as Promise<NursingNewsResponse>,
    summarize: (body: { url: string }, opts?: { signal?: AbortSignal }) =>
      fetch("/api/news/nursing/summarize", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify(body),
        signal: opts?.signal,
      }),
  },
  nclex: {
    stats: () => apiFetch("/api/nclex/bank-stats"),
    question: (body: {
      categories?: string[];
      types?: string[];
      difficulty?: string;
      exclude?: string[];
      newOnly?: boolean;
      generatedOnly?: boolean;
      onlyIds?: string[];
    }) => apiFetch("/api/nclex/bank-question", { method: "POST", body: JSON.stringify(body) }),
    generated: (params?: { limit?: number; offset?: number }) => {
      const search = new URLSearchParams();
      if (params?.limit != null) search.set("limit", String(params.limit));
      if (params?.offset != null) search.set("offset", String(params.offset));
      const query = search.toString();
      return apiFetch(`/api/nclex/generated${query ? `?${query}` : ""}`) as Promise<{
        questions: Array<NclexQuestion & { createdAt: string }>;
        limit: number;
        offset: number;
        hasMore: boolean;
      }>;
    },
    rateQuestion: (questionId: string, rating: "up" | "down") =>
      apiFetch("/api/nclex/rate-question", {
        method: "POST",
        body: JSON.stringify({ questionId, rating }),
      }),
    gradeAnswer: (questionId: string, answer: unknown) =>
      apiFetch("/api/nclex/grade-answer", {
        method: "POST",
        body: JSON.stringify({ questionId, answer }),
      }) as Promise<{
        correct: boolean;
        correctAnswer?: unknown;
        subResults?: { correct: boolean; correctAnswer?: unknown }[];
        /** Returned for med_math questions only */
        unit?: string | null;
        /** Returned for med_math questions only — full worked steps including calculation/result */
        steps?: Array<{ label: string; description: string; calculation: string; result: string }>;
      }>,
    generate: (body: {
      types?: string[];
      difficulty?: string;
      category?: string;
      topic?: string;
      count?: number;
    }) =>
      apiFetch("/api/nclex/generate", { method: "POST", body: JSON.stringify(body) }) as Promise<{
        questions: any[];
        added: number;
        usage: { creditsUsed: number; freeBalance: number; paidBalance: number; total: number };
      }>,
    generateFromFile: (body: {
      fileIds: string[];
      types?: string[];
      difficulty?: string;
      category?: string;
      topic?: string;
      count?: number;
    }) =>
      apiFetch("/api/nclex/generate/from-file", {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<{ generationId: string; status: string }>,
    generateStatus: (generationId: string) =>
      apiFetch(`/api/nclex/generate/${generationId}/status`) as Promise<{
        generationId: string;
        status: "queued" | "extracting_text" | "generating" | "ready" | "error";
        progress: number;
        addedCount: number;
        addedQuestionIds?: string[];
        updatedAt: string;
        error?: string;
      }>,
    fileCounts: () =>
      apiFetch("/api/nclex/generated/file-counts") as Promise<{ counts: Record<string, number> }>,
    breakdown: (questionId: string) =>
      apiFetch("/api/nclex/breakdown", {
        method: "POST",
        body: JSON.stringify({ questionId }),
      }) as Promise<{ breakdown: any; usage: { creditsUsed: number; freeBalance: number; paidBalance: number; total: number } }>,
    examStart: (body: { categories?: string[]; types?: string[]; endless?: boolean }) =>
      apiFetch("/api/nclex/exam/start", {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<{
        sessionId: string;
        question: NclexQuestion;
        questionNumber: number;
        timeLimitMs: number;
        maxQuestions: number;
        minQuestions: number;
        endless: boolean;
      }>,
    examAnswer: (sessionId: string, body: { correct: boolean; questionId: string }) =>
      apiFetch(`/api/nclex/exam/${sessionId}/answer`, {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<ExamAnswerResponse>,
  },
  drugs: {
    list: (q?: string) => apiFetch(`/api/drugs${q ? "?q=" + encodeURIComponent(q) : ""}`),
    get: (id: string) => apiFetch(`/api/drugs/${id}`),
  },
  clinical: {
    calculators: () => apiFetch("/api/calculators"),
    calculate: (body: any) =>
      apiFetch("/api/calculate", { method: "POST", body: JSON.stringify(body) }),
  },
  procedures: {
    categories: () => apiFetch("/api/procedures"),
    category: (cat: string) => apiFetch(`/api/procedures/${cat}`),
  },
  community: {
    threads: () => apiFetch("/api/community/threads"),
    thread: (id: string) => apiFetch(`/api/community/threads/${id}`),
    createThread: (body: any) =>
      apiFetch("/api/community/threads", { method: "POST", body: JSON.stringify(body) }),
    addComment: (id: string, body: any) =>
      apiFetch(`/api/community/threads/${id}/comments`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
    vote: (id: string, dir: "up" | "down") =>
      apiFetch(`/api/community/threads/${id}/vote`, {
        method: "POST",
        body: JSON.stringify({ direction: dir }),
      }),
  },
  files: {
    list: (params?: { q?: string; status?: string; type?: string; sort?: string }) => {
      const search = new URLSearchParams();
      if (params?.q) search.set("q", params.q);
      if (params?.status) search.set("status", params.status);
      if (params?.type) search.set("type", params.type);
      if (params?.sort) search.set("sort", params.sort);
      const suffix = search.toString() ? `?${search}` : "";
      return apiFetch(`/api/files${suffix}`);
    },
    upload: (files: File[]) => {
      const fd = new FormData();
      files.forEach(f => fd.append("files", f));
      return apiUpload("/api/files", fd);
    },
    uploadDirect: async (files: File[], onProgress?: (file: File, percent: number) => void) => {
      const uploaded = [];
      for (const file of files) {
        const requested = await apiFetch("/api/files/upload-url", {
          method: "POST",
          body: JSON.stringify({
            name: file.name,
            size: file.size,
            contentType: file.type || "application/octet-stream",
          }),
        }) as { uploadURL: string; objectPath: string };
        await uploadWithProgress(requested.uploadURL, file, (percent) => onProgress?.(file, percent));
        uploaded.push(await apiFetch("/api/files/finalize", {
          method: "POST",
          body: JSON.stringify({
            objectPath: requested.objectPath,
            name: file.name,
            size: file.size,
            contentType: file.type || "application/octet-stream",
          }),
        }));
      }
      return { files: uploaded.map((result: any) => result.file).filter(Boolean) };
    },
    retry: (id: string) => apiFetch(`/api/files/${id}/retry`, { method: "POST" }),
    search: (body: {
      query?: string;
      fileIds?: string[];
      excludedFileIds?: string[];
      prioritizeSyllabus?: boolean;
      limit?: number;
    }) => apiFetch("/api/files/search", { method: "POST", body: JSON.stringify(body) }),
    dependencies: (id: string) => apiFetch(`/api/files/${id}/dependencies`) as Promise<{
      pathways: Array<{ id: string; title: string }>;
      questions: string[];
    }>,
    rename: (id: string, name: string) => apiFetch(`/api/files/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    }),
    download: (id: string) => `${BASE}/api/files/${encodeURIComponent(id)}/download`,
    delete: (id: string, body?: {
      dependentAction?: "keep" | "remove";
      pathwayIds?: string[];
      questionIds?: string[];
    }) => apiFetch(`/api/files/${id}`, {
      method: "DELETE",
      body: JSON.stringify(body ?? { dependentAction: "keep" }),
    }),
    deleteMany: (fileIds: string[], body?: {
      dependentAction?: "keep" | "remove";
      pathwayIds?: string[];
      questionIds?: string[];
    }) => apiFetch("/api/files", {
      method: "DELETE",
      body: JSON.stringify({ fileIds, ...(body ?? { dependentAction: "keep" }) }),
    }),
  },
  generation: {
    createPathway: (body: { fileIds?: string[]; prompt?: string; title?: string; subject?: string; targetPathwayId?: string; generateExtraPractice?: boolean }) =>
      apiFetch("/api/generation/pathway", { method: "POST", body: JSON.stringify(body) }),
    status: (id: string) => apiFetch(`/api/generation/${id}/status`),
    result: (id: string) => apiFetch(`/api/generation/${id}/result`),
  },
  pathways: {
    list: () => apiFetch("/api/pathways") as Promise<PathwayListResponse>,
    get: (id: string) => apiFetch(`/api/pathways/${id}`),
    delete: (id: string) => apiFetch(`/api/pathways/${id}`, { method: "DELETE" }),
    share: (id: string) => apiFetch(`/api/pathways/${id}/share`, { method: "POST" }) as Promise<{ shareToken: string }>,
    getShared: (token: string) => apiFetch(`/api/pathways/shared/${token}`),
    saveShared: (token: string) =>
      apiFetch(`/api/pathways/shared/${token}/save`, { method: "POST" }) as Promise<{ pathwayId: string; alreadyOwned?: boolean }>,
    submitPathwayForReview: (id: string) =>
      apiFetch(`/api/pathways/${id}/submit`, { method: "POST" }) as Promise<{
        pathway: { id: string; status: "pending" | "community" };
        autoApproved: boolean;
      }>,
    progress: (id: string) => apiFetch(`/api/pathways/${id}/progress`),
    communityStats: () => apiFetch("/api/pathways/community-stats") as Promise<{
      stats: Record<string, { total: number; correctRate: number; label: string }>;
    }>,
    updateProgress: (pathwayId: string, stepId: string, body: { correct?: boolean }) =>
      apiFetch(`/api/pathways/${pathwayId}/progress/${stepId}`, {
        method: "POST",
        body: JSON.stringify(body),
      }),
  },
  review: {
    due: () => apiFetch("/api/review/due"),
    summary: () => apiFetch("/api/review/summary"),
    grade: (body: {
      kind: "flashcard" | "question" | "fill_blank" | "true_false";
      refId: string; grade: "again" | "hard" | "good" | "easy";
      front?: string; back?: string; question?: string; options?: string[]; correct?: number;
      explanation?: string; sourceLabel?: string;
    }) => apiFetch("/api/review/grade", { method: "POST", body: JSON.stringify(body) }),
  },
  extraPractice: {
    listAll: () => apiFetch("/api/extra-practice"),
    listForPathway: (pathwayId: string) => apiFetch(`/api/extra-practice/${pathwayId}`),
    generate: (pathwayId: string) =>
      apiFetch("/api/extra-practice/generate", { method: "POST", body: JSON.stringify({ pathwayId }) }),
  },
  credits: {
    balance: () => apiFetch("/api/credits/balance"),
    transactions: (limit = 20, offset = 0) =>
      apiFetch(`/api/credits/transactions?limit=${limit}&offset=${offset}`),
    transfer: (recipient: string, amount: number) => {
      const isEmail = recipient.includes("@");
      return apiFetch("/api/credits/transfer", {
        method: "POST",
        body: JSON.stringify(
          isEmail
            ? { recipientEmail: recipient, amount }
            : { recipientUsername: recipient, amount }
        ),
      });
    },
    consume: (reason: string) =>
      apiFetch("/api/credits/consume", {
        method: "POST",
        body: JSON.stringify({ reason }),
      }) as Promise<{ ok: boolean; alreadyOwned?: boolean; newFreeBalance?: number; newPaidBalance?: number }>,
    entitlement: (feature: string) =>
      apiFetch(`/api/credits/entitlement/${encodeURIComponent(feature)}`) as Promise<{ owned: boolean }>,
    rationale: (feature: string) =>
      apiFetch(`/api/credits/rationale/${encodeURIComponent(feature)}`) as Promise<{ rationale: string }>,
  },
  pricing: {
    tiers: () => apiFetch("/api/pricing"),
  },
  stripe: {
    plans: () => apiFetch("/api/stripe/plans"),
    confirmCheckout: (sessionId: string, signal?: AbortSignal) =>
      apiFetch("/api/stripe/confirm-checkout", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
        signal,
      }) as Promise<{ plan: string | null; creditsGranted: number; alreadyActivated: boolean }>,
    checkout: (priceId: string, billingInterval: "monthly" | "semester" = "monthly") =>
      apiFetch("/api/stripe/checkout", {
        method: "POST",
        body: JSON.stringify({ priceId, billingInterval }),
      }),
    portal: () =>
      apiFetch("/api/stripe/portal", { method: "POST" }),
    subscription: () => apiFetch("/api/stripe/subscription"),
  },
  models: {
    // Handwritten because Orval codegen is blocked by the js-yaml default-export
    // incompatibility. Keep this narrow method aligned with ModelCheckoutInput.
    getConfig: () =>
      apiFetch("/api/models/config") as Promise<{
        catalogVersion: string;
        shippingPolicyText: string;
        variants: Array<{
          id: "small-no-stand" | "life-size-no-stand" | "life-size-engraved-stand";
          name: string;
          unitAmount: number;
        }>;
      }>,
    checkout: (variantId: "small-no-stand" | "life-size-no-stand" | "life-size-engraved-stand", catalogVersion: string) =>
      apiFetch("/api/models/checkout", {
        method: "POST",
        body: JSON.stringify({ variantId, catalogVersion }),
      }) as Promise<{ url: string }>,
    verifyCheckout: (sessionId: string) =>
      apiFetch(`/api/models/checkout-session?session_id=${encodeURIComponent(sessionId)}`) as Promise<ModelCheckoutVerification>,
    createInquiry: (input: ModelInquiryInput) =>
      apiFetch("/api/models/inquiries", { method: "POST", body: JSON.stringify(input) }) as Promise<{ message: string }>,
  },
  admin: {
    modelInquiries: () =>
      apiFetch("/api/admin/model-inquiries") as Promise<{ inquiries: AdminModelInquiry[] }>,
    updateModelInquiry: (id: string, status: ModelInquiryStatus) =>
      apiFetch(`/api/admin/model-inquiries/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      }) as Promise<{ inquiry: AdminModelInquiry }>,
    modelOrders: () =>
      apiFetch("/api/admin/model-orders") as Promise<{ orders: AdminModelOrder[] }>,
    missedModelOrders: () =>
      apiFetch("/api/admin/model-orders/missed") as Promise<{ sessions: MissedModelOrderSession[] }>,
    importModelOrder: (sessionId: string) =>
      apiFetch("/api/admin/model-orders/import", {
        method: "POST",
        body: JSON.stringify({ sessionId }),
      }) as Promise<{ order: AdminModelOrder; created: boolean }>,
    updateModelOrder: (id: string, updates: Pick<AdminModelOrder, "status" | "trackingNumber">) =>
      apiFetch(`/api/admin/model-orders/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(updates),
      }) as Promise<{ order: AdminModelOrder }>,
    stats: () => apiFetch("/api/admin/stats") as Promise<AdminStats>,
    analytics: (window?: "7d" | "30d" | "all") =>
      apiFetch(`/api/admin/analytics${window ? `?window=${window}` : ""}`) as Promise<AdminAnalytics>,
    users: () => apiFetch("/api/admin/users") as Promise<{
      users: Array<{
        id: string;
        email: string | null;
        plan: string;
        verified: boolean;
        createdAt: string | null;
        subscriptionId: string | null;
      }>;
      total: number;
      returned: number;
      limit: number;
      isCapped: boolean;
      sync?: AdminDirectorySync;
    }>,
    userActivity: () =>
      apiFetch("/api/admin/user-activity") as Promise<{
        users: AdminUserActivity[];
        total: number;
        returned: number;
        limit: number;
        isCapped: boolean;
        sync?: AdminDirectorySync;
      }>,
    userActivityTimeline: (userId: string) =>
      apiFetch(`/api/admin/user-activity/${encodeURIComponent(userId)}`) as Promise<{
        events: AdminActivityEvent[];
      }>,
    pathwaysList: () => apiFetch("/api/admin/pathways-list") as Promise<{ pathways: any[] }>,
    addStone: (pathwayId: string, moduleId: string, body: any) =>
      apiFetch(`/api/admin/pathways/${pathwayId}/modules/${moduleId}/stones`, {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<{ ok: boolean; step: any }>,
    updateStone: (stepId: string, body: any) =>
      apiFetch(`/api/admin/stones/${stepId}`, { method: "PUT", body: JSON.stringify(body) }),
    deleteStone: (stepId: string) =>
      apiFetch(`/api/admin/stones/${stepId}`, { method: "DELETE" }),
    syncUserPlan: (email: string) =>
      apiFetch("/api/admin/sync-user-plan", {
        method: "POST",
        body: JSON.stringify({ email }),
      }) as Promise<{ userId: string; email: string; plan: string; subscriptionId: string; creditsGranted?: number }>,
    clerkSyncFailures: () =>
      apiFetch("/api/admin/clerk-sync-failures") as Promise<{
        failures: Array<{
          id: string;
          email: string | null;
          stripeSubscriptionId: string | null;
          clerkSyncFailedAt: string | null;
        }>;
        total: number;
      }>,
    fixClerkSyncFailure: (userId: string) =>
      apiFetch("/api/admin/fix-clerk-sync-failure", {
        method: "POST",
        body: JSON.stringify({ userId }),
      }) as Promise<{ userId: string; email: string | null; plan: string }>,
    settings: {
      get: () => apiFetch("/api/admin/settings") as Promise<Record<string, boolean>>,
      patch: (updates: Record<string, boolean>) =>
        apiFetch("/api/admin/settings", { method: "PATCH", body: JSON.stringify(updates) }) as Promise<Record<string, boolean>>,
    },
    aiUsage: {
      get: (days: 7 | 30 | 90, includeInternal = false) =>
        apiFetch(`/api/admin/ai-usage?days=${days}&includeInternal=${includeInternal}`) as Promise<{
          days: number;
          includeInternal: boolean;
          rows: Array<{
            creditAction: string;
            provider: string;
            model: string;
            calls: number;
            failedCalls: number;
            estimatedCalls: number;
            inputTokens: number;
            outputTokens: number;
            imageCount: number;
            averageLatencyMs: number | null;
            estimatedCostUsd: string | null;
          }>;
        }>,
    },
    content: {
      list: () =>
        apiFetch("/api/admin/content") as Promise<{ pathways: AdminContentQueueItem[]; total: number }>,
      action: (id: string, action: "approve" | "reject") =>
        apiFetch(`/api/admin/content/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ action }),
        }) as Promise<{ pathway: { id: string; status: "ai-generated" | "community" } }>,
    },
    getAdminContentQueue: () =>
      apiFetch("/api/admin/content") as Promise<{ pathways: AdminContentQueueItem[]; total: number }>,
    reviewAdminContent: (id: string, action: "approve" | "reject") =>
      apiFetch(`/api/admin/content/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      }) as Promise<{ pathway: { id: string; status: "ai-generated" | "community" } }>,
    setUserVerified: (id: string, verified: boolean) =>
      apiFetch(`/api/admin/users/${encodeURIComponent(id)}/verify`, {
        method: "PATCH",
        body: JSON.stringify({ verified }),
      }) as Promise<{ user: { id: string; email: string | null; verified: boolean; createdAt: string | null } }>,
  },
  affiliates: {
    apply: (body: {
      name: string; email: string; socialHandle: string;
      platform: string; audienceSize: number; niche: string;
    }) => apiFetch("/api/affiliates/apply", { method: "POST", body: JSON.stringify(body) }),
    me: () => apiFetch("/api/affiliates/me"),
    attribute: (referralCode: string) =>
      apiFetch("/api/affiliates/attribute", { method: "POST", body: JSON.stringify({ referralCode }) }),
    list: () => apiFetch("/api/affiliates"),
    updateStatus: (id: string, status: "approved" | "rejected" | "pending") =>
      apiFetch(`/api/affiliates/${id}`, { method: "PATCH", body: JSON.stringify({ status }) }),
    commissions: (id: string, page = 1) =>
      apiFetch(`/api/affiliates/${id}/commissions?page=${page}`),
  },
  referral: {
    track: (ref: string) => apiFetch(`/api/referral/track?ref=${encodeURIComponent(ref)}`),
  },
  drugFacts: {
    get: (drugId: string) =>
      apiFetch(`/api/drug-facts/${encodeURIComponent(drugId)}`) as Promise<{
        cards: DrugFactCard[];
        thinData: boolean;
        cached: boolean;
      }>,
    generateAiOnly: (drugName: string) =>
      apiFetch("/api/drug-facts/generate-ai-only", {
        method: "POST",
        body: JSON.stringify({ drugName }),
      }) as Promise<{
        cards: DrugFactCard[];
        aiOnly: boolean;
        cached: boolean;
        disclaimer: boolean;
      }>,
    smartSession: () =>
      apiFetch("/api/drug-facts/smart-session") as Promise<{
        cards: DrugFactCard[];
        source: "srs" | "nclex_top50";
        seedDrugs?: string[];
      }>,
  },
  dashboard: {
    miniQuiz: () =>
      apiFetch("/api/dashboard/mini-quiz") as Promise<{
        date: string;
        questions: Array<{
          id: string;
          type: string;
          category: string;
          difficulty: string;
          stem: string;
          options: string[];
          rationale?: string;
        }>;
      }>,
    saveScore: (body: { score: number; total: number; date: string }) =>
      apiFetch("/api/dashboard/mini-quiz/score", {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<{ ok: boolean; date: string; score: number; total: number }>,
    quizHistory: () =>
      apiFetch("/api/dashboard/mini-quiz/history") as Promise<{
        scores: Array<{ date: string; score: number; total: number }>;
        avg7: number | null;
      }>,
    stats: () => apiFetch("/api/dashboard/stats") as Promise<{ totalReviewed: number }>,
  },
  library: {
    list: () =>
      apiFetch("/api/library") as Promise<{
        items: Array<{ id: string; kind: string; title: string; content: string; savedAt: string }>;
      }>,
    save: (body: { kind: string; title: string; content: string }) =>
      apiFetch("/api/library/save", {
        method: "POST",
        body: JSON.stringify(body),
      }) as Promise<{ item: { id: string; kind: string; title: string; content: string; savedAt: string } }>,
    remove: (id: string) =>
      apiFetch(`/api/library/${id}`, { method: "DELETE" }) as Promise<{ ok: boolean }>,
  },
  medMath: {
    progress: () => apiFetch("/api/med-math/progress"),
    problem: (queryString: string) =>
      apiFetch(`/api/med-math/problem?${queryString}`),
    attempt: (body: {
      problemId: string;
      answerGiven: string | number;
      timeTakenMs?: number;
    }) =>
      apiFetch("/api/med-math/attempt", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    gradePathwayStep: (pathwayId: string, stepId: string, answerGiven: string | number) =>
      apiFetch(`/api/pathways/${pathwayId}/grade-med-math/${stepId}`, {
        method: "POST",
        body: JSON.stringify({ answerGiven }),
      }) as Promise<{
        correct: boolean;
        correctAnswer: number;
        unit: string | null;
        steps: Array<{ label: string; description: string; calculation: string; result: string }>;
      }>,
  },
};

export interface AdminUserActivity {
  id: string;
  email: string | null;
  plan: string;
  lastActive: string | null;
  pathwaySteps: number;
  medMathAttempts: number;
  quizScores: number;
  filesUploaded: number;
  creditsUsed: number;
}

export interface AdminActivityEvent {
  type: "pathway_step" | "med_math" | "mini_quiz" | "nclex_generation" | "file_upload" | "credit_spend";
  timestamp: string | null;
  label: string;
  detail: string | null;
}

export interface AdminContentQueueItem {
  id: string;
  title: string;
  description: string;
  category: string | null;
  difficulty: string | null;
  status: "pending";
  ownerEmail: string | null;
  createdAt: string | null;
}

export interface AdminStats {
  totalUsers: number;
  paidUsers: number;
  activeToday: number;
  nclexQuestionsGenerated: number;
  maiaConversations: number;
  pathwaysCreated: number;
  communityPosts: AdminMetric<number>;
  revenue: AdminMetric<number>;
  directorySync?: AdminDirectorySync;
}

export interface AdminUnavailableMetric {
  available: false;
  value: null;
  reason: string;
}

export type AdminMetric<T> =
  | { available: true; value: T; source: string }
  | AdminUnavailableMetric;

export interface AdminDirectorySync {
  status: "pending" | "ready" | "degraded";
  message: string | null;
  failedUsers: number;
  lastRunAt: string | null;
}

export interface AdminFeatureStats {
  total: number;
  /** null when the source table has no user column (e.g. MAIA messages). */
  uniqueUsers: number | null;
  last7Days: number;
  last30Days: number;
  dailyBuckets: Array<{ date: string; count: number }>;
  accuracy?: number;
  /** MAIA only: distinct conversations (messages carry no user id). */
  uniqueConversations?: number;
  breakdown?: Array<{ action: string; count: number; uniqueUsers: number }>;
}

export interface AdminAnalytics {
  features: {
    maiaChat: AdminFeatureStats;
    pathwayProgress: AdminFeatureStats;
    srsReviews: AdminFeatureStats;
    medMath: AdminFeatureStats;
    quizPractice: AdminFeatureStats;
    nclexGeneration: AdminFeatureStats;
    fileUploads: AdminFeatureStats;
    miniQuiz: AdminFeatureStats;
    creditUsage: AdminFeatureStats;
  };
}

/** Convenience wrapper matching the task-spec name. */
export const getAdminAnalytics = (window?: "7d" | "30d" | "all") => api.admin.analytics(window);

export interface DrugFactCard {
  id: string;
  drugId: string;
  drugName: string;
  drugClass: string;
  factType: "mechanism" | "side_effects" | "nursing" | "safety" | "recognition";
  front: string;
  back: string;
  quizOptions?: Array<{ key: string; text: string }>;
  quizCorrect?: string;
  source: "fda_ai" | "ai_only";
}
