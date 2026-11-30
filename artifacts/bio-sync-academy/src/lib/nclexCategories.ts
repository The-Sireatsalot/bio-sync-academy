export const CATEGORY_LABELS = [
  "Pharmacology", "Fundamentals", "Med-Surg",
  "Maternal-Child", "Pediatrics", "Mental Health", "Prioritization",
  "Cardiac", "Respiratory", "Neurological"
];
export const CATEGORY_SLUGS = CATEGORY_LABELS.map((c) => c.toLowerCase().replace(/ /g, "-"));
