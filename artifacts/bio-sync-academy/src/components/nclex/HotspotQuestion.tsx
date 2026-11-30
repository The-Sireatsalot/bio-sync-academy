import { useState } from "react";
import { CheckCircle2, XCircle, MapPin } from "lucide-react";
import type { HotspotQuestion as HotspotQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import { api } from "../../lib/api";

export default function HotspotQuestion({
  question,
  isRevealed,
  selectedId,
  onSelect,
  gradeId,
}: {
  question: HotspotQ;
  isRevealed: boolean;
  selectedId: string | null;
  onSelect: (regionId: string, result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const { regions, diagramLabel } = question.hotspot;
  const [grading, setGrading] = useState(false);
  // Stores the correct region ID returned by the server after grading.
  // hotspot.correctRegionId is stripped from the payload before delivery.
  const [revealCorrectRegionId, setRevealCorrectRegionId] = useState<string | undefined>(undefined);

  const handleClick = async (region: { id: string; label: string }) => {
    if (isRevealed || grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, { regionId: region.id });
      const correctId = server.correctAnswer as string | undefined;
      setRevealCorrectRegionId(correctId);
      onSelect(region.id, {
        correct: server.correct,
        summary: region.label,
        correctSummary: server.correct ? undefined : regions.find((r) => r.id === correctId)?.label,
      });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-[#8A9BB0] text-xs italic">
        Tap the labeled point on the diagram that answers the question.
      </p>
      <div className="relative bg-[#070B14] border border-[#1B2331] rounded-xl aspect-[4/3] overflow-hidden">
        <div className="absolute top-2 left-3 text-[10px] uppercase tracking-wide text-[#4A5568]">
          {diagramLabel}
        </div>
        {regions.map((region) => {
          const isSelected = selectedId === region.id;
          // Use server-returned correct region ID for reveal; hotspot.correctRegionId is stripped.
          const isCorrect = isRevealed && region.id === revealCorrectRegionId;
          let dotClass = "bg-[#D1A84B]/70 border-[#D1A84B] text-white";
          if (isRevealed) {
            dotClass = isCorrect
              ? "bg-green-500/80 border-green-400 text-white"
              : isSelected
                ? "bg-red-500/80 border-red-400 text-white"
                : "bg-[#1B2331] border-[#2A3441] text-[#4A5568]";
          } else if (isSelected) {
            dotClass = "bg-[#D1A84B] border-white text-white";
          }
          return (
            <button
              key={region.id}
              disabled={isRevealed || grading}
              onClick={() => handleClick(region)}
              style={{ left: `${region.x}%`, top: `${region.y}%` }}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full border-2 flex items-center justify-center transition-colors ${dotClass} ${
                isRevealed ? "" : "hover:scale-110"
              }`}
              title={region.label}
            >
              {isRevealed && isCorrect ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : isRevealed && isSelected ? (
                <XCircle className="w-4 h-4" />
              ) : (
                <MapPin className="w-4 h-4" />
              )}
            </button>
          );
        })}
      </div>
      {isRevealed && (
        <div className="grid grid-cols-1 gap-1.5">
          {regions.map((region) => (
            <div
              key={region.id}
              className={`text-xs px-3 py-1.5 rounded-lg ${
                region.id === revealCorrectRegionId
                  ? "bg-green-500/10 text-green-300"
                  : region.id === selectedId
                    ? "bg-red-500/10 text-red-300"
                    : "text-[#8A9BB0]"
              }`}
            >
              {region.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
