import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "../lib/api";

export interface ExtraPracticeFlashcard {
  id: string;
  refId: string;
  front: string;
  back: string;
}

export interface ExtraPracticeQuestion {
  id: string;
  refId: string;
  question: string;
  options: string[];
  correct: number;
  explanation?: string | null;
}

interface ExtraPracticeResponse {
  pathwayId: string;
  flashcards: ExtraPracticeFlashcard[];
  questions: ExtraPracticeQuestion[];
}

/**
 * Fetches (and generates on demand) a pathway's AI-generated "extra practice"
 * flashcards + quiz questions. Shared by the pathway player (inside) and the
 * pathways list / flashcards tab (outside) so both surfaces stay in sync.
 */
export function useExtraPractice(pathwayId: string | undefined, enabled = true) {
  const queryClient = useQueryClient();
  const [generating, setGenerating] = useState(false);

  const query = useQuery<ExtraPracticeResponse>({
    queryKey: ["extra-practice", pathwayId],
    queryFn: () => api.extraPractice.listForPathway(pathwayId || ""),
    enabled: !!pathwayId && enabled,
    staleTime: 15_000,
  });

  const generate = async () => {
    if (!pathwayId || generating) return;
    setGenerating(true);

    try {
      await api.extraPractice.generate(pathwayId);
    } catch (err: any) {
      const msg = err?.message || "";
      if (msg.toLowerCase().includes("unauthorized") || msg.includes("401")) {
        toast.error("You need to be logged in to generate extra practice.");
      } else {
        toast.error(msg || "Could not generate extra practice");
      }
      setGenerating(false);
      return;
    }

    // Only celebrate once the newly generated content has actually been fetched —
    // a successful generate call doesn't guarantee the follow-up fetch succeeds.
    try {
      const refreshed = await api.extraPractice.listForPathway(pathwayId);
      queryClient.setQueryData(["extra-practice", pathwayId], refreshed);
      const hasNewContent = (refreshed?.flashcards?.length ?? 0) > 0 || (refreshed?.questions?.length ?? 0) > 0;
      if (hasNewContent) {
        toast.success("Extra practice generated!");
      } else {
        toast.error("Generation finished but no practice content came back. Please try again.");
      }
    } catch {
      toast.error("Extra practice was generated, but couldn't be loaded. Try refreshing the page.");
    } finally {
      setGenerating(false);
    }
  };

  const flashcards = query.data?.flashcards ?? [];
  const questions = query.data?.questions ?? [];

  return {
    flashcards,
    questions,
    hasContent: flashcards.length > 0 || questions.length > 0,
    isLoading: query.isLoading,
    isError: query.isError,
    generating,
    generate,
  };
}
