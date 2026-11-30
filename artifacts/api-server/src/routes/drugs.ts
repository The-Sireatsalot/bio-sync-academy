import { Router } from "express";

const router = Router();

// ─── Types ────────────────────────────────────────────────────────────────────

interface FdaDrug {
  id: string;
  genericName: string;
  brandNames: string[];
  drugClass: string;
  route: string;
  manufacturer: string;
  hasBoxedWarning: boolean;
  indicationsAndUsage: string;
  warnings: string;
  drugInteractions: string;
  dosageAndAdministration: string;
  contraindications: string;
  adverseReactions: string;
  boxedWarning: string;
  mechanismOfAction: string;
  description: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function first(arr: string[] | undefined): string {
  return (arr && arr[0]) ? arr[0].trim() : "";
}

function mapFdaResult(r: any): FdaDrug {
  const o = r.openfda || {};
  const generics: string[] = o.generic_name || [];
  const brands: string[] = o.brand_name || [];
  const pharmClass: string[] = o.pharm_class_epc || o.pharm_class_cs || [];
  const routes: string[] = o.route || [];

  const genericName = (generics[0] || "").toLowerCase().replace(/\s+tablet.*|capsule.*|injection.*/i, "").trim();
  const drugClass = (pharmClass[0] || "")
    .replace(/\s*\[EPC\]|\s*\[CS\]|\s*\[MoA\]|\s*\[PE\]/g, "")
    .trim() || "Drug";

  // Deduplicate brand names and take up to 4
  const uniqueBrands = [...new Set(brands.map(b => b.trim()))].slice(0, 4);

  return {
    id: r.set_id || "",
    genericName,
    brandNames: uniqueBrands,
    drugClass,
    route: routes[0] || "",
    manufacturer: (o.manufacturer_name || [])[0] || "",
    hasBoxedWarning: !!(r.boxed_warning && r.boxed_warning.length > 0),
    indicationsAndUsage: first(r.indications_and_usage),
    warnings: first(r.warnings),
    drugInteractions: first(r.drug_interactions),
    dosageAndAdministration: first(r.dosage_and_administration),
    contraindications: first(r.contraindications),
    adverseReactions: first(r.adverse_reactions),
    boxedWarning: first(r.boxed_warning),
    mechanismOfAction: first(r.mechanism_of_action),
    description: first(r.description),
  };
}

async function fetchFda(search: string, limit = 20): Promise<FdaDrug[]> {
  const url = `https://api.fda.gov/drug/label.json?search=${encodeURIComponent(search)}&limit=${limit}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`FDA API responded ${res.status}`);
  const data = (await res.json()) as { results?: unknown[] };
  return (data.results || []).map(mapFdaResult);
}

function dedup(drugs: FdaDrug[]): FdaDrug[] {
  const seen = new Set<string>();
  return drugs.filter(d => {
    const key = d.genericName || d.id;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ─── Simple in-memory cache ────────────────────────────────────────────────────

const cache = new Map<string, { data: FdaDrug[]; ts: number }>();
const TTL = 30 * 60 * 1000; // 30 min

function getCached(key: string): FdaDrug[] | null {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.ts < TTL) return hit.data;
  return null;
}

function setCache(key: string, data: FdaDrug[]) {
  cache.set(key, { data, ts: Date.now() });
}

// ─── Default drug set (common NCLEX-relevant drugs) ────────────────────────────

const DEFAULT_QUERY =
  "openfda.generic_name:(metformin lisinopril metoprolol furosemide warfarin " +
  "digoxin morphine vancomycin heparin levothyroxine amlodipine atorvastatin " +
  "omeprazole prednisone albuterol acetaminophen ibuprofen aspirin amoxicillin " +
  "ciprofloxacin ondansetron lorazepam sertraline atenolol clopidogrel " +
  "hydrochlorothiazide potassium chloride insulin glargine naloxone)";

// ─── Routes ───────────────────────────────────────────────────────────────────

router.get("/drugs", async (req, res) => {
  const q = ((req.query.q as string) || "").trim();
  const cacheKey = q || "__default__";

  const cached = getCached(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    let drugs: FdaDrug[] = [];

    if (!q) {
      drugs = await fetchFda(DEFAULT_QUERY, 30);
    } else {
      // Try exact generic name first
      drugs = await fetchFda(`openfda.generic_name:"${q}"`, 20);

      // Also try brand name
      if (drugs.length < 5) {
        const byBrand = await fetchFda(`openfda.brand_name:"${q}"`, 10);
        drugs = [...drugs, ...byBrand];
      }

      // Wildcard fallback
      if (drugs.length === 0) {
        drugs = await fetchFda(`openfda.generic_name:${q}*`, 15);
      }
      if (drugs.length === 0) {
        drugs = await fetchFda(`openfda.brand_name:${q}*`, 15);
      }
    }

    const result = dedup(drugs).sort((a, b) => a.genericName.localeCompare(b.genericName));
    setCache(cacheKey, result);
    res.json(result);
  } catch (err) {
    req.log.error(err, "FDA drug search error");
    res.status(502).json({ error: "Failed to reach FDA API. Please try again." });
  }
});

router.get("/drugs/:id", async (req, res) => {
  const id = req.params.id;
  const cacheKey = `id:${id}`;

  const cached = getCached(cacheKey);
  if (cached && cached.length > 0) {
    res.json(cached[0]);
    return;
  }

  try {
    const drugs = await fetchFda(`set_id:"${id}"`, 1);
    if (drugs.length === 0) {
      res.status(404).json({ error: "Drug not found" });
      return;
    }
    setCache(cacheKey, drugs);
    res.json(drugs[0]);
  } catch (err) {
    req.log.error(err, "FDA drug detail error");
    res.status(502).json({ error: "Failed to reach FDA API. Please try again." });
  }
});

export default router;
