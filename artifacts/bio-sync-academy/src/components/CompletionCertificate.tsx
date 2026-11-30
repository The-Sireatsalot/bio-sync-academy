import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Trophy, Share2, X, ChevronRight, Check } from "lucide-react";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { api } from "../lib/api";

interface Props {
  pathwayId: string;
  pathwayTitle: string;
  /** Only ai-generated pathways can be shared; official/community pathways hide the Share action. */
  pathwayStatus?: string;
  studentName?: string;
  onClose: () => void;
}

export default function CompletionCertificate({ pathwayId, pathwayTitle, pathwayStatus, studentName, onClose }: Props) {
  const [shareCopied, setShareCopied] = useState(false);
  const date = new Date().toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric",
  });

  const canShare = pathwayStatus === "ai-generated";

  // Reuses the same share-token flow as the pathway player's own Share action
  // so the copied link is the public /pathways/shared/:token URL, not the
  // private player URL (which 404s for anyone but the owner).
  const shareMutation = useMutation({
    mutationFn: () => api.pathways.share(pathwayId),
    onSuccess: (data) => {
      const base = import.meta.env.BASE_URL ?? "/";
      const url = `${window.location.origin}${base}pathways/shared/${data.shareToken}`;
      navigator.clipboard.writeText(url).then(() => {
        setShareCopied(true);
        toast.success("Share link copied to clipboard");
        setTimeout(() => setShareCopied(false), 2500);
      }).catch(() => {
        toast.success(`Share link: ${url}`);
      });
    },
    onError: () => toast.error("Failed to generate share link"),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-[#070B14] border border-[#D1A84B]/30 rounded-2xl p-8 w-full max-w-md shadow-[0_0_80px_rgba(209,168,75,0.12)] text-center animate-in fade-in zoom-in-95 duration-300"
        onClick={e => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#8A9BB0] hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Decorative top border */}
        <div className="absolute top-0 left-8 right-8 h-0.5 bg-gradient-to-r from-transparent via-[#D1A84B]/60 to-transparent rounded-full" />

        <div className="w-20 h-20 rounded-full bg-[#D1A84B]/10 border-2 border-[#D1A84B]/40 flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(209,168,75,0.2)]">
          <Trophy className="w-10 h-10 text-[#D1A84B]" />
        </div>

        <p className="text-[#D1A84B] text-xs uppercase tracking-[0.2em] font-semibold mb-3">
          Pathway Complete
        </p>
        <h2 className="text-white text-2xl font-bold mb-2 leading-tight">{pathwayTitle}</h2>
        {studentName && (
          <p className="text-[#8A9BB0] text-sm mb-1">Completed by <span className="text-white">{studentName}</span></p>
        )}
        <p className="text-[#4A5568] text-sm mb-8">{date}</p>

        <div className="h-px bg-gradient-to-r from-transparent via-[#1B2331] to-transparent mb-6" />

        <p className="text-[#8A9BB0] text-sm mb-8 leading-relaxed">
          You've passed all modules in this pathway. Your knowledge has been added to your spaced review queue.
        </p>

        <div className="flex gap-3">
          {canShare && (
            <button
              onClick={() => shareMutation.mutate()}
              disabled={shareMutation.isPending}
              className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl border transition-colors text-sm font-medium ${
                shareCopied
                  ? "border-[#D1A84B]/40 bg-[#D1A84B]/10 text-[#D1A84B]"
                  : "border-[#D1A84B]/30 text-[#D1A84B] hover:bg-[#D1A84B]/10"
              }`}
            >
              {shareCopied ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
              {shareCopied ? "Copied!" : "Share"}
            </button>
          )}
          <Link
            to={`/pathways/${pathwayId}/quick-review`}
            className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-medium text-sm transition-colors"
            onClick={onClose}
          >
            Quick Review <ChevronRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
