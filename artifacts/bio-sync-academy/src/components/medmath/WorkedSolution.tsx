import { useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import type { MedMathStep } from "../../../../api-server/src/lib/medMath/types";

interface WorkedSolutionProps {
  steps: MedMathStep[];
  /** Expanded by default when the student got the answer wrong. */
  defaultExpanded?: boolean;
}

export default function WorkedSolution({ steps, defaultExpanded = false }: WorkedSolutionProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!steps || steps.length === 0) return null;

  return (
    <div className="mt-4 border border-[#1B2331] rounded-xl overflow-hidden">
      <button
        onClick={() => setExpanded(e => !e)}
        className="w-full flex items-center justify-between px-4 py-3 bg-[#0D1422] hover:bg-[#1B2331]/60 transition-colors text-left"
      >
        <span className="text-sm font-semibold text-[#D1A84B]">Worked Solution</span>
        {expanded
          ? <ChevronDown className="w-4 h-4 text-[#8A9BB0]" />
          : <ChevronRight className="w-4 h-4 text-[#8A9BB0]" />
        }
      </button>

      {expanded && (
        <div className="bg-[#070B14] px-4 py-4 space-y-4">
          {steps.map((step, i) => (
            <div key={i} className="flex gap-3">
              <div className="shrink-0 w-7 h-7 rounded-full bg-[#D1A84B]/15 border border-[#D1A84B]/30 flex items-center justify-center text-xs font-bold text-[#D1A84B]">
                {i + 1}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-white mb-0.5">{step.label}</p>
                <p className="text-xs text-[#8A9BB0] mb-1.5">{step.description}</p>
                {step.calculation && (
                  <code className="block text-xs font-mono bg-[#1B2331] rounded-lg px-3 py-2 text-[#D1A84B] whitespace-pre-wrap break-all mb-1">
                    {step.calculation}
                  </code>
                )}
                {step.result && (
                  <p className="text-xs text-green-400 font-mono font-medium">= {step.result}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
