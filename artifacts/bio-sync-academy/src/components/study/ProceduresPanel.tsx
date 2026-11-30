import { useState } from "react";
import { ChevronRight, ChevronDown } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "../../lib/api";
import { useMaiaPageContext } from "../../contexts/MaiaContext";

interface ProcedureCategory {
  id: string;
  title: string;
  icon: string;
  procedureCount: number;
}

interface Procedure {
  id: string;
  title: string;
  steps: string[];
  complications?: string[];
  keyPoints?: string;
}

export default function ProceduresPanel() {
  const [selectedCategory, setSelectedCategory] = useState<ProcedureCategory | null>(null);
  const [expandedProc, setExpandedProc] = useState<string | null>(null);

  const { data: categories, isLoading: catsLoading } = useQuery<ProcedureCategory[]>({
    queryKey: ["procedures_cats"],
    queryFn: () => api.procedures.categories(),
  });

  const { data: procedures, isLoading: procsLoading } = useQuery<Procedure[]>({
    queryKey: ["procedures", selectedCategory?.id],
    queryFn: () => api.procedures.category(selectedCategory!.id),
    enabled: !!selectedCategory,
  });

  // Expose the current procedure view to MAIA for "Use what I'm looking at".
  const expandedProcTitle = procedures?.find(p => p.id === expandedProc)?.title;
  useMaiaPageContext(
    expandedProcTitle
      ? `I'm reviewing the "${expandedProcTitle}" nursing procedure${
          selectedCategory ? ` under ${selectedCategory.title}` : ""
        }. Can you walk me through the steps, key points, and potential complications?`
      : selectedCategory
      ? `I'm browsing ${selectedCategory.title} nursing procedures. Can you help me understand these procedures and what to focus on?`
      : "I'm browsing the nursing procedures library in Bio-Sync Academy. Can you help me study clinical procedures?"
  );

  return (
    <div>
      {selectedCategory && (
        <div className="flex items-center gap-2 text-sm text-[#8A9BB0] mb-6">
          <button onClick={() => setSelectedCategory(null)} className="hover:text-white transition-colors">
            Categories
          </button>
          <ChevronRight className="w-4 h-4" />
          <span className="text-[#D1A84B] font-medium">{selectedCategory.title}</span>
        </div>
      )}

      {!selectedCategory ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          {catsLoading
            ? [1, 2, 3, 4, 5].map(i => (
                <div key={i} className="h-24 bg-[#0D1422] border border-[#1B2331] rounded-2xl animate-pulse" />
              ))
            : categories?.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setSelectedCategory(cat)}
                  className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 text-left hover:border-[#D1A84B]/50 transition-colors group flex items-center justify-between"
                >
                  <div>
                    <span className="text-white font-medium group-hover:text-[#D1A84B] transition-colors block">
                      {cat.title}
                    </span>
                    <span className="text-[#8A9BB0] text-xs mt-1 block">
                      {cat.procedureCount} procedure{cat.procedureCount !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-[#8A9BB0] group-hover:text-[#D1A84B] shrink-0" />
                </button>
              ))}
        </div>
      ) : (
        <div className="space-y-4">
          {procsLoading ? (
            <div className="text-center text-[#8A9BB0] py-12">Loading procedures...</div>
          ) : !procedures || procedures.length === 0 ? (
            <div className="text-center text-[#8A9BB0] py-12 bg-[#0D1422] rounded-2xl border border-[#1B2331]">
              No procedures found in this category.
            </div>
          ) : (
            procedures.map(proc => {
              const isExpanded = expandedProc === proc.id;
              return (
                <div key={proc.id} className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden">
                  <button
                    onClick={() => setExpandedProc(isExpanded ? null : proc.id)}
                    className="w-full text-left p-6 flex items-center justify-between hover:bg-[#1B2331]/30 transition-colors"
                  >
                    <span className="text-lg font-bold text-white">{proc.title}</span>
                    {isExpanded
                      ? <ChevronDown className="w-5 h-5 text-[#D1A84B]" />
                      : <ChevronRight className="w-5 h-5 text-[#8A9BB0]" />
                    }
                  </button>

                  {isExpanded && (
                    <div className="p-6 pt-0 border-t border-[#1B2331] bg-[#070B14]/50">
                      {proc.keyPoints && (
                        <div className="mb-6 mt-4">
                          <h4 className="text-sm font-bold text-[#D1A84B] uppercase tracking-wider mb-2">Key Points</h4>
                          <p className="text-[#8A9BB0] leading-relaxed bg-[#1B2331]/20 p-4 rounded-xl border border-[#1B2331]/50">
                            {proc.keyPoints}
                          </p>
                        </div>
                      )}

                      {proc.steps && proc.steps.length > 0 && (
                        <div className="mb-6">
                          <h4 className="text-sm font-bold text-white mb-3">Steps</h4>
                          <div className="space-y-3">
                            {proc.steps.map((step, idx) => (
                              <div key={idx} className="flex gap-3 text-[#8A9BB0]">
                                <div className="flex-shrink-0 w-6 h-6 rounded-full bg-[#1B2331] text-white flex items-center justify-center text-xs font-bold">
                                  {idx + 1}
                                </div>
                                <p className="pt-0.5">{step}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {proc.complications && proc.complications.length > 0 && (
                        <div>
                          <h4 className="text-sm font-bold text-white mb-2">Potential Complications</h4>
                          <ul className="flex flex-wrap gap-2">
                            {proc.complications.map((comp, idx) => (
                              <li
                                key={idx}
                                className="bg-red-500/10 text-red-400 text-xs px-3 py-1 rounded-full border border-red-500/20"
                              >
                                {comp}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
