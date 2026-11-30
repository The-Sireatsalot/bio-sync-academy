import { useState } from "react";
import { ChevronUp, ChevronDown, GripVertical, CheckCircle2, XCircle } from "lucide-react";
import type { DragDropQuestion as DragDropQ, QuestionAnswerResult } from "../../types/nclexQuestion";
import { api } from "../../lib/api";

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export default function DragDropQuestion({
  question,
  isRevealed,
  onSubmit,
  gradeId,
}: {
  question: DragDropQ;
  isRevealed: boolean;
  onSubmit: (result: QuestionAnswerResult) => void;
  gradeId?: string;
}) {
  const [order, setOrder] = useState(() => shuffle(question.dragDrop?.items ?? []));
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [grading, setGrading] = useState(false);
  // Stores the correct order returned by the server after grading.
  // dragDrop.correctOrder is stripped from the payload before delivery.
  const [correctOrder, setCorrectOrder] = useState<string[] | null>(null);

  if (!question.dragDrop || !Array.isArray(question.dragDrop.items) || question.dragDrop.items.length === 0) {
    throw new Error("DragDrop question is missing required data fields.");
  }

  const move = (index: number, direction: -1 | 1) => {
    if (isRevealed || grading) return;
    const target = index + direction;
    if (target < 0 || target >= order.length) return;
    setOrder((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleDrop = (index: number) => {
    if (isRevealed || grading || dragIndex === null || dragIndex === index) return;
    setOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(index, 0, moved);
      return next;
    });
    setDragIndex(null);
  };

  const submit = async () => {
    if (grading) return;
    setGrading(true);
    try {
      const server = await api.nclex.gradeAnswer(gradeId ?? question.id, { order: order.map((item) => item.id) });
      const serverCorrectOrder = server.correctAnswer as string[] | undefined;
      if (serverCorrectOrder) setCorrectOrder(serverCorrectOrder);
      const summary = order.map((item) => item.text).join(" → ");
      const correctSummary = server.correct || !serverCorrectOrder
        ? undefined
        : serverCorrectOrder
            .map((id) => question.dragDrop.items.find((i) => i.id === id)?.text)
            .join(" → ");
      onSubmit({ correct: server.correct, summary, correctSummary });
    } finally {
      setGrading(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="text-[#8A9BB0] text-xs italic">
        Drag to reorder (or use the arrows), then submit your sequence.
      </p>
      <div className="space-y-2">
        {order.map((item, i) => {
          // Use server-returned correctOrder for slot highlighting; dragDrop.correctOrder is stripped.
          const isCorrectSlot = isRevealed && correctOrder !== null && item.id === correctOrder[i];
          return (
            <div
              key={item.id}
              draggable={!isRevealed && !grading}
              onDragStart={() => setDragIndex(i)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(i)}
              className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all ${
                isRevealed
                  ? isCorrectSlot
                    ? "bg-green-500/10 border-green-500/40 text-green-300"
                    : "bg-red-500/10 border-red-500/40 text-red-300"
                  : "bg-[#0D1422] border-[#1B2331] text-[#8A9BB0]"
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-[#1B2331] flex items-center justify-center text-xs font-bold text-white shrink-0">
                {i + 1}
              </span>
              {!isRevealed && <GripVertical className="w-4 h-4 shrink-0 opacity-50 cursor-grab" />}
              <span className="flex-1 text-sm leading-snug">{item.text}</span>
              {isRevealed ? (
                isCorrectSlot ? (
                  <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                )
              ) : (
                <div className="flex flex-col shrink-0">
                  <button onClick={() => move(i, -1)} disabled={i === 0 || grading} className="disabled:opacity-20 hover:text-white">
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === order.length - 1 || grading}
                    className="disabled:opacity-20 hover:text-white"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {!isRevealed && (
        <button
          onClick={submit}
          disabled={grading}
          className="w-full bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white py-3 rounded-xl font-semibold text-sm transition-colors"
        >
          Submit Order
        </button>
      )}
    </div>
  );
}
