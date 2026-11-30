export type OptionState = "idle" | "selected" | "correct" | "incorrect" | "missed" | "muted";

export function optionClass(state: OptionState): string {
  switch (state) {
    case "correct":
      return "bg-green-500/10 border-green-500/40 text-green-300";
    case "incorrect":
      return "bg-red-500/10 border-red-500/40 text-red-300";
    case "missed":
      return "bg-amber-500/10 border-amber-500/40 text-amber-300";
    case "selected":
      return "bg-[#D1A84B]/10 border-[#D1A84B]/50 text-white";
    case "muted":
      return "bg-[#070B14] border-[#1B2331] text-[#4A5568] cursor-default";
    default:
      return "bg-[#0D1422] border-[#1B2331] hover:border-[#D1A84B]/40 text-[#8A9BB0] hover:text-white cursor-pointer";
  }
}

export function parseOption(raw: string): { letter: string; text: string } {
  return { letter: raw[0], text: raw.slice(3).trim() };
}
