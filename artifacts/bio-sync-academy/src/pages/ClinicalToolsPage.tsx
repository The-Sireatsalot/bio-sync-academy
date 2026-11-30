import PageMeta from "../components/PageMeta";
import { useState } from "react";
import { Calculator, Stethoscope, Droplets, Activity, Heart, Baby, ChevronDown, ChevronUp, RotateCcw, CheckCircle2 } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useMaiaPageContext } from "../contexts/MaiaContext";

interface CalcInput {
  key: string;
  label: string;
  type: "number" | "select";
  options?: { value: string; label: string }[] | number[];
}

interface CalcDef {
  id: string;
  name: string;
  description: string;
  icon: React.ElementType;
  iconColor: string;
  iconBg: string;
  inputs: CalcInput[];
}

const CALCULATORS: CalcDef[] = [
  {
    id: "iv-drip-rate",
    name: "IV Drip Rate",
    description: "Calculate drops per minute for IV infusions",
    icon: Droplets,
    iconColor: "text-blue-400",
    iconBg: "bg-blue-500/10",
    inputs: [
      { key: "volume_ml", label: "Volume (mL)", type: "number" },
      { key: "time_hours", label: "Time (hours)", type: "number" },
      {
        key: "drop_factor",
        label: "Drop Factor (gtt/mL)",
        type: "select",
        options: [
          { value: "10", label: "10 gtt/mL (Macro)" },
          { value: "15", label: "15 gtt/mL (Macro)" },
          { value: "20", label: "20 gtt/mL (Macro)" },
          { value: "60", label: "60 gtt/mL (Micro)" },
        ],
      },
    ],
  },
  {
    id: "bmi",
    name: "BMI Calculator",
    description: "Body Mass Index with weight classification",
    icon: Activity,
    iconColor: "text-green-400",
    iconBg: "bg-green-500/10",
    inputs: [
      { key: "weight_kg", label: "Weight (kg)", type: "number" },
      { key: "height_cm", label: "Height (cm)", type: "number" },
    ],
  },
  {
    id: "gfr",
    name: "eGFR Calculator",
    description: "Estimate glomerular filtration rate (CKD-EPI)",
    icon: Stethoscope,
    iconColor: "text-purple-400",
    iconBg: "bg-purple-500/10",
    inputs: [
      { key: "creatinine", label: "Serum Creatinine (mg/dL)", type: "number" },
      { key: "age", label: "Age (years)", type: "number" },
      { key: "weight_kg", label: "Weight (kg)", type: "number" },
      {
        key: "sex",
        label: "Sex",
        type: "select",
        options: [
          { value: "1", label: "Male" },
          { value: "0", label: "Female" },
        ],
      },
    ],
  },
  {
    id: "dosage",
    name: "Medication Dosage",
    description: "Calculate volume to administer",
    icon: Calculator,
    iconColor: "text-[#D1A84B]",
    iconBg: "bg-[#D1A84B]/10",
    inputs: [
      { key: "ordered_dose", label: "Ordered Dose (mg)", type: "number" },
      { key: "available_dose", label: "Available Dose (mg)", type: "number" },
      { key: "available_volume", label: "Available Volume (mL)", type: "number" },
    ],
  },
  {
    id: "map",
    name: "Mean Arterial Pressure",
    description: "Calculate MAP from systolic and diastolic BP",
    icon: Heart,
    iconColor: "text-red-400",
    iconBg: "bg-red-500/10",
    inputs: [
      { key: "systolic", label: "Systolic BP (mmHg)", type: "number" },
      { key: "diastolic", label: "Diastolic BP (mmHg)", type: "number" },
    ],
  },
  {
    id: "apgar",
    name: "Apgar Score",
    description: "Neonatal assessment at 1 and 5 minutes",
    icon: Baby,
    iconColor: "text-pink-400",
    iconBg: "bg-pink-500/10",
    inputs: [
      {
        key: "appearance",
        label: "Appearance (color)",
        type: "select",
        options: [
          { value: "0", label: "0 — Blue/pale all over" },
          { value: "1", label: "1 — Body pink, extremities blue" },
          { value: "2", label: "2 — Completely pink" },
        ],
      },
      {
        key: "pulse",
        label: "Pulse (HR)",
        type: "select",
        options: [
          { value: "0", label: "0 — Absent" },
          { value: "1", label: "1 — < 100 bpm" },
          { value: "2", label: "2 — ≥ 100 bpm" },
        ],
      },
      {
        key: "grimace",
        label: "Grimace (reflex)",
        type: "select",
        options: [
          { value: "0", label: "0 — No response" },
          { value: "1", label: "1 — Grimace" },
          { value: "2", label: "2 — Cry/cough/sneeze" },
        ],
      },
      {
        key: "activity",
        label: "Activity (muscle tone)",
        type: "select",
        options: [
          { value: "0", label: "0 — Limp" },
          { value: "1", label: "1 — Some flexion" },
          { value: "2", label: "2 — Active motion" },
        ],
      },
      {
        key: "respiration",
        label: "Respiration",
        type: "select",
        options: [
          { value: "0", label: "0 — Absent" },
          { value: "1", label: "1 — Weak/irregular" },
          { value: "2", label: "2 — Strong cry" },
        ],
      },
    ],
  },
];

function getDefaultInputs(calc: CalcDef): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const inp of calc.inputs) {
    if (inp.type === "select" && inp.options && inp.options.length > 0) {
      const first = inp.options[0];
      defaults[inp.key] = typeof first === "object" ? first.value : String(first);
    } else {
      defaults[inp.key] = "";
    }
  }
  return defaults;
}

function formatResult(result: Record<string, unknown>): { primary: string; secondary?: string } {
  if ("drips_per_min" in result) {
    return { primary: `${result.drips_per_min} gtt/min`, secondary: result.interpretation as string };
  }
  if ("bmi" in result) {
    return { primary: `BMI: ${result.bmi}`, secondary: `Classification: ${result.category}` };
  }
  if ("gfr" in result) {
    return { primary: `eGFR: ${result.gfr} mL/min/1.73m²`, secondary: `${result.stage} — ${result.description}` };
  }
  if ("volume_to_give" in result) {
    return { primary: `${result.volume_to_give} mL`, secondary: "Volume to administer" };
  }
  if ("map" in result) {
    return { primary: `MAP: ${result.map} mmHg`, secondary: result.interpretation as string };
  }
  if ("total" in result) {
    return { primary: `Apgar Score: ${result.total}/10`, secondary: result.interpretation as string };
  }
  return { primary: JSON.stringify(result) };
}

function CalculatorCard({ calc }: { calc: CalcDef }) {
  const [open, setOpen] = useState(false);
  const [inputs, setInputs] = useState<Record<string, string>>(() => getDefaultInputs(calc));
  const [result, setResult] = useState<{ primary: string; secondary?: string } | null>(null);

  const calcMut = useMutation({
    mutationFn: () => api.clinical.calculate({ calculator: calc.id, inputs }),
    onSuccess: (data) => setResult(formatResult(data as Record<string, unknown>)),
  });

  const Icon = calc.icon;

  const allFilled = calc.inputs.every(inp => {
    const v = inputs[inp.key];
    return inp.type === "select" ? true : v !== "" && !isNaN(Number(v)) && Number(v) >= 0;
  });

  const handleReset = () => {
    setInputs(getDefaultInputs(calc));
    setResult(null);
    calcMut.reset();
  };

  return (
    <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl overflow-hidden hover:border-[#D1A84B]/40 transition-colors">
      <button
        className="w-full flex items-center gap-4 p-6 text-left"
        onClick={() => { setOpen(o => !o); setResult(null); calcMut.reset(); }}
      >
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${calc.iconBg}`}>
          <Icon className={`w-6 h-6 ${calc.iconColor}`} />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-white font-bold group-hover:text-[#D1A84B] transition-colors">{calc.name}</h3>
          <p className="text-sm text-[#8A9BB0]">{calc.description}</p>
        </div>
        {open ? (
          <ChevronUp className="w-5 h-5 text-[#8A9BB0] shrink-0" />
        ) : (
          <ChevronDown className="w-5 h-5 text-[#8A9BB0] shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-6 pb-6 border-t border-[#1B2331] pt-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
            {calc.inputs.map(inp => (
              <div key={inp.key}>
                <label className="block text-xs font-medium text-[#8A9BB0] mb-1.5">{inp.label}</label>
                {inp.type === "select" ? (
                  <select
                    value={inputs[inp.key] ?? ""}
                    onChange={e => setInputs(prev => ({ ...prev, [inp.key]: e.target.value }))}
                    className="w-full bg-[#070B14] border border-[#1B2331] rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-[#D1A84B] transition-colors"
                  >
                    {(inp.options as { value: string; label: string }[]).map(opt => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="number"
                    min="0"
                    value={inputs[inp.key] ?? ""}
                    onChange={e => { setInputs(prev => ({ ...prev, [inp.key]: e.target.value })); setResult(null); calcMut.reset(); }}
                    placeholder="Enter value"
                    className="w-full bg-[#070B14] border border-[#1B2331] rounded-xl px-3 py-2.5 text-white text-sm placeholder:text-[#8A9BB0]/50 focus:outline-none focus:border-[#D1A84B] transition-colors"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => calcMut.mutate()}
              disabled={!allFilled || calcMut.isPending}
              className="flex-1 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold text-sm transition-colors"
            >
              {calcMut.isPending ? "Calculating…" : "Calculate"}
            </button>
            <button
              onClick={handleReset}
              className="p-2.5 rounded-xl border border-[#1B2331] text-[#8A9BB0] hover:text-white hover:border-[#8A9BB0]/40 transition-colors"
              title="Reset"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {calcMut.isError && (
            <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
              Calculation failed — check your inputs and try again.
            </div>
          )}

          {result && (
            <div className="mt-4 p-4 rounded-xl bg-green-500/10 border border-green-500/25 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-green-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-white font-bold text-lg">{result.primary}</p>
                {result.secondary && <p className="text-green-300 text-sm mt-0.5">{result.secondary}</p>}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function ClinicalToolsPage() {
  // Expose the clinical calculators to MAIA for "Use what I'm looking at".
  useMaiaPageContext(
    "I'm using the Bio-Sync Academy clinical calculators (IV drip rate, BMI, eGFR, medication dosage, mean arterial pressure, and Apgar score). Can you help me with these clinical calculations and how to interpret the results?"
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title="Clinical Tools — Bio-Sync Academy"
        description="Drug-drug interaction checker, dosing calculator, and clinical scenario generator — essential tools for nursing students and new grad nurses."
        path="/clinical"
      />
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3">
          <Calculator className="w-8 h-8 text-[#D1A84B]" />
          Clinical Tools
        </h1>
        <p className="text-[#8A9BB0] mt-2">Essential calculators for clinical practice — click any tool to open it</p>
      </div>

      <div className="space-y-4">
        {CALCULATORS.map(calc => (
          <CalculatorCard key={calc.id} calc={calc} />
        ))}
      </div>
    </div>
  );
}
