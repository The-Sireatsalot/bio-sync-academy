import { Star, X, Pill, GraduationCap, FileQuestion, Activity } from "lucide-react";
import { useSavedLibrary, type SavedItem } from "../../hooks/useSavedLibrary";

const GROUPS: Array<{
  kind: string;
  label: string;
  icon: typeof Pill;
  iconColor: string;
  badgeCls: string;
}> = [
  { kind: "drug", label: "Drugs", icon: Pill, iconColor: "text-blue-400", badgeCls: "bg-blue-500/15 border-blue-500/30 text-blue-300" },
  { kind: "skill", label: "Skills", icon: GraduationCap, iconColor: "text-teal-400", badgeCls: "bg-teal-500/15 border-teal-500/30 text-teal-300" },
  { kind: "quiz_explanation", label: "Quiz Explanations", icon: FileQuestion, iconColor: "text-green-400", badgeCls: "bg-green-500/15 border-green-500/30 text-green-300" },
  { kind: "maia_response", label: "MAIA Responses", icon: Activity, iconColor: "text-purple-400", badgeCls: "bg-purple-500/15 border-purple-500/30 text-purple-300" },
];

const formatSavedAt = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) +
    " · " + d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
};

const LibraryRow = ({ item, badgeCls, badgeLabel, onRemove }: {
  item: SavedItem;
  badgeCls: string;
  badgeLabel: string;
  onRemove: () => void;
}) => (
  <li className="bg-[#070B14] border border-[#1B2331] rounded-xl p-4 flex items-start gap-3">
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2 mb-1">
        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase tracking-wider ${badgeCls}`}>
          {badgeLabel}
        </span>
        <span className="text-[11px] text-[#8A9BB0]/70">{formatSavedAt(item.savedAt)}</span>
      </div>
      <p className="text-sm text-white font-medium truncate">{item.title}</p>
      {item.content && (
        <p className="text-xs text-[#8A9BB0] leading-relaxed mt-1 line-clamp-2">{item.content}</p>
      )}
    </div>
    <button
      onClick={onRemove}
      aria-label={`Remove "${item.title}" from library`}
      title="Remove from library"
      className="shrink-0 w-7 h-7 rounded-lg border border-[#1B2331] flex items-center justify-center text-[#8A9BB0] hover:text-red-400 hover:border-red-400/40 transition-colors"
    >
      <X className="w-3.5 h-3.5" />
    </button>
  </li>
);

/** Dashboard "My Library" section — saved items grouped by type. */
const MyLibrarySection = () => {
  const { items, isLoading, unsave } = useSavedLibrary();

  return (
    <section>
      <div className="mb-3">
        <h2 className="text-lg font-bold text-white flex items-center gap-2">
          <Star className="w-4 h-4 text-[#D1A84B] fill-[#D1A84B]" /> My Library
        </h2>
        <p className="text-sm text-[#8A9BB0]">Everything you've saved from your daily routine, all in one place.</p>
      </div>
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        {isLoading ? (
          <p className="text-sm text-[#8A9BB0]">Loading your library…</p>
        ) : items.length === 0 ? (
          <div className="text-center py-8">
            <Star className="w-8 h-8 text-[#8A9BB0]/40 mx-auto mb-3" />
            <p className="text-sm text-[#8A9BB0]">
              Nothing saved yet — hit ★ on any card to save it here
            </p>
          </div>
        ) : (
          <div className="space-y-6">
            {GROUPS.map(group => {
              const groupItems = items.filter(i => i.kind === group.kind);
              if (groupItems.length === 0) return null;
              return (
                <div key={group.kind}>
                  <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                    <group.icon className={`w-4 h-4 ${group.iconColor}`} />
                    {group.label}
                    <span className="text-xs text-[#8A9BB0] font-normal">({groupItems.length})</span>
                  </h3>
                  <ul className="space-y-2">
                    {groupItems.map(item => (
                      <LibraryRow
                        key={item.id}
                        item={item}
                        badgeCls={group.badgeCls}
                        badgeLabel={group.label.replace(/s$/, "").replace("Explanation", "Explanation")}
                        onRemove={() => unsave(item.id)}
                      />
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default MyLibrarySection;
