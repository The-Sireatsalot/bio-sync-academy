export interface AcademicTerm {
  name: string;
  label: string;
  startDate: Date;
  endDate: Date;
}

const TERMS: AcademicTerm[] = [
  {
    name: "summer-2026",
    label: "Summer 2026",
    startDate: new Date("2026-05-20"),
    endDate: new Date("2026-08-10"),
  },
  {
    name: "fall-2026",
    label: "Fall 2026",
    startDate: new Date("2026-08-25"),
    endDate: new Date("2026-12-20"),
  },
  {
    name: "spring-2027",
    label: "Spring 2027",
    startDate: new Date("2027-01-13"),
    endDate: new Date("2027-05-10"),
  },
  {
    name: "summer-2027",
    label: "Summer 2027",
    startDate: new Date("2027-05-19"),
    endDate: new Date("2027-08-09"),
  },
];

export function getCurrentTerm(): AcademicTerm | null {
  const now = new Date();
  return TERMS.find(t => now >= t.startDate && now <= t.endDate) ?? null;
}

export function getUpcomingTerm(): AcademicTerm | null {
  const now = new Date();
  return TERMS.find(t => t.startDate > now) ?? null;
}

export function getActiveSemesterTerm(): AcademicTerm {
  return getCurrentTerm() ?? getUpcomingTerm() ?? TERMS[TERMS.length - 1];
}

export { TERMS as ALL_TERMS };
