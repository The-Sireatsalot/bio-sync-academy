import PageMeta from "../components/PageMeta";
import { useState, useRef, useCallback, useEffect } from "react";
import {
  Upload, FileText, Image, Trash2, Sparkles, AlertCircle,
  CheckCircle2, Clock, HardDrive, X, Loader2, ChevronRight,
  FileSearch, Play, ArrowRight, Brain, Download, Pencil, Search,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { toast } from "sonner";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useMaiaPageContext } from "../contexts/MaiaContext";

// ─── Types ────────────────────────────────────────────────────────────────────

interface StoredFile {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  createdAt: string;
  charCount: number;
  status: "ready" | "error";
  ingestionStatus?: "processing" | "ready" | "partially_readable" | "failed";
  ingestionProgress?: number;
  ingestionError?: string | null;
  ingestionAttempt?: number;
}

interface ActiveGen {
  id: string;
  title: string;
  status: string;
  progress: number;
  pathwayId?: string;
  error?: string;
}

interface ActiveNclexGen {
  id: string;
  title: string;
  status: "queued" | "extracting_text" | "generating" | "ready" | "error";
  progress: number;
  addedCount: number;
  error?: string;
}

const NCLEX_STATUS_LABELS: Record<string, string> = {
  queued: "Queued…",
  extracting_text: "Extracting text…",
  generating: "MAIA is writing NCLEX questions…",
  ready: "Questions ready!",
  error: "Generation failed",
};

const NCLEX_TYPE_OPTIONS = [
  { value: "", label: "Any type" },
  { value: "multiple-choice", label: "Multiple Choice" },
  { value: "select-all", label: "Select All That Apply" },
  { value: "bow-tie", label: "Bow-Tie" },
  { value: "cloze", label: "Cloze" },
  { value: "drag-drop", label: "Drag & Drop" },
  { value: "trend", label: "Trend" },
];

const NCLEX_DIFFICULTY_OPTIONS = ["", "easy", "medium", "hard"];

const ALL_FEATURES_UNLOCKED = true;

const SLOT_LIMITS: Record<string, number> = {
  free: 3, pro: 20, pro_plus: 100, max: -1,
};

const ACCEPT_TYPES = ".pdf,.docx,.doc,.pptx,.ppt,.csv,.rtf,.epub,.txt,.png,.jpg,.jpeg,.webp";
const STATUS_LABELS: Record<string, string> = {
  queued: "Queued…",
  extracting_text: "Extracting text…",
  analyzing_structure: "Analyzing structure…",
  building_lessons: "MAIA is building your lessons…",
  generating_quizzes: "Finalizing quizzes…",
  ready: "Pathway ready!",
  error: "Generation failed",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function formatBytes(bytes: number) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function notifyLibraryChanged() {
  window.dispatchEvent(new Event("biosync-files-changed"));
}

function FileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith("image/")) return <Image className="w-5 h-5 text-blue-400" />;
  return <FileText className="w-5 h-5 text-[#D1A84B]" />;
}

// ─── Inline generation progress card ─────────────────────────────────────────

function GenerationProgressCard({
  gen,
  onDismiss,
  onOpen,
}: {
  gen: ActiveGen;
  onDismiss: () => void;
  onOpen: (id: string) => void;
}) {
  const isDone = gen.status === "ready";
  const isError = gen.status === "error" || !!gen.error;

  return (
    <div>
      <div className="flex items-start gap-3">
        {/* Icon */}
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          isDone ? "bg-green-500/10" : isError ? "bg-red-500/10" : "bg-purple-600/10"
        }`}>
          {isDone
            ? <CheckCircle2 className="w-5 h-5 text-green-400" />
            : isError
            ? <AlertCircle className="w-5 h-5 text-red-400" />
            : <Sparkles className="w-5 h-5 text-purple-400 animate-pulse" />}
        </div>

        {/* Body */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-white font-semibold text-sm truncate">{gen.title}</p>
            {(isDone || isError) && (
              <button
                onClick={onDismiss}
                className="text-[#8A9BB0] hover:text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className={`text-xs mb-3 ${
            isDone ? "text-green-400" : isError ? "text-red-400" : "text-[#8A9BB0]"
          }`}>
            {isError ? (gen.error || "Something went wrong. Try generating again.") : STATUS_LABELS[gen.status] || "Working…"}
          </p>

          {!isDone && !isError && (
            <>
              <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden mb-1.5">
                <div
                  className="h-full bg-gradient-to-r from-purple-600 to-purple-400 rounded-full transition-all duration-700"
                  style={{ width: `${gen.progress}%` }}
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#4A5568] text-xs flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" /> This takes about 20–40 seconds
                </span>
                <span className="text-[#8A9BB0] text-xs">{gen.progress}%</span>
              </div>
            </>
          )}

          {isDone && gen.pathwayId && (
            <button
              onClick={() => onOpen(gen.pathwayId!)}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/15 text-sm font-medium transition-colors mt-1"
            >
              Open Pathway <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function NclexGenerationCard({
  gen,
  onDismiss,
  onOpen,
}: {
  gen: ActiveNclexGen;
  onDismiss: () => void;
  onOpen: () => void;
}) {
  const isDone = gen.status === "ready";
  const isError = gen.status === "error" || !!gen.error;

  return (
    <div>
      <div className="flex items-start gap-3">
        <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
          isDone ? "bg-green-500/10" : isError ? "bg-red-500/10" : "bg-[#D1A84B]/10"
        }`}>
          {isDone
            ? <CheckCircle2 className="w-5 h-5 text-green-400" />
            : isError
            ? <AlertCircle className="w-5 h-5 text-red-400" />
            : <Brain className="w-5 h-5 text-[#D1A84B] animate-pulse" />}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <p className="text-white font-semibold text-sm truncate">{gen.title}</p>
            {(isDone || isError) && (
              <button onClick={onDismiss} className="text-[#8A9BB0] hover:text-white transition-colors shrink-0">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className={`text-xs mb-3 ${isDone ? "text-green-400" : isError ? "text-red-400" : "text-[#8A9BB0]"}`}>
            {isError
              ? (gen.error || "Something went wrong. Try generating again.")
              : isDone
              ? `${gen.addedCount} question${gen.addedCount === 1 ? "" : "s"} added to your NCLEX bank!`
              : (NCLEX_STATUS_LABELS[gen.status] || "MAIA is writing NCLEX questions from your document…")}
          </p>

          {!isDone && !isError && (
            <div className="h-2 bg-[#1B2331] rounded-full overflow-hidden mb-1.5">
              <div
                className="h-full bg-gradient-to-r from-[#D1A84B] to-yellow-400 rounded-full transition-all duration-700"
                style={{ width: `${gen.progress}%` }}
              />
            </div>
          )}

          {isDone && (
            <button
              onClick={onOpen}
              className="flex items-center gap-2 px-4 py-2 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/15 text-sm font-medium transition-colors mt-1"
            >
              Practice Now <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function FilesPage() {
  const { user, isAuthenticated, login } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [isDragging, setIsDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [sort, setSort] = useState("createdAt");
  const [deleteTarget, setDeleteTarget] = useState<string[] | null>(null);
  const [deleteDependencies, setDeleteDependencies] = useState<{
    pathways: Array<{ id: string; title: string }>;
    questions: string[];
  }>({ pathways: [], questions: [] });
  const [removePathways, setRemovePathways] = useState<Set<string>>(new Set());
  const [removeQuestions, setRemoveQuestions] = useState<Set<string>>(new Set());
  const [activeGen, setActiveGen] = useState<ActiveGen | null>(null);
  const [activeNclexGen, setActiveNclexGen] = useState<ActiveNclexGen | null>(null);
  const [generateExtraPractice, setGenerateExtraPractice] = useState(false);
  const [nclexType, setNclexType] = useState("");
  const [nclexDifficulty, setNclexDifficulty] = useState("");
  const [nclexTopic, setNclexTopic] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const plan = user?.plan || "free";
  const slotLimit = ALL_FEATURES_UNLOCKED ? -1 : (SLOT_LIMITS[plan] ?? 3);

  // ── Load files ──────────────────────────────────────────────────────────────
  const { data, isLoading: filesLoading } = useQuery<{ files: StoredFile[] }>({
    queryKey: ["files", search, statusFilter, typeFilter, sort],
    queryFn: () => api.files.list({ q: search, status: statusFilter, type: typeFilter, sort }),
    enabled: isAuthenticated,
    staleTime: 2_000,
    refetchInterval: (query) => query.state.data?.files?.some((file: StoredFile) => file.ingestionStatus === "processing") ? 2_000 : false,
  });
  const files = data?.files ?? [];
  const slotsUsed = files.length;
  const slotsLeft = slotLimit === -1 ? Infinity : slotLimit - slotsUsed;

  useMaiaPageContext(
    files.length > 0
      ? `I'm in my Document Library with ${files.length} uploaded study document${
          files.length !== 1 ? "s" : ""
        } (${files.slice(0, 3).map(f => f.name).join(", ")}${files.length > 3 ? ", …" : ""}). Can you help me turn these materials into an effective study plan?`
      : "I'm in my Document Library where I upload PDFs and notes to generate AI study pathways. Can you help me get the most out of my study materials?"
  );

  // ── Poll active generation ───────────────────────────────────────────────────
  const genStartedAtRef = useRef<number>(0);
  useEffect(() => {
    if (!activeGen) return;
    if (activeGen.status === "ready" || activeGen.status === "error") return;
    if (!genStartedAtRef.current) genStartedAtRef.current = Date.now();

    let cancelled = false;

    const poll = async () => {
      // Watchdog: server bounds generation to ~4 min; if we're still churning
      // past 6 min something is wrong — stop and surface an error.
      if (Date.now() - genStartedAtRef.current > 6 * 60_000) {
        setActiveGen(prev => prev ? { ...prev, status: "error", error: "Generation took too long. Please try again." } : null);
        return;
      }
      try {
        const data = await api.generation.status(activeGen.id);
        if (cancelled) return;
        setActiveGen(prev =>
          prev ? {
            ...prev,
            status: data.status,
            progress: data.progress ?? prev.progress,
            pathwayId: data.pathwayId ?? prev.pathwayId,
            error: data.error,
          } : null
        );
      } catch {
        if (!cancelled) {
          setActiveGen(prev => prev ? { ...prev, status: "error", error: "Lost connection to server." } : null);
        }
      }
    };

    const interval = setInterval(poll, 1500);
    poll();
    return () => { cancelled = true; clearInterval(interval); };
  }, [activeGen?.id, activeGen?.status]);

  // ── Poll active NCLEX generation ─────────────────────────────────────────────
  const nclexGenStartedAtRef = useRef<number>(0);
  useEffect(() => {
    if (!activeNclexGen) return;
    if (activeNclexGen.status === "ready" || activeNclexGen.status === "error") return;
    if (!nclexGenStartedAtRef.current) nclexGenStartedAtRef.current = Date.now();

    let cancelled = false;

    const poll = async () => {
      if (Date.now() - nclexGenStartedAtRef.current > 6 * 60_000) {
        setActiveNclexGen(prev => prev ? { ...prev, status: "error", error: "Generation took too long. Please try again." } : null);
        return;
      }
      try {
        const data = await api.nclex.generateStatus(activeNclexGen.id);
        if (cancelled) return;
        setActiveNclexGen(prev =>
          prev ? {
            ...prev,
            status: data.status,
            progress: data.progress ?? prev.progress,
            addedCount: data.addedCount ?? prev.addedCount,
            error: data.error,
          } : null
        );
      } catch {
        if (!cancelled) {
          setActiveNclexGen(prev => prev ? { ...prev, status: "error", error: "Lost connection to server." } : null);
        }
      }
    };

    const interval = setInterval(poll, 1500);
    poll();
    return () => { cancelled = true; clearInterval(interval); };
  }, [activeNclexGen?.id, activeNclexGen?.status]);

  // Navigate to pathway once ready
  useEffect(() => {
    if (activeGen?.status === "ready" && activeGen.pathwayId) {
      queryClient.invalidateQueries({ queryKey: ["pathways"] });
      const timer = setTimeout(() => navigate(`/pathways/${activeGen.pathwayId}`), 2500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [activeGen?.status, activeGen?.pathwayId, navigate, queryClient]);

  // ── Delete ──────────────────────────────────────────────────────────────────
  const deleteMut = useMutation({
    mutationFn: ({ ids, remove }: { ids: string[]; remove: boolean }) => {
      const body = {
        dependentAction: remove ? "remove" as const : "keep" as const,
        pathwayIds: [...removePathways],
        questionIds: [...removeQuestions],
      };
      return ids.length === 1 ? api.files.delete(ids[0], body) : api.files.deleteMany(ids, body);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["files"] });
      notifyLibraryChanged();
      setSelected(new Set());
      setDeleteTarget(null);
      toast.success("Document removed");
    },
    onError: (err: any) => toast.error(err?.message || "Failed to delete document"),
  });

  const openDeleteDialog = async (ids: string[]) => {
    try {
      const all = await Promise.all(ids.map((id) => api.files.dependencies(id)));
      const pathways = Array.from(new Map(all.flatMap((item) => item.pathways).map((item) => [item.id, item])).values());
      const questions = Array.from(new Set(all.flatMap((item) => item.questions)));
      setDeleteDependencies({ pathways, questions });
      setRemovePathways(new Set(pathways.map((item) => item.id)));
      setRemoveQuestions(new Set(questions));
      setDeleteTarget(ids);
    } catch {
      toast.error("Could not load document dependencies. Please try again.");
    }
  };

  const retryMut = useMutation({
    mutationFn: (id: string) => api.files.retry(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["files"] });
      notifyLibraryChanged();
      toast.success("Source reprocessed");
    },
    onError: (err: any) => toast.error(err?.message || "Could not retry source ingestion"),
  });

  // ── Start generation (shared helper) ─────────────────────────────────────────
  const startGeneration = useCallback(async (fileIds: string[], title: string) => {
    try {
      const { generationId } = await api.generation.createPathway({ fileIds, title, generateExtraPractice });
      genStartedAtRef.current = Date.now();
      setActiveGen({ id: generationId, title, status: "queued", progress: 0 });
      setSelected(new Set());
    } catch (err: any) {
      toast.error("Failed to start generation: " + (err.message || "Try again"));
    }
  }, [generateExtraPractice]);

  // ── Upload ──────────────────────────────────────────────────────────────────
  const handleFiles = useCallback(async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList);

    if (slotLimit !== -1 && slotsUsed + incoming.length > slotLimit) {
      toast.error(`Only ${slotsLeft} slot${slotsLeft !== 1 ? "s" : ""} remaining on the ${plan} plan.`);
      return;
    }

    setUploading(true);
    try {
      const result: { files: StoredFile[] } = await api.files.uploadDirect(incoming, (file, percent) => {
        setUploadProgress(prev => ({ ...prev, [file.name]: percent }));
      });
      queryClient.invalidateQueries({ queryKey: ["files"] });
      notifyLibraryChanged();

      // Auto-start generation for text files immediately after upload
      const textFiles = result.files.filter(f => f.charCount > 0);
      if (textFiles.length > 0) {
        const title = textFiles.length === 1
          ? textFiles[0].name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ")
          : `Study Pathway from ${textFiles.length} files`;
        await startGeneration(textFiles.map(f => f.id), title);
      } else {
        toast.success(
          result.files.length === 1
            ? `"${result.files[0].name}" uploaded`
            : `${result.files.length} files uploaded`
        );
      }
    } catch (err: any) {
      toast.error("Upload failed: " + (err.message || "Unknown error"));
    } finally {
      setUploading(false);
      setUploadProgress({});
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }, [slotLimit, slotsUsed, slotsLeft, plan, queryClient, startGeneration]);

  // ── Drag & drop ─────────────────────────────────────────────────────────────
  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  }, [handleFiles]);

  // ── Selection ────────────────────────────────────────────────────────────────
  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  // ── Manual generate (from button or bulk bar) ────────────────────────────────
  const handleGenerate = async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    const selectedFiles = files.filter(f => fileIds.includes(f.id));
    const hasText = selectedFiles.some(f => f.charCount > 0);
    if (!hasText) {
      toast.error("No text could be extracted from the selected file(s). Try a PDF or text file.");
      return;
    }
    const title = selectedFiles.length === 1
      ? selectedFiles[0].name.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " ")
      : `Study Pathway from ${selectedFiles.length} files`;
    await startGeneration(fileIds, title);
  };

  // ── Generate NCLEX questions from selected file(s) ───────────────────────────
  const handleGenerateNclex = async (fileIds: string[]) => {
    if (fileIds.length === 0) return;
    const selectedFiles = files.filter(f => fileIds.includes(f.id));
    const hasText = selectedFiles.some(f => f.charCount > 0);
    if (!hasText) {
      toast.error("No text could be extracted from the selected file(s). Try a PDF or text file.");
      return;
    }
    const title = selectedFiles.length === 1
      ? `NCLEX Questions from "${selectedFiles[0].name.replace(/\.[^/.]+$/, "")}"`
      : `NCLEX Questions from ${selectedFiles.length} files`;
    try {
      const { generationId } = await api.nclex.generateFromFile({
        fileIds,
        count: 5,
        types: nclexType ? [nclexType] : undefined,
        difficulty: nclexDifficulty || undefined,
        topic: nclexTopic.trim() || undefined,
      });
      nclexGenStartedAtRef.current = Date.now();
      setActiveNclexGen({ id: generationId, title, status: "queued", progress: 0, addedCount: 0 });
      setSelected(new Set());
    } catch (err: any) {
      let message = "Try again";
      try {
        const parsed = JSON.parse(err.message);
        if (parsed?.creditsNeeded != null) {
          message = `Not enough credits — this action costs ${parsed.creditsNeeded} credit${parsed.creditsNeeded !== 1 ? "s" : ""} (you have ${parsed.creditsAvailable ?? 0}). Top up or upgrade your plan.`;
        } else if (parsed?.limit != null) {
          message = `Daily generation limit reached (${parsed.used}/${parsed.limit} on the ${parsed.plan} plan). Try again tomorrow or upgrade for more.`;
        } else if (parsed?.error) {
          message = parsed.error;
        }
      } catch {
        message = err.message || message;
      }
      toast.error("Failed to start NCLEX generation: " + message);
    }
  };

  // ── Unauthenticated ──────────────────────────────────────────────────────────
  if (!isAuthenticated) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center w-full">
        <div className="w-20 h-20 bg-[#1B2331] rounded-full flex items-center justify-center mx-auto mb-6">
          <Upload className="w-10 h-10 text-[#8A9BB0]" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-4">Document Library</h1>
        <p className="text-[#8A9BB0] mb-8">
          Log in to upload your textbooks, lecture slides, and syllabi to generate study pathways.
        </p>
        <button
          onClick={login}
          className="bg-[#D1A84B] hover:bg-[#b8923d] text-white px-8 py-3 rounded-full font-medium transition-colors"
        >
          Log In
        </button>
      </div>
    );
  }

  const selectedFiles = files.filter(f => selected.has(f.id));
  const selectedHaveText = selectedFiles.some(f => f.charCount > 0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Document Library — Bio-Sync Academy"
        description="Upload study materials and let AI generate personalized pathways and question decks."
        path="/files"
        noIndex={true}
      />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white flex items-center gap-3">
            <HardDrive className="w-8 h-8 text-[#D1A84B]" />
            Document Library
          </h1>
          <p className="text-[#8A9BB0] mt-1">
            Upload a PDF, DOCX, PPTX, or EPUB — MAIA builds your study pathway automatically
          </p>
        </div>

        {/* Slot meter */}
        <div className="shrink-0 bg-[#0D1422] border border-[#1B2331] rounded-2xl px-5 py-3 text-center min-w-[140px]">
          <div className="text-2xl font-bold text-white">
            {slotsUsed}
            <span className="text-[#8A9BB0] text-base font-normal">/{slotLimit === -1 ? "∞" : slotLimit}</span>
          </div>
          <div className="text-xs text-[#8A9BB0]">documents used</div>
          {slotLimit !== -1 && (
            <div className="mt-2 w-full bg-[#070B14] rounded-full h-1.5 overflow-hidden">
              <div
                className="bg-[#D1A84B] h-full rounded-full transition-all"
                style={{ width: `${Math.min(100, (slotsUsed / slotLimit) * 100)}%` }}
              />
            </div>
          )}
        </div>
      </div>

      {/* Upload area — also hosts progress card while generation is running */}
      <div
        className={`relative border-2 rounded-2xl mb-6 transition-colors ${
          activeGen
            ? activeGen.status === "ready"
              ? "border-green-500/40 bg-green-500/5 p-8"
              : activeGen.status === "error"
              ? "border-red-500/40 bg-red-500/5 p-8"
              : "border-purple-500/50 bg-purple-600/5 p-8"
            : isDragging
            ? "border-dashed border-[#D1A84B] bg-[#D1A84B]/5 p-10 text-center"
            : uploading
            ? "border-dashed border-purple-500/40 bg-purple-500/5 p-10 text-center"
            : `border-dashed border-[#1B2331] hover:border-[#D1A84B]/50 bg-[#0D1422]/50 p-10 text-center ${slotsLeft <= 0 ? "opacity-60" : "cursor-pointer"}`
        }`}
        onClick={() => !activeGen && !uploading && slotsLeft > 0 && fileInputRef.current?.click()}
        onDragOver={e => { e.preventDefault(); if (!uploading && !activeGen) setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={e => { if (!activeGen) onDrop(e); }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_TYPES}
          multiple
          className="hidden"
          onChange={e => handleFiles(e.target.files)}
        />

        {/* ── Generation progress (replaces upload UI while running) ── */}
        {activeGen ? (
          <GenerationProgressCard
            gen={activeGen}
            onDismiss={() => setActiveGen(null)}
            onOpen={(id) => navigate(`/pathways/${id}`)}
          />
        ) : uploading ? (
          <div className="flex flex-col items-center gap-3">
            <Upload className="w-10 h-10 text-purple-400" />
            <p className="text-white font-semibold">Uploading to your private library…</p>
            <div className="w-full max-w-sm space-y-2">
              {Object.entries(uploadProgress).map(([name, percent]) => (
                <div key={name} className="text-left">
                  <div className="flex justify-between text-xs text-[#8A9BB0] mb-1">
                    <span className="truncate pr-3">{name}</span><span>{percent}%</span>
                  </div>
                  <div className="h-1.5 bg-[#1B2331] rounded-full overflow-hidden">
                    <div className="h-full bg-purple-400 transition-all" style={{ width: `${percent}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[#8A9BB0] text-sm">You can keep studying while MAIA processes the readable text.</p>
          </div>
        ) : (
          <>
            <Upload className="w-10 h-10 text-[#8A9BB0] mx-auto mb-4" />
            <p className="text-white font-semibold text-lg mb-1">
              {isDragging ? "Drop files here" : "Upload your study materials"}
            </p>
            <p className="text-[#8A9BB0] text-sm mb-4">
              PDF, DOCX, PPTX, CSV, RTF, EPUB, TXT, PNG, JPG, or WEBP · Uploads process in the background
            </p>
            <button
              disabled={slotsLeft <= 0 || uploading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Upload className="w-4 h-4" /> Choose Files
            </button>
            {slotLimit !== -1 && slotsLeft <= 1 && (
              <p className="mt-3 text-xs text-yellow-400">
                {slotsLeft === 0 ? "Slot limit reached — " : "1 slot remaining — "}
                <Link to="/pricing" className="underline">upgrade for more</Link>
              </p>
            )}
          </>
        )}
      </div>

      {/* NCLEX generation progress (separate from pathway generation) */}
      {activeNclexGen && (
        <div className={`mb-6 border-2 rounded-2xl p-6 transition-colors ${
          activeNclexGen.status === "ready"
            ? "border-green-500/40 bg-green-500/5"
            : activeNclexGen.status === "error"
            ? "border-red-500/40 bg-red-500/5"
            : "border-[#D1A84B]/50 bg-[#D1A84B]/5"
        }`}>
          <NclexGenerationCard
            gen={activeNclexGen}
            onDismiss={() => setActiveNclexGen(null)}
            onOpen={() => navigate("/nclex")}
          />
        </div>
      )}

      {/* Bulk generate bar (shown when files are selected) */}
      {selected.size > 0 && !activeGen && (
        <div className="mb-6 bg-purple-600/10 border border-purple-500/25 rounded-2xl px-5 py-4 flex flex-col sm:flex-row items-start sm:items-center gap-3 justify-between">
          <div>
            <p className="text-white font-semibold text-sm">
              {selected.size} file{selected.size !== 1 ? "s" : ""} selected
            </p>
            {!selectedHaveText && (
              <p className="text-yellow-400 text-xs mt-0.5">
                Selected file(s) have no extracted text. Images cannot generate pathways.
              </p>
            )}
          </div>
          <div className="flex flex-col items-start sm:items-end gap-2 shrink-0 w-full sm:w-auto">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={generateExtraPractice}
                onChange={(e) => setGenerateExtraPractice(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-[#1B2331] bg-[#070B14] text-purple-600 focus:ring-purple-500/40 accent-purple-600"
              />
              <span className="text-xs text-[#8A9BB0]">Also generate extra practice</span>
            </label>

            {/* NCLEX generation options — type / difficulty / topic */}
            <div className="flex flex-wrap items-center gap-2 w-full sm:justify-end">
              <select
                value={nclexType}
                onChange={(e) => setNclexType(e.target.value)}
                className="bg-[#070B14] border border-[#1B2331] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D1A84B]/50"
              >
                {NCLEX_TYPE_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
              <select
                value={nclexDifficulty}
                onChange={(e) => setNclexDifficulty(e.target.value)}
                className="bg-[#070B14] border border-[#1B2331] rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-[#D1A84B]/50"
              >
                {NCLEX_DIFFICULTY_OPTIONS.map(opt => (
                  <option key={opt} value={opt}>{opt ? opt[0].toUpperCase() + opt.slice(1) : "Any difficulty"}</option>
                ))}
              </select>
              <input
                type="text"
                value={nclexTopic}
                onChange={(e) => setNclexTopic(e.target.value)}
                placeholder="Topic (optional)"
                className="bg-[#070B14] border border-[#1B2331] rounded-lg px-2 py-1.5 text-xs text-white placeholder-[#4A5568] focus:outline-none focus:border-[#D1A84B]/50 w-32"
              />
            </div>

            <div className="flex items-center gap-2">
               <button
                 onClick={() => openDeleteDialog([...selected])}
                 className="flex items-center gap-2 px-3 py-2 rounded-full bg-red-500/10 border border-red-500/25 text-red-300 text-sm font-medium"
               >
                 <Trash2 className="w-3.5 h-3.5" /> Delete selected
               </button>
              <button
                onClick={() => setSelected(new Set())}
                className="px-3 py-1.5 rounded-lg text-[#8A9BB0] hover:text-white text-xs border border-[#1B2331] transition-colors"
              >
                Clear
              </button>
              <button
                onClick={() => handleGenerateNclex([...selected])}
                disabled={!selectedHaveText || !!activeNclexGen}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-[#D1A84B]/15 border border-[#D1A84B]/40 hover:bg-[#D1A84B]/25 text-[#D1A84B] text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Brain className="w-3.5 h-3.5" />
                NCLEX Questions
              </button>
              <button
                onClick={() => handleGenerate([...selected])}
                disabled={!selectedHaveText}
                className="flex items-center gap-2 px-4 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-white text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Generate Pathway from {selected.size} file{selected.size !== 1 ? "s" : ""}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* File list */}
      {filesLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-4 h-20 animate-pulse" />
          ))}
        </div>
      ) : files.length === 0 ? (
        <div className="text-center py-16 text-[#8A9BB0]">
          <FileSearch className="w-12 h-12 mx-auto mb-4 opacity-30" />
          <p className="font-medium mb-1">No documents yet</p>
          <p className="text-sm">Upload a PDF, DOCX, PPTX, or EPUB and MAIA will build your pathway automatically</p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-white font-semibold">
              Uploaded Documents ({files.length})
            </h2>
            {files.length > 1 && (
              <button
                onClick={() => {
                  if (selected.size === files.length) setSelected(new Set());
                  else setSelected(new Set(files.map(f => f.id)));
                }}
                className="text-xs text-[#8A9BB0] hover:text-white transition-colors"
              >
                {selected.size === files.length ? "Deselect all" : "Select all"}
              </button>
            )}
          </div>
          <div className="mb-4 flex flex-col sm:flex-row gap-2">
            <label className="relative flex-1">
              <Search className="absolute left-3 top-2.5 w-4 h-4 text-[#4A5568]" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search filenames"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0D1422] border border-[#1B2331] text-sm text-white placeholder-[#4A5568] focus:outline-none focus:border-purple-500/50"
              />
            </label>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="bg-[#0D1422] border border-[#1B2331] rounded-xl px-3 py-2 text-sm text-white">
              <option value="">All statuses</option>
              <option value="ready">Ready</option>
              <option value="processing">Processing</option>
              <option value="partially_readable">Partially readable</option>
              <option value="failed">Needs retry</option>
            </select>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="bg-[#0D1422] border border-[#1B2331] rounded-xl px-3 py-2 text-sm text-white">
              <option value="">All types</option>
              <option value=".pdf">PDF</option>
              <option value=".docx">DOCX</option>
              <option value=".pptx">PPTX</option>
              <option value=".txt">TXT</option>
            </select>
            <select value={sort} onChange={(event) => setSort(event.target.value)} className="bg-[#0D1422] border border-[#1B2331] rounded-xl px-3 py-2 text-sm text-white">
              <option value="createdAt">Newest</option>
              <option value="name">Name</option>
              <option value="size">Size</option>
            </select>
          </div>

          {files.map(f => {
            const isSelected = selected.has(f.id);
            const hasText = f.charCount > 0;
            const ingestionStatus = f.ingestionStatus ?? (hasText ? "ready" : "failed");
            const isProcessing = ingestionStatus === "processing";
            const isFailed = ingestionStatus === "failed";
            const isPartial = ingestionStatus === "partially_readable";

            return (
              <div
                key={f.id}
                className={`bg-[#0D1422] border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4 transition-colors ${
                  isSelected
                    ? "border-purple-500/40 bg-purple-500/5"
                    : "border-[#1B2331] hover:border-[#8A9BB0]/20"
                }`}
              >
                {/* Checkbox */}
                <button
                  onClick={() => toggleSelect(f.id)}
                  className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${
                    isSelected
                      ? "bg-purple-600 border-purple-600"
                      : "border-[#1B2331] hover:border-purple-500/60"
                  }`}
                >
                  {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-white" />}
                </button>

                {/* Icon + info */}
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#1B2331] flex items-center justify-center shrink-0">
                    <FileIcon mimeType={f.mimeType} />
                  </div>
                  <div className="min-w-0">
                    <p className="text-white font-medium text-sm truncate">{f.name}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#8A9BB0] mt-0.5">
                      <span>{formatBytes(f.size)}</span>
                      {hasText ? (
                        <span className="text-green-400 flex items-center gap-1">
                          <FileText className="w-3 h-3" />
                          {f.charCount.toLocaleString()} chars extracted
                        </span>
                      ) : (
                        <span className="text-[#4A5568]">
                          {isProcessing
                            ? `Ingestion in progress${typeof f.ingestionProgress === "number" && f.ingestionProgress > 0 ? ` · ${f.ingestionProgress}%` : ""}`
                            : "No readable text"}
                        </span>
                      )}
                      {(isFailed || isPartial) && f.ingestionError && (
                        <span className={isFailed ? "text-red-400" : "text-amber-400"}>
                          {f.ingestionError}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {new Date(f.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Status + actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className={`flex items-center gap-1.5 text-xs ${
                    isFailed ? "text-red-400" : isPartial ? "text-amber-400" : isProcessing ? "text-[#8A9BB0]" : "text-green-400"
                  }`}>
                    {isFailed ? <AlertCircle className="w-3.5 h-3.5" /> : isProcessing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isPartial ? <AlertCircle className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                    {isFailed ? "Needs retry" : isPartial ? "Partially readable" : isProcessing ? "Processing" : "Ready"}
                  </span>

                  {(isFailed || isPartial) && (
                    <button
                      onClick={() => retryMut.mutate(f.id)}
                      disabled={retryMut.isPending}
                      className="px-2.5 py-1.5 rounded-lg border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 text-xs disabled:opacity-50"
                    >
                      Retry
                    </button>
                  )}

                  <button
                    onClick={() => handleGenerateNclex([f.id])}
                    disabled={!hasText || !!activeNclexGen}
                    title={
                      !hasText
                        ? "No text extracted — cannot generate questions"
                        : activeNclexGen
                        ? "An NCLEX generation is already in progress"
                        : "Generate NCLEX questions from this file"
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#D1A84B]/10 border border-[#D1A84B]/25 text-[#D1A84B] hover:bg-[#D1A84B]/20 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Brain className="w-3 h-3" /> NCLEX
                  </button>

                  <button
                    onClick={() => handleGenerate([f.id])}
                    disabled={!hasText || !!activeGen}
                    title={
                      !hasText
                        ? "No text extracted — cannot generate pathway"
                        : activeGen
                        ? "A generation is already in progress"
                        : "Generate a study pathway from this file"
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/10 border border-purple-500/20 text-purple-300 hover:bg-purple-600/20 text-xs font-medium transition-colors whitespace-nowrap disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <Sparkles className="w-3 h-3" /> Generate
                  </button>

                  <button
                     onClick={() => openDeleteDialog([f.id])}
                    className="w-8 h-8 rounded-lg hover:bg-red-500/10 hover:text-red-400 text-[#8A9BB0] flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                   <button
                     onClick={() => {
                       const next = window.prompt("Rename document", f.name);
                       if (next && next.trim() !== f.name) {
          api.files.rename(f.id, next.trim())
                           .then(() => { queryClient.invalidateQueries({ queryKey: ["files"] }); notifyLibraryChanged(); })
                           .catch((err: any) => toast.error(err?.message || "Could not rename document"));
                       }
                     }}
                     title="Rename"
                     className="w-8 h-8 rounded-lg hover:bg-purple-500/10 hover:text-purple-300 text-[#8A9BB0] flex items-center justify-center transition-colors"
                   >
                     <Pencil className="w-4 h-4" />
                   </button>
                   <a
                     href={api.files.download(f.id)}
                     target="_blank"
                     rel="noreferrer"
                     title="Open or download"
                     className="w-8 h-8 rounded-lg hover:bg-[#1B2331] hover:text-white text-[#8A9BB0] flex items-center justify-center transition-colors"
                   >
                     <Download className="w-4 h-4" />
                   </a>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-white text-lg font-semibold">Delete document{deleteTarget.length > 1 ? "s" : ""}?</h2>
                <p className="text-[#8A9BB0] text-sm mt-1">
                  The source file and its searchable chunks will be removed. This cannot be undone.
                </p>
              </div>
              <button onClick={() => setDeleteTarget(null)} className="text-[#8A9BB0] hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            {(deleteDependencies.pathways.length > 0 || deleteDependencies.questions.length > 0) ? (
              <div className="mt-5 space-y-4">
                <p className="text-amber-300 text-sm">Generated content depends on this source. Keep it, or choose the items to remove.</p>
                {deleteDependencies.pathways.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-white text-xs font-semibold uppercase tracking-wide">Pathways</p>
                    {deleteDependencies.pathways.map((item) => (
                      <label key={item.id} className="flex items-center gap-2 text-sm text-[#C7D2E0]">
                        <input type="checkbox" checked={removePathways.has(item.id)} onChange={() => setRemovePathways((current) => {
                          const next = new Set(current); next.has(item.id) ? next.delete(item.id) : next.add(item.id); return next;
                        })} className="accent-red-500" />
                        {item.title}
                      </label>
                    ))}
                  </div>
                )}
                {deleteDependencies.questions.length > 0 && (
                  <label className="flex items-center gap-2 text-sm text-[#C7D2E0]">
                    <input type="checkbox" checked={removeQuestions.size > 0} onChange={() => setRemoveQuestions((current) => current.size ? new Set() : new Set(deleteDependencies.questions))} className="accent-red-500" />
                    Remove {deleteDependencies.questions.length} generated NCLEX question{deleteDependencies.questions.length === 1 ? "" : "s"}
                  </label>
                )}
                <p className="text-[#8A9BB0] text-xs">Unchecked generated content stays in your account.</p>
              </div>
            ) : (
              <p className="mt-5 text-sm text-[#8A9BB0]">No generated pathways or NCLEX questions are linked to this source.</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button onClick={() => setDeleteTarget(null)} className="px-4 py-2 rounded-xl border border-[#1B2331] text-[#C7D2E0] text-sm">Cancel</button>
              <button
                onClick={() => deleteMut.mutate({ ids: deleteTarget, remove: removePathways.size > 0 || removeQuestions.size > 0 })}
                disabled={deleteMut.isPending}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold disabled:opacity-50"
              >
                {deleteMut.isPending ? "Deleting…" : "Delete source"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick link to pathways */}
      {files.length > 0 && (
        <div className="mt-6 flex items-center justify-between bg-[#0D1422] border border-[#1B2331] rounded-2xl px-5 py-4">
          <div className="flex items-center gap-3">
            <Play className="w-5 h-5 text-[#D1A84B]" />
            <div>
              <p className="text-white text-sm font-medium">Your generated pathways</p>
              <p className="text-[#8A9BB0] text-xs">View and study all pathways you've generated</p>
            </div>
          </div>
          <Link
            to="/pathways"
            className="flex items-center gap-1.5 text-[#D1A84B] hover:text-[#b8923d] text-sm font-medium transition-colors"
          >
            View Pathways <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      )}

      {/* How it works */}
      <div className="mt-8 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <h3 className="text-white font-semibold mb-4">How Document Generation Works</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { step: "1", title: "Upload", desc: "Upload lecture slides, textbook chapters, or syllabi as PDFs, DOCX, PPTX, CSV, RTF, or EPUB files" },
            { step: "2", title: "MAIA Teaches", desc: "MAIA reads your material and writes lessons in her own words — no copy-pasting, real explanations" },
            { step: "3", title: "Study & Share", desc: "Study your personalized pathway or publish it to the community vault for others" },
          ].map(item => (
            <div key={item.step} className="flex items-start gap-3">
              <div className="w-7 h-7 rounded-full bg-[#D1A84B]/20 text-[#D1A84B] text-sm font-bold flex items-center justify-center shrink-0">
                {item.step}
              </div>
              <div>
                <div className="text-white text-sm font-medium">{item.title}</div>
                <div className="text-[#8A9BB0] text-xs mt-0.5 leading-snug">{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 pt-4 border-t border-[#1B2331]">
          <p className="text-xs text-[#8A9BB0]">
            {slotLimit === -1 ? "Unlimited documents" : `${slotLimit}-document limit`} on the{" "}
            {plan.replace("_", " ")} plan.{" "}
            {plan !== "max" && <Link to="/pricing" className="text-[#D1A84B] hover:underline">Upgrade for more slots →</Link>}
          </p>
        </div>
      </div>
    </div>
  );
}
