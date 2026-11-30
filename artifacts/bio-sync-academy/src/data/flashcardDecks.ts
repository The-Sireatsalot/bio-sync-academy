export interface Flashcard {
  front: string;
  back: string;
}

export interface Deck {
  id: string;
  title: string;
  category: string;
  count: number;
  cards: Flashcard[];
}

export const DECKS: Deck[] = [
  {
    id: "airway",
    title: "Airway Management",
    category: "Procedures",
    count: 8,
    cards: [
      { front: "What is the first step in assessing airway patency?", back: "Look for chest rise, listen for breath sounds, and feel for air movement. Use head-tilt chin-lift or jaw thrust if airway is compromised." },
      { front: "Indications for oropharyngeal airway (OPA)", back: "Unconscious patient without gag reflex. Maintains airway patent by preventing tongue from blocking pharynx. Never use in conscious/semiconscious patients." },
      { front: "What is the Sellick maneuver used for?", back: "Applying cricoid pressure during intubation to reduce risk of aspiration by compressing the esophagus against the cervical vertebrae." },
      { front: "Normal SpO2 range for adults", back: "95–100%. Values below 90% indicate hypoxemia requiring immediate intervention. Treat anything below 94% in symptomatic patients." },
      { front: "Bag-Valve-Mask (BVM) compression rate for adults", back: "One breath every 5–6 seconds (10–12 breaths/min). Each breath should cause visible chest rise. Avoid hyperventilation." },
      { front: "Nursing priority after endotracheal intubation", back: "Confirm placement: auscultate bilateral breath sounds, check capnography (ETCO2), CXR if needed. Document tube position at lip line." },
      { front: "Signs of correct ET tube placement", back: "Bilateral breath sounds equally, chest rise with ventilation, ETCO2 waveform, no gastric sounds, tube fogging, SpO2 improving." },
      { front: "Suction catheter size rule of thumb", back: "No larger than half the inner diameter of the tube. For adults: size 12–14 Fr. Duration: ≤10 seconds per pass." },
    ],
  },
  {
    id: "vascular",
    title: "Vascular Access",
    category: "Procedures",
    count: 8,
    cards: [
      { front: "Gauge size relationship to flow rate", back: "Smaller gauge = larger lumen = faster flow. 14g fastest, 24g slowest. Use 18g or larger for blood products and emergencies." },
      { front: "Best sites for peripheral IV in adults", back: "Antecubital, forearm (cephalic/basilic veins), dorsum of hand. Avoid: arm with AV fistula, side of mastectomy, edematous limbs." },
      { front: "Signs of IV infiltration", back: "Swelling, coolness, pallor, pain/burning at site, slowed flow rate, edema around insertion point. Stop infusion immediately, remove catheter." },
      { front: "How long can a peripheral IV stay in place?", back: "Per CDC guidelines: replace every 72–96 hours OR sooner if complications develop. Document insertion date/time on dressing." },
      { front: "Central line vs peripheral IV — main difference", back: "Central lines terminate in SVC/right atrium. Used for vesicant drugs, TPN, CVP monitoring, rapid volume resuscitation, when peripheral access fails." },
      { front: "Blood draw order from central line", back: "1) Discard 5–10mL blood. 2) Draw labs. 3) Flush with NS 10mL. 4) Resume infusions. Never draw from lumens infusing vasopressors." },
      { front: "PICC line nursing considerations", back: "Confirm tip placement before use. No blood pressures on insertion arm. Flush 10mL NS before/after each use. Access only with needleless connector." },
      { front: "Phlebitis assessment: Jackson's grading scale", back: "0=no signs. 1=erythema with/without pain. 2=pain, erythema, edema. 3=pain, erythema, edema, streak. 4=purulent drainage, palpable cord." },
    ],
  },
  {
    id: "medications",
    title: "Medication Safety",
    category: "Pharmacology",
    count: 8,
    cards: [
      { front: "The 6 (or 10) Rights of Medication Administration", back: "Right Patient, Drug, Dose, Route, Time, Documentation. Extended: Reason, Response, Refusal, Education." },
      { front: "High-alert medications — common examples", back: "Insulin, anticoagulants (heparin, warfarin), concentrated electrolytes (KCl), opioids, chemotherapy, hypertonic saline, neuromuscular blockers." },
      { front: "What does ISMP recommend for concentrated KCl?", back: "Remove from general patient care units. Never available as floor stock. Must be diluted before administration. Requires pharmacist verification." },
      { front: "Safe insulin administration checks", back: "Two-nurse independent double-check of: type, dose, timing, patient identity, blood glucose. Use U-100 syringes only for U-100 insulin." },
      { front: "Heparin IV — nursing monitoring priorities", back: "aPTT every 6h until therapeutic (60-100s or per protocol), platelet count daily (watch for HIT), bleeding signs, weight-based dosing adjustment." },
      { front: "Warfarin (Coumadin) therapeutic INR for Afib/DVT", back: "2.0–3.0. Mechanical heart valves require higher range (2.5–3.5). Monitor INR regularly. Reversal: Vitamin K, FFP, or Kcentra (4-factor PCC)." },
      { front: "LASA (Look-Alike Sound-Alike) drugs — nursing action", back: "Tall-man lettering, separate storage, barcode scanning at bedside, read back verbal orders, question unusual doses before administering." },
      { front: "Five 'never events' in medication administration", back: "Wrong route (IV drug given IM), concentrated potassium IV push, wrong dose of anticoagulant, insulin pump mismanagement, methotrexate overdose." },
    ],
  },
  {
    id: "infection-control",
    title: "Infection Control",
    category: "Fundamentals",
    count: 8,
    cards: [
      { front: "Standard Precautions apply to what?", back: "ALL patients regardless of diagnosis. Cover: blood, body fluids (except sweat), non-intact skin, mucous membranes. Use for every patient interaction." },
      { front: "Contact precautions — PPE required", back: "Gloves + gown upon entering room. Private room or cohort patients. MRSA, VRE, C. diff, norovirus, RSV, wound infections." },
      { front: "Droplet precautions — pathogens + PPE", back: "Surgical mask within 3 feet. Private room. Influenza, pertussis, meningitis (meningococcal), rubella, mumps, adenovirus." },
      { front: "Airborne precautions — examples + PPE", back: "N95 respirator + negative pressure room. TB, measles (rubeola), varicella (chickenpox), disseminated herpes zoster." },
      { front: "When to perform hand hygiene (WHO 5 moments)", back: "1) Before patient contact. 2) Before aseptic task. 3) After body fluid exposure. 4) After patient contact. 5) After contact with patient surroundings." },
      { front: "C. difficile (C. diff) — specific precaution notes", back: "Contact precautions. Soap and water only (alcohol gel ineffective against spores). Private room. Bleach-based disinfectant for surfaces." },
      { front: "MRSA decolonization protocol elements", back: "Chlorhexidine (CHG) bathing, mupirocin nasal ointment, screen contacts. Contact precautions until 3 negative surveillance cultures." },
      { front: "PPE donning order", back: "Gown → Mask/respirator → Goggles/face shield → Gloves. Doffing (remove): Gloves → Goggles → Gown → Mask (last, least contaminated)." },
    ],
  },
  {
    id: "cardiac",
    title: "Cardiac Monitoring",
    category: "Med-Surg",
    count: 8,
    cards: [
      { front: "Normal sinus rhythm criteria", back: "Rate 60-100 bpm. Regular rhythm. P wave before each QRS. PR interval 0.12–0.20s. QRS <0.12s. Normal P-QRS-T wave morphology." },
      { front: "Atrial fibrillation — key ECG features", back: "Irregularly irregular rhythm. No distinct P waves (fibrillatory baseline). Uncontrolled ventricular rate typically 110-160 bpm. Risk: stroke." },
      { front: "First degree AV block — significance", back: "PR interval >0.20s (>200ms). Each P wave followed by QRS. Usually benign. No treatment needed. Monitor for progression to higher degree block." },
      { front: "VTach (Ventricular Tachycardia) nursing priority", back: "Assess for pulse. Pulseless VT → CPR + defibrillation. Pulse present → 12-lead ECG, notify MD, amiodarone, prepare for cardioversion if unstable." },
      { front: "Troponin I — clinical significance", back: "Most sensitive/specific cardiac biomarker. Elevation indicates myocardial injury. Peaks 12-24h post-MI. Remains elevated 7-10 days. Serial draws q3-6h." },
      { front: "BNP/NT-proBNP — what it measures and use", back: "B-type natriuretic peptide. Released by ventricles under pressure/volume overload. Elevated in heart failure. >100pg/mL HF likely. Monitor treatment response." },
      { front: "Telemetry alarm — priority response", back: "1) Check patient first (not monitor). 2) Assess rhythm strip. 3) Treat patient, not monitor. 4) Notify charge nurse/provider for sustained arrhythmias." },
      { front: "STEMI vs NSTEMI distinction", back: "STEMI: ST elevation ≥1mm in ≥2 contiguous leads or new LBBB. NSTEMI: troponin elevation WITHOUT ST elevation. STEMI = emergent cath lab activation." },
    ],
  },
  {
    id: "beta-blockers",
    title: "Beta-Blockers",
    category: "Pharmacology",
    count: 8,
    cards: [
      { front: "Mechanism of action: beta-blockers", back: "Competitively block beta-adrenergic receptors. Beta-1 (heart): ↓HR, ↓contractility, ↓BP. Beta-2 (lungs/vessels): bronchoconstriction (nonselective)." },
      { front: "Cardioselective beta-blockers — examples", back: "Metoprolol (Lopressor), atenolol, bisoprolol, acebutolol. 'Selective' for beta-1. Safer in COPD/asthma but not completely selective at high doses." },
      { front: "Nonselective beta-blockers — examples", back: "Propranolol (Inderal), carvedilol (also alpha-1), labetalol (also alpha-1), nadolol. Block beta-1 AND beta-2. Avoid in asthma/COPD." },
      { front: "Beta-blocker contraindications", back: "Severe bradycardia (<60), 2nd/3rd degree AV block, decompensated HF (acute), cardiogenic shock, severe asthma (nonselective). Use caution with COPD." },
      { front: "Nursing assessment before giving metoprolol", back: "Check apical HR (hold if <60 bpm or per order parameters), BP (<90 systolic → hold). Assess for signs of heart failure. Assess respiratory status." },
      { front: "Beta-blocker toxicity signs + treatment", back: "Severe bradycardia, hypotension, bronchospasm, hypoglycemia. Treatment: atropine, glucagon (reverses cardiac effects), fluids, vasopressors, IV lipid emulsion." },
      { front: "Why are beta-blockers used in heart failure?", back: "Neurohormonal blockade: blocks catecholamine-induced cardiac remodeling. Evidence-based: carvedilol, metoprolol succinate, bisoprolol reduce mortality. START LOW, titrate slowly." },
      { front: "Patient education: beta-blocker teaching", back: "Never stop abruptly (rebound hypertension/angina). Take pulse daily. Report dizziness, weight gain, shortness of breath. Avoid OTC decongestants (pseudoephedrine)." },
    ],
  },
];

export const CATEGORY_COLORS: Record<string, string> = {
  Procedures: "bg-blue-500/15 text-blue-400 border-blue-500/30",
  Pharmacology: "bg-[#D1A84B]/15 text-[#D1A84B] border-[#D1A84B]/30",
  Fundamentals: "bg-green-500/15 text-green-400 border-green-500/30",
  "Med-Surg": "bg-purple-500/15 text-purple-400 border-purple-500/30",
};
