import { useState } from "react";
import {
  CheckCircle2, ChevronDown, ChevronUp, FileText, ListChecks, Play, SlidersHorizontal,
} from "lucide-react";
import type { MaiaCoachAction, MaiaCoachStep } from "@workspace/api-zod/maia";
import { useMaia } from "../../contexts/MaiaContext";

export default function StudyCoachPanel({ compact = false }: { compact?: boolean }) {
  const {
    studyMode, studySources, excludedFileIds, toggleExcludedFile,
    rememberExclusions, setRememberExclusions, coach, runCoachAction, isStreaming,
  } = useMaia();
  const [showSources, setShowSources] = useState(false);
  if (!studyMode) return null;

  const readySources = studySources.filter((source) =>
    source.ingestionStatus === "ready" || source.ingestionStatus === "partially_readable",
  );
  const includedCount = Math.max(0, readySources.length - excludedFileIds.length);
  const currentStep = coach?.steps.find((step: MaiaCoachStep) => step.status === "current");
  const completedCount = coach?.steps.filter((step: MaiaCoachStep) => step.status === "complete").length ?? 0;
  const sourceMode = coach?.sourceMode ?? "course";

  return (
    <div className={`rounded-xl border ${
      sourceMode === "course"
        ? "border-purple-500/25 bg-purple-500/5"
        : sourceMode === "general"
          ? "border-amber-500/30 bg-amber-500/5"
          : "border-sky-500/30 bg-sky-500/5"
    } ${compact ? "p-3" : "p-4"}`}>
      <div className="flex items-start gap-2.5">
        <ListChecks className={`w-4 h-4 mt-0.5 shrink-0 ${
          sourceMode === "course" ? "text-purple-300" : sourceMode === "general" ? "text-amber-300" : "text-sky-300"
        }`} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-white text-xs font-semibold">
              {coach?.objective ? "Current study objective" : "Study library"}
            </p>
            <span className="text-[10px] text-[#8A9BB0]">
              {sourceMode === "course"
                ? `${coach?.readySourceCount ?? includedCount} ready source${(coach?.readySourceCount ?? includedCount) === 1 ? "" : "s"}`
                : sourceMode === "general" ? "Supplemental knowledge" : "Online research unavailable"}
            </span>
          </div>
          {coach?.objective ? (
            <>
              <p className="text-[#C7D2E2] text-xs mt-1 line-clamp-2">{coach.objective}</p>
              {coach.steps.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] text-[#8A9BB0]">
                    <span>Plan progress</span>
                    <span>{completedCount}/{coach.steps.length} complete</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#1B2331] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-purple-500 transition-all"
                      style={{ width: `${(completedCount / coach.steps.length) * 100}%` }}
                    />
                  </div>
                  {currentStep && (
                    <div className="flex gap-2 items-start pt-1">
                      <Play className="w-3 h-3 mt-0.5 text-purple-300 shrink-0" />
                      <p className="text-[#C7D2E2] text-xs">
                        <span className="font-semibold">Next:</span> {currentStep.title}
                      </p>
                    </div>
                  )}
                </div>
              )}
              {coach.actions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {coach.actions.slice(0, 5).map((action: MaiaCoachAction) => (
                    <button
                      key={action.kind}
                      type="button"
                      disabled={isStreaming}
                      onClick={() => runCoachAction(action)}
                      className="px-2 py-1 rounded-md border border-[#39465A] bg-[#0D1422] text-[10px] text-[#C7D2E2] hover:text-white hover:border-purple-400 disabled:opacity-50 transition-colors"
                    >
                      {action.label}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="text-[#8A9BB0] text-xs mt-1">
              MAIA uses all ready course materials by default and will build a plan from your goal.
            </p>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowSources((value) => !value)}
        className="mt-3 flex items-center gap-1.5 text-[10px] text-purple-300 hover:text-white transition-colors"
      >
        <SlidersHorizontal className="w-3 h-3" />
        {showSources ? "Hide source controls" : `Manage sources (${includedCount} included)`}
        {showSources ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>

      {showSources && (
        <div className="mt-2 pt-2 border-t border-[#39465A]">
          <p className="text-[10px] text-[#8A9BB0] mb-2">
            Uncheck a source to exclude it from this session. Choose whether that exclusion should carry into future requests.
          </p>
          <label className="mb-2 flex items-center gap-2 text-[10px] text-[#C7D2E2] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberExclusions}
              onChange={(event) => setRememberExclusions(event.target.checked)}
              className="accent-purple-500"
            />
            Remember exclusions for future requests
          </label>
          {readySources.length === 0 ? (
            <a href="/files" className="text-xs text-purple-300 hover:text-white underline">
              Upload course materials in the Document Library
            </a>
          ) : (
            <div className="space-y-1.5 max-h-32 overflow-y-auto">
              {readySources.map((source) => {
                const excluded = excludedFileIds.includes(source.id);
                return (
                  <label
                    key={source.id}
                    className="flex items-center gap-2 text-xs text-[#C7D2E2] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={!excluded}
                      onChange={() => toggleExcludedFile(source.id)}
                      className="accent-purple-500"
                    />
                    <FileText className="w-3 h-3 text-[#8A9BB0] shrink-0" />
                    <span className={excluded ? "line-through text-[#667085]" : "truncate"}>{source.name}</span>
                    {!excluded && <CheckCircle2 className="w-3 h-3 text-green-400 ml-auto shrink-0" />}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}