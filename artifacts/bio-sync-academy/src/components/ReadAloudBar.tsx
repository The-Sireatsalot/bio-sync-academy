import { Volume2, Pause, Square } from "lucide-react";
import { type UseReadAloudReturn } from "../hooks/useReadAloud";

const SPEED_OPTIONS = [
  { label: "0.75×", value: 0.75 },
  { label: "1×", value: 1 },
  { label: "1.25×", value: 1.25 },
  { label: "1.5×", value: 1.5 },
];

interface ReadAloudBarProps {
  hook: UseReadAloudReturn;
}

/**
 * Compact read-aloud control bar. Returns null when SpeechSynthesis is
 * unsupported so no error is surfaced to students on those browsers.
 */
export default function ReadAloudBar({ hook }: ReadAloudBarProps) {
  const { supported, playing, paused, play, pause, stop, rate, setRate } = hook;

  if (!supported) return null;

  const isActive = playing || paused;

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 mb-5 bg-[#0D1525] border border-[#1B2331] rounded-xl">
      {/* Play / Pause toggle */}
      <button
        onClick={playing ? pause : play}
        aria-label={playing ? "Pause read-aloud" : paused ? "Resume read-aloud" : "Start read-aloud"}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
          isActive
            ? "bg-[#D1A84B]/15 text-[#D1A84B] border border-[#D1A84B]/30 hover:bg-[#D1A84B]/25"
            : "bg-[#1B2331] text-[#8A9BB0] border border-[#1B2331] hover:border-[#D1A84B]/30 hover:text-[#D1A84B]"
        }`}
      >
        {playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Volume2 className="w-4 h-4" />
        )}
        <span>{playing ? "Pause" : paused ? "Resume" : "Read Aloud"}</span>
      </button>

      {/* Stop button — only visible when active */}
      {isActive && (
        <button
          onClick={stop}
          aria-label="Stop read-aloud"
          className="p-1.5 rounded-lg border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 transition-colors"
        >
          <Square className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Spacer */}
      <div className="flex-1" />

      {/* Speed selector */}
      <div className="flex items-center gap-1.5">
        <span className="text-[#4A5568] text-xs">Speed</span>
        <select
          value={rate}
          onChange={(e) => setRate(Number(e.target.value))}
          aria-label="Playback speed"
          className="bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] text-xs rounded-lg px-2 py-1 focus:outline-none focus:border-[#D1A84B]/40 cursor-pointer hover:border-[#8A9BB0]/40 transition-colors"
        >
          {SPEED_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
