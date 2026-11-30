import { useState } from "react";
import { Star, Loader2 } from "lucide-react";
import { useSavedLibrary, type SavedItemKind } from "../../hooks/useSavedLibrary";

interface SaveButtonProps {
  kind: SavedItemKind;
  title: string;
  content: string;
  className?: string;
}

/** Star toggle that saves/unsaves an item to the user's dashboard library. */
const SaveButton = ({ kind, title, content, className = "" }: SaveButtonProps) => {
  const { isSaved, getSavedId, save, unsave } = useSavedLibrary();
  const [busy, setBusy] = useState(false);
  const saved = isSaved(kind, title);

  const toggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (saved) {
        const id = getSavedId(kind, title);
        if (id) await unsave(id);
      } else {
        await save({ kind, title, content });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={toggle}
      disabled={busy}
      aria-pressed={saved}
      aria-label={saved ? `Remove "${title}" from library` : `Save "${title}" to library`}
      title={saved ? "Saved — click to remove" : "Save to My Library"}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full border text-xs font-medium transition-colors shrink-0 ${
        saved
          ? "bg-[#D1A84B]/15 border-[#D1A84B]/50 text-[#D1A84B]"
          : "bg-transparent border-[#1B2331] text-[#8A9BB0] hover:text-[#D1A84B] hover:border-[#D1A84B]/40"
      } disabled:opacity-60 ${className}`}
    >
      {busy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <Star className={`w-3.5 h-3.5 ${saved ? "fill-[#D1A84B]" : ""}`} />
      )}
      {saved ? "Saved" : "Save"}
    </button>
  );
};

export default SaveButton;
