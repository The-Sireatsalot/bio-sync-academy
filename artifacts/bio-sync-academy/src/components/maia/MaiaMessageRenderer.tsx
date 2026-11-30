import { useMemo, useState, type ElementType } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  GitBranch,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  X,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  maiaBlockSchema,
  maiaSourceRefSchema,
  type MaiaBlock,
  type MaiaSourceRef,
} from "@workspace/api-zod/maia";
import type { MaiaLearningState } from "../../contexts/MaiaContext";

type RendererState = Record<string, MaiaLearningState>;

type MaiaMessageRendererProps = {
  content?: string;
  blocks?: readonly unknown[];
  citations?: readonly unknown[];
  learningState?: RendererState;
  onLearningStateChange?: (blockId: string, update: Partial<MaiaLearningState>) => void;
  onFollowUp?: (text: string) => void;
  onIllustrationRetry?: () => void;
  onIllustrationCancel?: () => void;
  compact?: boolean;
  messageKey?: string;
};

const fallbackClass =
  "rounded-xl border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200";

function renderInline(text: string): React.ReactNode[] {
  const tokenPattern = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  const parts = text.split(tokenPattern);
  return parts.map((part, index) => {
    if (part.startsWith("`") && part.endsWith("`")) {
      return (
        <code key={index} className="rounded bg-[#070B14] px-1.5 py-0.5 font-mono text-[0.9em] text-purple-200">
          {part.slice(1, -1)}
        </code>
      );
    }
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      return <strong key={index} className="font-semibold text-white">{part.slice(2, -2)}</strong>;
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      return <em key={index}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function MarkdownContent({ markdown, compact = false }: { markdown: string; compact?: boolean }) {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const elements: React.ReactNode[] = [];
  let index = 0;
  let listItems: { ordered: boolean; text: string }[] = [];
  let codeLines: string[] | null = null;

  const flushList = () => {
    if (!listItems.length) return;
    const ordered = listItems[0].ordered;
    const List = ordered ? "ol" : "ul";
    elements.push(
      <List key={`list-${elements.length}`} className={`my-2 space-y-1.5 pl-5 ${ordered ? "list-decimal" : "list-disc"}`}>
        {listItems.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item.text)}</li>)}
      </List>,
    );
    listItems = [];
  };

  const flushCode = () => {
    if (codeLines === null) return;
    elements.push(
      <pre key={`code-${elements.length}`} className="my-2 overflow-x-auto rounded-lg border border-[#1B2331] bg-[#070B14] p-3 text-xs text-slate-200">
        <code>{codeLines.join("\n")}</code>
      </pre>,
    );
    codeLines = null;
  };

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim().startsWith("```")) {
      flushList();
      if (codeLines === null) codeLines = [];
      else flushCode();
      index += 1;
      while (index < lines.length && codeLines !== null && !lines[index].trim().startsWith("```")) {
        codeLines.push(lines[index]);
        index += 1;
      }
      if (index < lines.length && lines[index].trim().startsWith("```")) {
        index += 1;
        flushCode();
      }
      continue;
    }
    if (codeLines !== null) {
      codeLines.push(line);
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.+)$/);
    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    const quote = line.match(/^\s*>\s?(.*)$/);

    if (heading) {
      flushList();
      const level = heading[1].length;
      const Heading = (`h${Math.min(level + 1, 5)}`) as ElementType;
      elements.push(
        <Heading key={`heading-${elements.length}`} className={`mt-3 first:mt-0 font-semibold text-white ${level === 1 ? "text-base" : "text-sm"}`}>
          {renderInline(heading[2])}
        </Heading>,
      );
    } else if (unordered || ordered) {
      listItems.push({ ordered: Boolean(ordered), text: (unordered ?? ordered)![1] });
    } else if (quote) {
      flushList();
      elements.push(
        <blockquote key={`quote-${elements.length}`} className="my-2 border-l-2 border-purple-400/50 pl-3 italic text-slate-300">
          {renderInline(quote[1])}
        </blockquote>,
      );
    } else if (!line.trim()) {
      flushList();
      elements.push(<div key={`space-${elements.length}`} className="h-1" aria-hidden="true" />);
    } else {
      flushList();
      const tableHeader = line.match(/^\s*\|?(.*?)\|?\s*$/);
      const next = lines[index + 1];
      const separator = next?.match(/^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/);
      if (tableHeader && separator && line.includes("|")) {
        const headers = tableHeader[1].split("|").map(cell => cell.trim()).filter(Boolean);
        const rows: string[][] = [];
        index += 2;
        while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
          rows.push(lines[index].replace(/^\s*\||\|\s*$/g, "").split("|").map(cell => cell.trim()));
          index += 1;
        }
        elements.push(
          <div key={`md-table-${elements.length}`} className="my-2 overflow-x-auto rounded-lg border border-[#1B2331]">
            <table className="min-w-full text-left text-xs">
              <thead className="bg-[#1B2331]/60 text-white">
                <tr>{headers.map((header, headerIndex) => <th key={headerIndex} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">{renderInline(header)}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-[#1B2331]">
                {rows.map((row, rowIndex) => (
                  <tr key={rowIndex} className="text-slate-300">
                    {headers.map((_, cellIndex) => <td key={cellIndex} className="min-w-[8rem] px-3 py-2 align-top">{renderInline(row[cellIndex] ?? "")}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        continue;
      }
      elements.push(<p key={`paragraph-${elements.length}`} className="m-0 leading-relaxed">{renderInline(line)}</p>);
    }
    index += 1;
  }
  flushList();
  flushCode();

  return <div className={`maia-markdown space-y-1 ${compact ? "text-xs" : "text-sm"}`}>{elements}</div>;
}

function SourceRow({ source }: { source: MaiaSourceRef }) {
  const [expanded, setExpanded] = useState(false);
  const pageLabel = source.pageStart
    ? source.pageEnd && source.pageEnd !== source.pageStart
      ? `pp. ${source.pageStart}–${source.pageEnd}`
      : `p. ${source.pageStart}`
    : null;
  return (
    <div className="rounded-lg border border-[#1B2331] bg-[#070B14]/60">
      <button
        type="button"
        onClick={() => setExpanded(value => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[11px] text-slate-300 hover:text-white"
      >
        <FileText className="h-3.5 w-3.5 shrink-0 text-purple-300" />
        <span className="min-w-0 flex-1 truncate">{source.label}</span>
        {pageLabel && <span className="shrink-0 text-slate-500">{pageLabel}</span>}
        {expanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
      </button>
      {expanded && (
        <div className="space-y-1 border-t border-[#1B2331] px-2.5 py-2 text-[11px] text-slate-400">
          {source.section && <p><span className="text-slate-500">Section:</span> {source.section}</p>}
          {source.excerpt && <p className="leading-relaxed">{source.excerpt}</p>}
          {source.fileId && <p className="text-slate-500">Source file: {source.fileId}</p>}
        </div>
      )}
    </div>
  );
}

function Sources({ sources, label = "Sources" }: { sources: MaiaSourceRef[]; label?: string }) {
  if (!sources.length) return null;
  return (
    <div className="mt-3 space-y-1.5" aria-label={label}>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
        <ExternalLink className="h-3 w-3" /> {label}
      </div>
      {sources.map(source => <SourceRow key={source.id} source={source} />)}
    </div>
  );
}

function QuizBlock({
  block,
  state,
  onChange,
  onFollowUp,
}: {
  block: Extract<MaiaBlock, { kind: "quiz" }>;
  state: MaiaLearningState;
  onChange: (update: Partial<MaiaLearningState>) => void;
  onFollowUp?: (text: string) => void;
}) {
  const submitted = Boolean(state.submitted);
  const selected = state.selectedOptionId;
  const correct = selected === block.correctOptionId;
  return (
    <section className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-3" aria-label="Quiz">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-purple-200"><CircleHelp className="h-4 w-4" /> Check your understanding</div>
      <p className="mb-3 text-sm font-medium leading-relaxed text-white">{block.prompt}</p>
      <div className="space-y-2">
        {block.options.map(option => {
          const isSelected = selected === option.id;
          const isCorrect = submitted && option.id === block.correctOptionId;
          return (
            <button
              key={option.id}
              type="button"
              disabled={submitted}
              onClick={() => onChange({ selectedOptionId: option.id })}
              className={`flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                isCorrect ? "border-green-400/50 bg-green-500/10 text-green-100"
                  : isSelected ? "border-purple-400/60 bg-purple-500/15 text-white"
                    : "border-[#1B2331] bg-[#070B14]/60 text-slate-300 hover:border-purple-400/40 hover:text-white"
              } disabled:cursor-default`}
            >
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-current text-[10px]">{isCorrect ? <Check className="h-3 w-3" /> : ""}</span>
              <span>{option.label}</span>
            </button>
          );
        })}
      </div>
      {!submitted ? (
        <button
          type="button"
          disabled={!selected}
          onClick={() => onChange({ submitted: true })}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-2 text-xs font-semibold text-white hover:bg-purple-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <ClipboardCheck className="h-3.5 w-3.5" /> Check answer
        </button>
      ) : (
        <div className={`mt-3 rounded-lg border px-3 py-2 text-xs ${correct ? "border-green-500/25 bg-green-500/10 text-green-100" : "border-amber-500/25 bg-amber-500/10 text-amber-100"}`}>
          <p className="font-semibold">{correct ? "Correct." : "Not quite."}</p>
          {block.rationale && <p className="mt-1 leading-relaxed">{block.rationale}</p>}
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => onChange({ selectedOptionId: undefined, submitted: false })} className="inline-flex items-center gap-1 text-[11px] font-semibold hover:text-white">
              <RotateCcw className="h-3 w-3" /> Try again
            </button>
            {onFollowUp && (
              <button type="button" onClick={() => onFollowUp(`Explain the answer to this quiz: ${block.prompt}`)} className="inline-flex items-center gap-1 text-[11px] font-semibold hover:text-white">
                <Sparkles className="h-3 w-3" /> Ask MAIA about it
              </button>
            )}
          </div>
        </div>
      )}
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function FlashcardBlock({
  block,
  state,
  onChange,
  onFollowUp,
}: {
  block: Extract<MaiaBlock, { kind: "flashcard" }>;
  state: MaiaLearningState;
  onChange: (update: Partial<MaiaLearningState>) => void;
  onFollowUp?: (text: string) => void;
}) {
  const revealed = Boolean(state.revealed);
  const completed = Boolean(state.completed);
  return (
    <section className="rounded-xl border border-[#D1A84B]/30 bg-[#D1A84B]/5 p-3" aria-label="Flashcard">
      <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#D1A84B]">
        <span className="flex items-center gap-1.5"><Eye className="h-3.5 w-3.5" /> Flashcard</span>
        <span className="text-[10px] text-slate-500">{completed ? "Completed" : revealed ? "Answer revealed" : "1 card"}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Flashcard progress"
        aria-valuemin={0}
        aria-valuemax={1}
        aria-valuenow={completed ? 1 : 0}
        className="mb-2 h-1 overflow-hidden rounded-full bg-[#1B2331]"
      >
        <div className="h-full rounded-full bg-[#D1A84B] transition-all" style={{ width: completed ? "100%" : "0%" }} />
      </div>
      <button type="button" onClick={() => onChange({ revealed: !revealed })} className="w-full rounded-lg border border-[#1B2331] bg-[#070B14]/70 p-4 text-left hover:border-[#D1A84B]/40">
        <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wider text-slate-500">{revealed ? "Answer" : "Prompt"}</span>
        <span className="block text-sm leading-relaxed text-white">{revealed ? block.back : block.front}</span>
      </button>
      <div className="mt-3 flex flex-wrap gap-2">
        {!revealed && <button type="button" onClick={() => onChange({ revealed: true })} className="rounded-lg bg-[#D1A84B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#b8923d]">Reveal answer</button>}
        {revealed && !completed && <button type="button" onClick={() => onChange({ completed: true })} className="inline-flex items-center gap-1.5 rounded-lg bg-green-600/80 px-3 py-2 text-xs font-semibold text-white hover:bg-green-600"><CheckCircle2 className="h-3.5 w-3.5" /> Mark complete</button>}
        {completed && onFollowUp && <button type="button" onClick={() => onFollowUp(`Give me another flashcard about: ${block.front}`)} className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B2331] px-3 py-2 text-xs font-semibold text-slate-300 hover:text-white"><Sparkles className="h-3.5 w-3.5" /> Another card</button>}
      </div>
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function TableBlock({ block }: { block: Extract<MaiaBlock, { kind: "table" }> }) {
  return (
    <section className="rounded-xl border border-[#1B2331] bg-[#070B14]/50 p-3" aria-label={block.caption ?? "Table"}>
      {block.caption && <h3 className="mb-2 text-sm font-semibold text-white">{block.caption}</h3>}
      <div className="overflow-x-auto rounded-lg border border-[#1B2331]">
        <table className="min-w-full text-left text-xs">
          <thead className="bg-[#1B2331]/60 text-white"><tr>{block.columns.map(column => <th key={column.id} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold">{column.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-[#1B2331]">
            {block.rows.map(row => <tr key={row.id} className="text-slate-300">{block.columns.map((column, index) => <td key={column.id} className="min-w-[8rem] px-3 py-2 align-top">{row.cells[index]}</td>)}</tr>)}
          </tbody>
        </table>
      </div>
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function StudyPlanBlock({
  block,
  state,
  onChange,
  onFollowUp,
}: {
  block: Extract<MaiaBlock, { kind: "study_plan" }>;
  state: MaiaLearningState;
  onChange: (update: Partial<MaiaLearningState>) => void;
  onFollowUp?: (text: string) => void;
}) {
  const completed = new Set(state.completedStepIds ?? []);
  const totalMinutes = block.steps.reduce((sum, step) => sum + (step.minutes ?? 0), 0);
  const next = block.steps.find(step => !completed.has(step.id));
  return (
    <section className="rounded-xl border border-blue-500/25 bg-blue-500/5 p-3" aria-label="Study plan">
      <div className="flex items-start justify-between gap-3">
        <div><h3 className="text-sm font-semibold text-white">{block.title}</h3><p className="mt-1 text-[11px] text-slate-400">{block.steps.length} steps{totalMinutes ? ` · about ${totalMinutes} minutes` : ""}</p></div>
        <GitBranch className="h-4 w-4 shrink-0 text-blue-300" />
      </div>
      <ol className="mt-3 space-y-2">
        {block.steps.map((step, index) => {
          const done = completed.has(step.id);
          return (
            <li key={step.id} className={`flex gap-2.5 rounded-lg border px-2.5 py-2 ${done ? "border-green-500/20 bg-green-500/5" : "border-[#1B2331] bg-[#070B14]/50"}`}>
              <button type="button" aria-label={`${done ? "Mark incomplete" : "Mark complete"}: ${step.title}`} aria-pressed={done} onClick={() => {
                const updated = new Set(completed);
                if (done) updated.delete(step.id); else updated.add(step.id);
                onChange({ completedStepIds: [...updated] });
              }} className={`mt-0.5 h-5 w-5 shrink-0 rounded-full border text-[10px] ${done ? "border-green-400 bg-green-500 text-white" : "border-slate-500 text-transparent hover:border-blue-300"}`}>
                {done ? <Check className="mx-auto h-3 w-3" /> : index + 1}
              </button>
              <div className="min-w-0 flex-1"><p className={`text-xs font-semibold ${done ? "text-green-200 line-through" : "text-white"}`}>{step.title}{step.minutes ? <span className="ml-1 text-[10px] font-normal text-slate-500">· {step.minutes} min</span> : ""}</p><p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">{step.description}</p></div>
            </li>
          );
        })}
      </ol>
      {next && onFollowUp && <button type="button" onClick={() => onFollowUp(`Help me start the next study-plan step: ${next.title}. ${next.description}`)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600/80 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-600"><ArrowRight className="h-3.5 w-3.5" /> Start next step</button>}
      {!next && <p className="mt-3 flex items-center gap-1.5 text-xs font-semibold text-green-300"><CheckCircle2 className="h-3.5 w-3.5" /> Plan complete</p>}
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function DiagramBlock({ block }: { block: Extract<MaiaBlock, { kind: "diagram" }> }) {
  const nodeById = useMemo(() => new Map(block.nodes.map(node => [node.id, node])), [block.nodes]);
  return (
    <section className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-3" aria-label={`Diagram: ${block.title}`} data-testid={`diagram-${block.id}`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><GitBranch className="h-4 w-4 text-cyan-300" /> {block.title}</h3>
      {block.caption && <p className="mt-1 text-xs text-cyan-100/80">{block.caption}</p>}
      <p className="sr-only">{block.altText}</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {block.nodes.map(node => (
          <div key={node.id} className="rounded-lg border border-cyan-500/20 bg-[#070B14]/60 p-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-semibold text-cyan-100">{node.label}</p>
              {node.date && <span className="shrink-0 text-[10px] font-medium text-cyan-300">{node.date}</span>}
            </div>
            {node.group && <p className="mt-1 text-[10px] uppercase tracking-wide text-slate-500">{node.group}</p>}
            {node.detail && <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{node.detail}</p>}
            {block.edges.filter(edge => edge.from === node.id).map(edge => <p key={`${edge.from}-${edge.to}`} className="mt-2 flex items-center gap-1 text-[10px] text-cyan-200"><ArrowRight className="h-3 w-3" /> {edge.label ?? "leads to"} {nodeById.get(edge.to)?.label ?? edge.to}</p>)}
          </div>
        ))}
      </div>
      <details className="mt-3 rounded-lg border border-cyan-500/15 bg-[#070B14]/40 p-2" open>
        <summary className="cursor-pointer text-[11px] font-semibold text-cyan-100">Text outline</summary>
        <ol className="mt-2 space-y-2" aria-label="Diagram text alternative">
          {block.nodes.map(node => <li key={node.id} className="text-xs text-slate-300"><span className="font-semibold text-cyan-100">{node.date ? `${node.date}: ` : ""}{node.label}</span>{node.detail && <span className="block mt-1 text-[11px] text-slate-400">{node.detail}</span>}{block.edges.filter(edge => edge.from === node.id).map(edge => <span key={`${edge.from}-${edge.to}`} className="block mt-1 text-[10px] text-cyan-200">→ {edge.label ? `${edge.label}: ` : ""}{nodeById.get(edge.to)?.label ?? edge.to}</span>)}</li>)}
        </ol>
      </details>
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function IllustrationBlock({
  block,
  onRetry,
  onCancel,
}: {
  block: Extract<MaiaBlock, { kind: "illustration" }>;
  onRetry?: () => void;
  onCancel?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const unavailable = block.status === "error" || block.status === "cancelled" || imageFailed;
  return (
    <section className="rounded-xl border border-purple-500/25 bg-purple-500/5 p-3" aria-label={`Illustration: ${block.prompt}`} data-testid={`illustration-${block.id}`}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white"><ImageIcon className="h-4 w-4 text-purple-300" /> Illustration</h3>
        <span className="rounded-full border border-purple-400/30 px-2 py-0.5 text-[10px] font-medium text-purple-200">{block.attributionLabel}</span>
      </div>
      <p className="mt-2 text-xs text-slate-300">{block.altText}</p>
      {block.status === "loading" && (
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-purple-500/20 bg-[#070B14]/60 p-3 text-xs text-purple-200" role="status">
          <Loader2 className="h-4 w-4 animate-spin" /> Creating a bounded educational illustration…
          {onCancel && <button type="button" onClick={onCancel} className="ml-auto rounded-md border border-[#1B2331] px-2 py-1 text-[11px] font-semibold text-slate-300 hover:text-white">Cancel</button>}
        </div>
      )}
      {block.status === "ready" && block.imageDataUrl && !unavailable && (
        <>
          <button type="button" className="group relative mt-3 block w-full overflow-hidden rounded-lg border border-purple-500/20 bg-[#070B14]" onClick={() => setExpanded(true)} aria-label="Expand illustration">
            <img src={block.imageDataUrl} alt={block.altText} onError={() => setImageFailed(true)} className="max-h-96 w-full object-contain transition-transform group-hover:scale-[1.01]" />
            <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-md bg-[#070B14]/80 px-2 py-1 text-[10px] font-semibold text-white"><Maximize2 className="h-3 w-3" /> Expand</span>
          </button>
          {expanded && (
            <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label={`Expanded illustration: ${block.prompt}`} onClick={() => setExpanded(false)}>
              <div className="relative max-h-full max-w-4xl rounded-xl border border-[#1B2331] bg-[#0D1422] p-3" onClick={event => event.stopPropagation()}>
                <button type="button" onClick={() => setExpanded(false)} aria-label="Close expanded illustration" className="absolute right-3 top-3 z-10 rounded-lg bg-[#070B14]/80 p-2 text-white"><X className="h-4 w-4" /></button>
                <img src={block.imageDataUrl} alt={block.altText} className="max-h-[85vh] max-w-full object-contain" />
              </div>
            </div>
          )}
        </>
      )}
      {unavailable && (
        <div className={fallbackClass} role="status">
          <p className="font-semibold">{block.errorMessage ?? "This illustration is not available."}</p>
          {block.retryable && onRetry && <button type="button" onClick={onRetry} className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-[#1B2331] px-2.5 py-1.5 text-xs font-semibold text-white"><RotateCcw className="h-3 w-3" /> Retry illustration</button>}
        </div>
      )}
      <Sources sources={block.sourceRefs} />
    </section>
  );
}

function BlockFallback({ block }: { block: unknown }) {
  const kind = typeof block === "object" && block !== null && "kind" in block && typeof block.kind === "string" ? block.kind : "unknown";
  return <div className={fallbackClass} role="status"><span className="font-semibold">Learning resource unavailable.</span> This {kind} block could not be displayed safely.</div>;
}

function BlockRenderer({
  block,
  state,
  onChange,
  onFollowUp,
  onIllustrationRetry,
  onIllustrationCancel,
}: {
  block: unknown;
  state: MaiaLearningState;
  onChange: (update: Partial<MaiaLearningState>) => void;
  onFollowUp?: (text: string) => void;
  onIllustrationRetry?: () => void;
  onIllustrationCancel?: () => void;
}) {
  const parsed = maiaBlockSchema.safeParse(block);
  if (!parsed.success) return <BlockFallback block={block} />;
  const valid = parsed.data;
  if (valid.state !== "ready") return <BlockFallback block={valid} />;
  switch (valid.kind) {
    case "markdown": return <div className="rounded-xl border border-[#1B2331] bg-[#070B14]/30 p-3"><MarkdownContent markdown={valid.markdown} /><Sources sources={valid.sourceRefs} /></div>;
    case "quiz": return <QuizBlock block={valid} state={state} onChange={onChange} onFollowUp={onFollowUp} />;
    case "flashcard": return <FlashcardBlock block={valid} state={state} onChange={onChange} onFollowUp={onFollowUp} />;
    case "table": return <TableBlock block={valid} />;
    case "study_plan": return <StudyPlanBlock block={valid} state={state} onChange={onChange} onFollowUp={onFollowUp} />;
    case "diagram": return <DiagramBlock block={valid} />;
    case "illustration": return <IllustrationBlock block={valid} onRetry={onIllustrationRetry} onCancel={onIllustrationCancel} />;
    default: return <BlockFallback block={valid} />;
  }
}

export default function MaiaMessageRenderer({
  content = "",
  blocks = [],
  citations = [],
  learningState = {},
  onLearningStateChange,
  onFollowUp,
  onIllustrationRetry,
  onIllustrationCancel,
  compact = false,
  messageKey = "message",
}: MaiaMessageRendererProps) {
  const safeCitations = citations.flatMap(item => {
    const parsed = maiaSourceRefSchema.safeParse(item);
    return parsed.success ? [parsed.data as MaiaSourceRef] : [];
  });
  const hasContent = Boolean(content.trim());
  const hasBlocks = blocks.length > 0;
  if (!hasContent && !hasBlocks && !safeCitations.length) return null;
  return (
    <div className="space-y-3">
      {hasContent && <MarkdownContent markdown={content} compact={compact} />}
      {hasContent && <Sources sources={safeCitations} label="Sources for this explanation" />}
      {blocks.map((block, index) => {
        const rawBlockId = typeof block === "object" && block !== null && "id" in block && typeof block.id === "string" ? block.id : `unknown-${index}`;
        const blockId = `${messageKey}:${rawBlockId}`;
        return <BlockRenderer key={blockId} block={block} state={learningState[blockId] ?? {}} onChange={update => onLearningStateChange?.(blockId, update)} onFollowUp={onFollowUp} onIllustrationRetry={onIllustrationRetry} onIllustrationCancel={onIllustrationCancel} />;
      })}
      {!hasContent && !hasBlocks && <Sources sources={safeCitations} />}
    </div>
  );
}

export { MarkdownContent, Sources };