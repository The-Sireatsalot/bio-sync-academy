import json

with open('artifacts/api-server/data/nclex-questions.json') as f:
    questions = json.load(f)

new_questions = [

# ─── SELECT-ALL (16 new) ──────────────────────────────────────────────────────
{
  "id": "ngn-sata-005",
  "type": "select-all",
  "category": "pharmacology",
  "difficulty": "medium",
  "stem": "A nurse is administering metformin to a patient with type 2 diabetes. Which conditions require the nurse to hold the medication and notify the provider? (Select all that apply.)",
  "options": [
    "A. Scheduled IV contrast dye procedure in 2 hours",
    "B. Serum creatinine of 1.8 mg/dL in a female patient",
    "C. Blood glucose of 145 mg/dL",
    "D. Patient reports nausea and mild diarrhea",
    "E. eGFR of 28 mL/min/1.73 m\u00b2"
  ],
  "correct": ["A", "B", "E"],
  "rationale": "Metformin is contraindicated with IV contrast (risk of lactic acidosis), and must be held when eGFR falls below 30 or serum creatinine is elevated in a female (>1.4 mg/dL). GI side effects are expected and a glucose of 145 mg/dL is not a hold criterion."
},
{
  "id": "ngn-sata-006",
  "type": "select-all",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A patient is admitted with acute respiratory failure and requires mechanical ventilation. Which interventions are part of the ventilator-associated pneumonia (VAP) bundle? (Select all that apply.)",
  "options": [
    "A. Elevate the head of bed 30-45 degrees",
    "B. Daily sedation vacation",
    "C. Prophylactic antibiotic administration",
    "D. Oral care with chlorhexidine",
    "E. Daily assessment of readiness to extubate",
    "F. Deep vein thrombosis prophylaxis"
  ],
  "correct": ["A", "B", "D", "E"],
  "rationale": "The VAP bundle includes HOB elevation 30-45\u00b0, daily sedation vacation, oral care with chlorhexidine, and daily spontaneous breathing trials. DVT prophylaxis is standard ICU care but not part of the VAP bundle. Routine prophylactic antibiotics are not recommended due to antibiotic resistance concerns."
},
{
  "id": "ngn-sata-007",
  "type": "select-all",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "The nurse is preparing to administer a blood transfusion. Which actions are correct? (Select all that apply.)",
  "options": [
    "A. Verify the blood type and unit number with a second nurse",
    "B. Use a blood tubing set with a 170-micron filter",
    "C. Mix the blood unit with normal saline only if ordered",
    "D. Administer the first 50 mL slowly over 15 minutes and remain with the patient",
    "E. Warm the blood in a microwave before administration",
    "F. Complete the transfusion within 4 hours of hanging"
  ],
  "correct": ["A", "B", "D", "F"],
  "rationale": "Two-nurse verification, blood tubing with a 170-micron filter, slow initial administration with bedside monitoring, and 4-hour time limit are all correct. Microwaving causes hemolysis. NS can co-infuse but does not need to be mixed."
},
{
  "id": "ngn-sata-008",
  "type": "select-all",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A patient with chronic kidney disease (CKD) stage 4 is seen in the clinic. Which dietary instructions should the nurse include? (Select all that apply.)",
  "options": [
    "A. Limit potassium-rich foods such as bananas and potatoes",
    "B. Restrict phosphorus intake by avoiding dairy and processed foods",
    "C. Increase protein intake to 1.5 g/kg/day",
    "D. Restrict sodium intake to less than 2 g/day",
    "E. Limit fluid intake as directed by the provider",
    "F. Encourage liberal consumption of whole grains"
  ],
  "correct": ["A", "B", "D", "E"],
  "rationale": "CKD stage 4 impairs excretion of potassium, phosphorus, sodium, and fluid. Protein is moderated (not increased) in non-dialysis CKD. Whole grains are high in phosphorus and potassium and require restriction."
},
{
  "id": "ngn-sata-009",
  "type": "select-all",
  "category": "pediatrics",
  "difficulty": "medium",
  "stem": "A nurse is assessing an infant for signs of increased intracranial pressure (ICP). Which findings are consistent with increased ICP in an infant? (Select all that apply.)",
  "options": [
    "A. Bulging anterior fontanelle",
    "B. High-pitched cry",
    "C. Sunken eyes and dry mucous membranes",
    "D. Sunset sign (downward deviation of the eyes)",
    "E. Widening sutures",
    "F. Bradycardia with hypertension"
  ],
  "correct": ["A", "B", "D", "E", "F"],
  "rationale": "Infants with increased ICP display a bulging fontanelle, high-pitched cry, sunset sign, widened sutures, and Cushing's triad (bradycardia, hypertension, irregular respirations). Sunken eyes suggest dehydration, not elevated ICP."
},
{
  "id": "ngn-sata-010",
  "type": "select-all",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "A patient is prescribed amiodarone for atrial fibrillation. Which findings indicate potential adverse effects of this medication? (Select all that apply.)",
  "options": [
    "A. Photosensitivity and blue-gray skin discoloration",
    "B. New onset dyspnea and dry cough",
    "C. Elevated liver enzymes",
    "D. Increased appetite and weight gain",
    "E. Visual disturbances including halos",
    "F. Hypothyroidism or hyperthyroidism"
  ],
  "correct": ["A", "B", "C", "E", "F"],
  "rationale": "Amiodarone causes pulmonary toxicity, hepatotoxicity, thyroid dysfunction (due to its iodine content), corneal microdeposits (halos), and skin phototoxicity. Increased appetite is not an amiodarone adverse effect."
},
{
  "id": "ngn-sata-011",
  "type": "select-all",
  "category": "prioritization",
  "difficulty": "hard",
  "stem": "The nurse is caring for a patient following a right-sided total knee replacement. Which postoperative interventions are appropriate? (Select all that apply.)",
  "options": [
    "A. Apply sequential compression devices to the left leg",
    "B. Administer prescribed anticoagulation therapy",
    "C. Encourage ambulation with physical therapy on postoperative day 1",
    "D. Maintain the operative leg in a dependent position",
    "E. Perform neurovascular assessments of the right foot",
    "F. Assess for signs of deep vein thrombosis"
  ],
  "correct": ["A", "B", "C", "E", "F"],
  "rationale": "After knee replacement, DVT prophylaxis (SCDs, anticoagulants, early ambulation) is critical. Neurovascular checks of the distal operative extremity detect complications. The limb should be elevated, not kept dependent, to reduce swelling."
},
{
  "id": "ngn-sata-012",
  "type": "select-all",
  "category": "mental-health",
  "difficulty": "hard",
  "stem": "A nurse is caring for a patient experiencing alcohol withdrawal. Which findings indicate the patient is developing severe withdrawal (delirium tremens)? (Select all that apply.)",
  "options": [
    "A. Tremors and diaphoresis",
    "B. Visual and tactile hallucinations",
    "C. Temperature of 104\u00b0F (40\u00b0C)",
    "D. Bradycardia and hypotension",
    "E. Disorientation and agitation",
    "F. Generalized tonic-clonic seizures"
  ],
  "correct": ["A", "B", "C", "E", "F"],
  "rationale": "Delirium tremens presents with autonomic hyperactivity (tremors, diaphoresis, hyperthermia, tachycardia), hallucinations, altered mental status, and seizures. Bradycardia and hypotension are not characteristic \u2014 alcohol withdrawal causes hypertension and tachycardia."
},
{
  "id": "ngn-sata-013",
  "type": "select-all",
  "category": "pharmacology",
  "difficulty": "medium",
  "stem": "A nurse is teaching a patient about metoprolol succinate prescribed for hypertension. Which statements by the patient indicate correct understanding? (Select all that apply.)",
  "options": [
    "A. \"I will not stop this medication abruptly without talking to my doctor.\"",
    "B. \"I should monitor my pulse before each dose and hold it if my heart rate is below 60.\"",
    "C. \"This medication is safe to take if I develop asthma.\"",
    "D. \"I may feel more tired than usual when starting this medication.\"",
    "E. \"I should rise slowly from a sitting or lying position to avoid dizziness.\""
  ],
  "correct": ["A", "B", "D", "E"],
  "rationale": "Beta-blockers should never be stopped abruptly. Patients hold the dose for HR < 60. Fatigue and orthostatic hypotension are common side effects. Metoprolol is cardioselective but still relatively contraindicated in asthma."
},
{
  "id": "ngn-sata-014",
  "type": "select-all",
  "category": "maternal-child",
  "difficulty": "hard",
  "stem": "A nurse is assessing a patient at 38 weeks gestation who reports decreased fetal movement. Which findings require immediate provider notification? (Select all that apply.)",
  "options": [
    "A. Fewer than 10 fetal movements in 2 hours on a kick count",
    "B. Nonreactive nonstress test (NST)",
    "C. Biophysical profile (BPP) score of 4 out of 10",
    "D. Fetal heart rate of 148 bpm with accelerations",
    "E. Late decelerations on electronic fetal monitoring",
    "F. Variable decelerations that recover quickly"
  ],
  "correct": ["A", "B", "C", "E"],
  "rationale": "Fewer than 10 movements in 2 hours, nonreactive NST, BPP \u2264 4, and late decelerations are non-reassuring signs of fetal compromise. A FHR of 148 with accelerations is normal; brief variable decelerations that fully recover are generally not immediately concerning."
},
{
  "id": "ngn-sata-015",
  "type": "select-all",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A patient with suspected pulmonary embolism (PE) is being evaluated. Which clinical findings are consistent with a diagnosis of PE? (Select all that apply.)",
  "options": [
    "A. Sudden onset dyspnea",
    "B. Pleuritic chest pain (worsens with inspiration)",
    "C. Bradycardia and hypotension",
    "D. Elevated D-dimer",
    "E. Tachycardia",
    "F. Hemoptysis"
  ],
  "correct": ["A", "B", "D", "E", "F"],
  "rationale": "Classic PE signs include sudden dyspnea, pleuritic chest pain, tachycardia, elevated D-dimer, and hemoptysis. Bradycardia is not typical \u2014 PE causes sympathetic activation resulting in tachycardia."
},
{
  "id": "ngn-sata-016",
  "type": "select-all",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "The nurse is planning care for a patient at high risk for pressure injuries. Which interventions should be included? (Select all that apply.)",
  "options": [
    "A. Reposition the patient every 2 hours",
    "B. Massage bony prominences vigorously to stimulate circulation",
    "C. Use a moisture barrier cream on the perineal area",
    "D. Keep the head of bed elevated no higher than 30 degrees when possible",
    "E. Ensure adequate nutritional intake including protein",
    "F. Use a draw sheet to drag the patient up in bed"
  ],
  "correct": ["A", "C", "D", "E"],
  "rationale": "Pressure injury prevention includes regular repositioning, moisture barriers, HOB at \u226430\u00b0 (reduces shear), and adequate protein/nutrition. Vigorous massage of bony prominences damages fragile capillary beds. Dragging creates shear forces \u2014 a lift sheet or ceiling lift should be used."
},
{
  "id": "ngn-sata-017",
  "type": "select-all",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "A nurse is caring for a patient with an acute ST-elevation myocardial infarction (STEMI). Which interventions are included in the initial STEMI management? (Select all that apply.)",
  "options": [
    "A. Administer aspirin 325 mg chewed",
    "B. Administer supplemental oxygen to maintain SpO2 \u2265 94%",
    "C. Administer sublingual nitroglycerin for chest pain if SBP > 90 mmHg",
    "D. Administer furosemide IV immediately",
    "E. Prepare the patient for emergent percutaneous coronary intervention (PCI)",
    "F. Obtain 12-lead ECG"
  ],
  "correct": ["A", "B", "C", "E", "F"],
  "rationale": "STEMI management includes aspirin, oxygen for hypoxia, nitroglycerin for chest pain (if BP allows), 12-lead ECG, and emergent PCI. IV furosemide is not a standard acute STEMI intervention unless pulmonary edema is present."
},
{
  "id": "ngn-sata-018",
  "type": "select-all",
  "category": "fundamentals",
  "difficulty": "easy",
  "stem": "A nurse is preparing to insert an indwelling urinary catheter. Which actions prevent catheter-associated urinary tract infection (CAUTI)? (Select all that apply.)",
  "options": [
    "A. Use sterile technique throughout the procedure",
    "B. Secure the catheter to the inner thigh",
    "C. Keep the drainage bag above the level of the bladder",
    "D. Assess daily whether the catheter is still needed",
    "E. Perform perineal care and catheter care with soap and water",
    "F. Empty the drainage bag when it is three-quarters full"
  ],
  "correct": ["A", "B", "D", "E", "F"],
  "rationale": "CAUTI prevention: sterile insertion, catheter securement, daily necessity assessment, perineal/catheter care, and timely bag emptying. The drainage bag must always remain below bladder level \u2014 raising it allows retrograde urine flow, introducing bacteria."
},
{
  "id": "ngn-sata-019",
  "type": "select-all",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "A patient is prescribed phenytoin (Dilantin) for seizure management. Which teaching points are correct? (Select all that apply.)",
  "options": [
    "A. Gingival hyperplasia is a common adverse effect requiring good oral hygiene",
    "B. Phenytoin levels can be affected by changes in albumin levels",
    "C. The patient should take phenytoin on an empty stomach for best absorption",
    "D. Nystagmus and ataxia may indicate toxic phenytoin levels",
    "E. Phenytoin interacts with many common medications",
    "F. Women of childbearing age should be informed it is a known teratogen"
  ],
  "correct": ["A", "B", "D", "E", "F"],
  "rationale": "Phenytoin is highly protein-bound (albumin-dependent), causes gingival hyperplasia, manifests toxicity as nystagmus and ataxia, has many drug interactions, and is a known teratogen. It should be taken with food to reduce GI upset, not on an empty stomach."
},
{
  "id": "ngn-sata-020",
  "type": "select-all",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "The nurse is caring for a patient with cirrhosis and hepatic encephalopathy. Which interventions are appropriate? (Select all that apply.)",
  "options": [
    "A. Administer lactulose as prescribed",
    "B. Restrict dietary protein completely",
    "C. Monitor ammonia levels",
    "D. Implement fall precautions",
    "E. Limit sedatives and opioids",
    "F. Assess level of consciousness using a standardized tool"
  ],
  "correct": ["A", "C", "D", "E", "F"],
  "rationale": "Lactulose traps ammonia for excretion. Ammonia monitoring tracks severity. Fall precautions address altered mentation. Sedatives/opioids worsen encephalopathy and should be minimized. Frequent neuro assessment guides treatment. Protein is not completely eliminated \u2014 small amounts of vegetable-source protein are still provided."
},

# ─── BOW-TIE (16 new) ────────────────────────────────────────────────────────
{
  "id": "ngn-bowtie-005",
  "type": "bow-tie",
  "category": "respiratory",
  "difficulty": "hard",
  "stem": "A 19-year-old patient with known asthma presents with audible wheezing, accessory muscle use, SpO2 of 88% on room air, and inability to complete full sentences. Peak flow is 35% of personal best.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Severe acute asthma exacerbation",
        "B. Mild asthma exacerbation",
        "C. Anaphylaxis",
        "D. Respiratory failure",
        "E. Status asthmaticus"
      ],
      "correct": ["A", "D"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Administer a short-acting beta-agonist (albuterol) via nebulizer",
        "B. Administer an oral antihistamine",
        "C. Encourage deep breathing exercises only",
        "D. Prepare for non-invasive positive pressure ventilation if no improvement"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. SpO2 and oxygen flow rate",
        "B. Peak expiratory flow rate",
        "C. Skin turgor",
        "D. Blood pressure trend",
        "E. Work of breathing and accessory muscle use"
      ],
      "correct": ["A", "E"],
      "pick": 2
    }
  },
  "rationale": "A peak flow of 35% indicates severe exacerbation with impending respiratory failure. Immediate nebulized albuterol is the priority bronchodilator. SpO2 and work of breathing are the most critical ongoing parameters to detect improvement or deterioration."
},
{
  "id": "ngn-bowtie-006",
  "type": "bow-tie",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "A 72-year-old patient develops sudden onset severe chest pressure, diaphoresis, nausea, and ST elevations in leads II, III, and aVF on the 12-lead ECG.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Inferior wall STEMI",
        "B. Anterior wall STEMI",
        "C. Unstable angina",
        "D. Cardiogenic shock risk",
        "E. Right ventricular infarction risk"
      ],
      "correct": ["A", "E"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Activate the cardiac catheterization lab (STEMI alert) and administer aspirin",
        "B. Administer sublingual nitroglycerin without assessing right-sided leads",
        "C. Administer IV furosemide",
        "D. Position supine and begin IV fluid bolus only"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Right-sided ECG leads (V3R-V4R)",
        "B. Blood pressure and heart rate continuously",
        "C. Urine output",
        "D. Bowel sounds",
        "E. SpO2"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Inferior STEMI (II, III, aVF) is frequently accompanied by right ventricular involvement; right-sided leads are essential before nitroglycerin (which causes vasodilation and can precipitate severe hypotension in RV infarction). STEMI alert activation with aspirin is the priority action."
},
{
  "id": "ngn-bowtie-007",
  "type": "bow-tie",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A 58-year-old patient with COPD is admitted with worsening dyspnea, productive cough with green sputum, and an arterial blood gas showing pH 7.29, PaCO2 68 mmHg, PaO2 54 mmHg, HCO3 28 mEq/L.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Acute-on-chronic respiratory acidosis",
        "B. Metabolic alkalosis",
        "C. Acute COPD exacerbation",
        "D. Respiratory alkalosis",
        "E. Ventilatory failure"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Apply a Venturi mask titrated to maintain SpO2 88-92%",
        "B. Administer high-flow oxygen via non-rebreather mask",
        "C. Prepare for immediate intubation",
        "D. Position supine and restrict fluids"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. SpO2 targeting 88-92%",
        "B. Serial arterial blood gases",
        "C. Level of consciousness",
        "D. Capillary refill time",
        "E. Urine specific gravity"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "COPD patients rely on hypoxic drive; high-flow oxygen can suppress drive and worsen CO2 retention. Controlled low-flow oxygen via Venturi mask targeting SpO2 88-92% is safest. Serial ABGs and SpO2 guide treatment response."
},
{
  "id": "ngn-bowtie-008",
  "type": "bow-tie",
  "category": "fundamentals",
  "difficulty": "hard",
  "stem": "A patient receiving packed red blood cells develops chills, fever to 103\u00b0F, flank pain, dark-colored urine, and BP 78/48 mmHg within 20 minutes of starting the transfusion.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Acute hemolytic transfusion reaction",
        "B. Febrile non-hemolytic transfusion reaction",
        "C. Transfusion-related sepsis",
        "D. Anaphylactic transfusion reaction",
        "E. Circulatory overload (TACO)"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Stop the transfusion immediately and maintain IV access with normal saline",
        "B. Slow the transfusion rate and administer acetaminophen",
        "C. Continue the transfusion and notify the provider at shift end",
        "D. Administer an antihistamine and resume the transfusion"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Blood pressure and urine output",
        "B. Urine color and hemoglobin/hematocrit",
        "C. Temperature every 15 minutes",
        "D. Oxygen saturation",
        "E. Blood type and crossmatch of the unit"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Flank pain, hemoglobinuria, fever, and hypotension within minutes of transfusion are hallmark signs of an acute hemolytic reaction or transfusion-related sepsis. The transfusion must be stopped immediately. Urine output/color monitor renal perfusion and hemolysis."
},
{
  "id": "ngn-bowtie-009",
  "type": "bow-tie",
  "category": "neurological",
  "difficulty": "hard",
  "stem": "A 67-year-old patient presents with sudden right-sided facial droop, slurred speech, right arm weakness, and last known well time of 90 minutes ago. CT head shows no hemorrhage.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Acute ischemic stroke",
        "B. Transient ischemic attack (TIA)",
        "C. Hemorrhagic stroke",
        "D. Todd's paralysis",
        "E. Herniation syndrome"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "action": {
      "options": [
        "A. Activate stroke alert and prepare for IV alteplase (tPA) evaluation",
        "B. Administer aspirin 325 mg immediately",
        "C. Place the patient in Trendelenburg position",
        "D. Administer IV heparin bolus"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. NIH Stroke Scale score (neurological deficits)",
        "B. Blood glucose level",
        "C. Blood pressure every 15 minutes",
        "D. Bowel sounds",
        "E. Temperature and signs of infection"
      ],
      "correct": ["A", "C"],
      "pick": 2
    }
  },
  "rationale": "Sudden focal neurological deficits with negative CT hemorrhage in the tPA window warrant immediate stroke team activation. Blood pressure management is critical (must be \u2264 185/110 for tPA). Serial NIHSS tracks response."
},
{
  "id": "ngn-bowtie-010",
  "type": "bow-tie",
  "category": "pediatrics",
  "difficulty": "hard",
  "stem": "A 4-year-old child arrives with a barking, seal-like cough, inspiratory stridor, and moderate respiratory distress. Temperature is 38.2\u00b0C. The child had cold symptoms for 2 days.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Viral croup (laryngotracheobronchitis)",
        "B. Epiglottitis",
        "C. Foreign body aspiration",
        "D. Respiratory distress",
        "E. Asthma exacerbation"
      ],
      "correct": ["A", "D"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Administer nebulized racemic epinephrine and dexamethasone",
        "B. Perform a throat exam using a tongue depressor",
        "C. Administer high-dose IV antibiotics",
        "D. Place the child supine to improve airway patency"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Work of breathing and stridor quality",
        "B. SpO2 continuously",
        "C. Oral intake and swallowing ability",
        "D. Blood pressure",
        "E. Urine output"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Viral croup is characterized by a barking cough and inspiratory stridor following an upper respiratory illness in young children. Corticosteroids (dexamethasone) and, for moderate-severe distress, nebulized epinephrine are the treatment. Throat exams with a tongue depressor are absolutely contraindicated in suspected epiglottitis."
},
{
  "id": "ngn-bowtie-011",
  "type": "bow-tie",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A post-thyroidectomy patient reports tingling around the mouth and fingertips, muscle cramping, and a positive Chvostek's sign on postoperative day 1.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Hypocalcemia",
        "B. Hyponatremia",
        "C. Hypoparathyroidism",
        "D. Hemorrhage from the surgical site",
        "E. Tetany risk"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Administer IV calcium gluconate as prescribed",
        "B. Administer IV potassium chloride",
        "C. Encourage the patient to hyperventilate",
        "D. Administer levothyroxine"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Serum calcium and phosphorus levels",
        "B. Chvostek's and Trousseau's signs",
        "C. Serum TSH",
        "D. Cardiac rhythm (ECG)",
        "E. Blood pressure"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Accidental removal or damage to the parathyroid glands during thyroidectomy causes hypoparathyroidism and subsequent hypocalcemia. Classic signs include perioral tingling, muscle cramps, and positive Chvostek's/Trousseau's signs. IV calcium gluconate corrects the deficit."
},
{
  "id": "ngn-bowtie-012",
  "type": "bow-tie",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "A patient receiving IV vancomycin for MRSA develops diffuse flushing, pruritus, and erythema of the face, neck, and upper torso during the infusion. Blood pressure is 102/64 mmHg.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Red Man Syndrome",
        "B. Anaphylaxis",
        "C. Histamine reaction from rapid infusion rate",
        "D. Vancomycin-induced thrombocytopenia",
        "E. Contact dermatitis"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Slow the infusion rate and administer diphenhydramine as ordered",
        "B. Stop the infusion permanently and administer epinephrine",
        "C. Increase the infusion rate to clear the drug faster",
        "D. Administer IV corticosteroids immediately"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Resolution of flushing and pruritus",
        "B. Blood pressure",
        "C. Infusion rate",
        "D. Serum vancomycin trough level",
        "E. Temperature"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Red Man Syndrome is a non-immune histamine-mediated reaction to rapid vancomycin infusion causing flushing, pruritus, and mild hypotension. Management is to slow (not stop) the infusion and administer an antihistamine. Vancomycin can be resumed once symptoms resolve."
},
{
  "id": "ngn-bowtie-013",
  "type": "bow-tie",
  "category": "maternal-child",
  "difficulty": "hard",
  "stem": "A laboring patient at 39 weeks gestation has prolonged late decelerations on the fetal monitor. The patient is lying on her back, oxytocin is infusing at 8 milliunits/min, and SpO2 is 95%.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Uteroplacental insufficiency",
        "B. Cord compression",
        "C. Fetal hypoxia",
        "D. Supine hypotension syndrome",
        "E. Chorioamnionitis"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Reposition to left lateral, discontinue oxytocin, apply oxygen 8-10 L/min via face mask",
        "B. Increase the oxytocin rate to speed delivery",
        "C. Administer terbutaline and prepare for C-section only",
        "D. Document and continue monitoring without intervention"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Fetal heart rate pattern",
        "B. Uterine contraction frequency and duration",
        "C. Maternal blood pressure",
        "D. Maternal temperature",
        "E. Fetal scalp pH if available"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Late decelerations reflect uteroplacental insufficiency and fetal hypoxia. Priority interventions are repositioning (left lateral), stopping oxytocin to reduce uterine hyperstimulation, and applying oxygen. FHR pattern and contraction frequency determine whether the fetus is recovering."
},
{
  "id": "ngn-bowtie-014",
  "type": "bow-tie",
  "category": "mental-health",
  "difficulty": "hard",
  "stem": "A patient prescribed clozapine for treatment-resistant schizophrenia presents with sudden high fever, sore throat, and extreme fatigue. WBC is 1,800/mm\u00b3.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Agranulocytosis from clozapine",
        "B. Neuroleptic malignant syndrome",
        "C. Severe immunosuppression with infection risk",
        "D. Metabolic syndrome",
        "E. Anticholinergic toxicity"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Immediately hold clozapine and notify the provider",
        "B. Administer acetaminophen and observe for 24 hours",
        "C. Increase the dose of clozapine to maintain therapy",
        "D. Administer an antipsychotic as substitute without stopping clozapine"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Absolute neutrophil count (ANC) and WBC trend",
        "B. Temperature and signs of infection",
        "C. Blood pressure and heart rate",
        "D. Serum clozapine level",
        "E. Signs of sepsis"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Agranulocytosis (ANC < 500/mm\u00b3 or WBC < 2,000) is the most dangerous adverse effect of clozapine. Mandatory WBC/ANC monitoring exists for this reason. The drug must be permanently discontinued; the patient is at severe infection risk."
},
{
  "id": "ngn-bowtie-015",
  "type": "bow-tie",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A 45-year-old male with BMI 38 and obstructive sleep apnea is postoperative day 1 following laparoscopic cholecystectomy. He is difficult to arouse, respiratory rate is 7 breaths/min, and SpO2 is 84% on 2 L/min nasal cannula.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Opioid-induced respiratory depression",
        "B. Obstructive sleep apnea exacerbation",
        "C. Pulmonary embolism",
        "D. Hypoxemic respiratory failure",
        "E. Postoperative atelectasis"
      ],
      "correct": ["A", "D"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Stimulate the patient, increase oxygen, and prepare to administer naloxone",
        "B. Administer an additional dose of opioid analgesic",
        "C. Apply a pulse oximeter and continue to monitor without intervention",
        "D. Place the patient in Trendelenburg position"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Respiratory rate and depth",
        "B. SpO2 continuously",
        "C. Pain scale score",
        "D. Level of consciousness",
        "E. Urine output"
      ],
      "correct": ["A", "D"],
      "pick": 2
    }
  },
  "rationale": "OSA and obesity increase susceptibility to postoperative opioid-induced respiratory depression. A respiratory rate of 7 and SpO2 of 84% in a drowsy patient is an emergency. Stimulation, oxygenation, and naloxone preparation are the immediate priorities."
},
{
  "id": "ngn-bowtie-016",
  "type": "bow-tie",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A patient with a T4 spinal cord injury suddenly develops a throbbing headache (10/10), blood pressure of 198/110 mmHg, diaphoresis above the level of injury, and bradycardia. The bladder was last emptied 4 hours ago.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Autonomic dysreflexia",
        "B. Hypertensive urgency unrelated to injury",
        "C. Bladder distension as the triggering stimulus",
        "D. Neurogenic shock",
        "E. Increased intracranial pressure"
      ],
      "correct": ["A", "C"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Sit the patient upright and identify/eliminate the noxious stimulus (check catheter/bladder)",
        "B. Place the patient supine and administer a fluid bolus",
        "C. Administer IV labetalol as a first measure before assessing the cause",
        "D. Apply a constricting device to the lower extremities"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Blood pressure every 2-5 minutes until resolved",
        "B. Relief of headache and diaphoresis",
        "C. Bladder emptying confirmation",
        "D. Heart rate",
        "E. Temperature"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Autonomic dysreflexia is a life-threatening emergency in spinal cord injury at T6 or above, triggered by a noxious stimulus below the injury (commonly bladder distension). Sitting the patient upright lowers BP while the trigger is identified and removed."
},
{
  "id": "ngn-bowtie-017",
  "type": "bow-tie",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "A patient on lithium therapy for bipolar disorder presents with coarse tremors, confusion, ataxia, and vomiting. The lithium level is 2.8 mEq/L.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Lithium toxicity",
        "B. Therapeutic lithium level response",
        "C. Neurological deterioration from bipolar disorder",
        "D. Renal insufficiency potentiating lithium retention",
        "E. Serotonin syndrome"
      ],
      "correct": ["A", "D"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Hold lithium and notify the provider; prepare for IV hydration",
        "B. Administer an additional dose of lithium",
        "C. Increase sodium intake to reduce lithium levels",
        "D. Continue lithium and monitor for 48 hours"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Serial lithium levels",
        "B. Renal function (BUN, creatinine)",
        "C. Neurological status",
        "D. Sodium and fluid intake",
        "E. Blood pressure"
      ],
      "correct": ["A", "C"],
      "pick": 2
    }
  },
  "rationale": "A lithium level > 2.5 mEq/L represents severe toxicity with coarse tremor, ataxia, confusion, and vomiting, progressing to seizures and death. Immediate actions: hold lithium, notify provider, provide IV hydration to enhance renal excretion."
},
{
  "id": "ngn-bowtie-018",
  "type": "bow-tie",
  "category": "pediatrics",
  "difficulty": "hard",
  "stem": "A 6-year-old child with sickle cell disease presents with acute severe pain in the arms and legs, fever of 38.8\u00b0C, and oxygen saturation of 91% on room air.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Vaso-occlusive crisis",
        "B. Acute chest syndrome risk",
        "C. Stroke",
        "D. Sequestration crisis",
        "E. Aplastic crisis"
      ],
      "correct": ["A", "B"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Administer IV fluids, supplemental oxygen, and analgesics",
        "B. Withhold fluids to prevent sickling",
        "C. Administer iron supplements",
        "D. Perform immediate exchange transfusion without further assessment"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. SpO2 and respiratory effort",
        "B. Pain scale score with consistent reassessment",
        "C. Temperature",
        "D. CBC and reticulocyte count",
        "E. Urine output"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "A vaso-occlusive crisis is the most common sickle cell emergency; fever and hypoxia signal risk of progression to acute chest syndrome. Hydration reverses sickling, oxygen addresses hypoxemia, and aggressive analgesia manages pain."
},
{
  "id": "ngn-bowtie-019",
  "type": "bow-tie",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "A patient is admitted with crushing substernal chest pain radiating to the left arm, ST depression in lateral leads, troponin I of 3.2 ng/mL (normal < 0.04), and no ST elevation on 12-lead ECG.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Non-ST-elevation myocardial infarction (NSTEMI)",
        "B. STEMI",
        "C. Unstable angina",
        "D. Myocardial ischemia with injury",
        "E. Pericarditis"
      ],
      "correct": ["A", "D"],
      "pick": 2
    },
    "action": {
      "options": [
        "A. Administer aspirin and anticoagulation; place on continuous cardiac monitoring",
        "B. Activate STEMI alert for immediate PCI",
        "C. Administer furosemide IV as a first measure",
        "D. Discharge with follow-up cardiology appointment"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. Serial troponin levels (q6-8h)",
        "B. Continuous 12-lead ECG monitoring",
        "C. Blood pressure and heart rate",
        "D. Serum cholesterol",
        "E. Urine output"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "NSTEMI presents with ischemic symptoms and elevated troponin without ST elevation. Aspirin + anticoagulation (heparin/LMWH) and continuous cardiac monitoring are immediate priorities. STEMI alert is not indicated without ST elevation."
},
{
  "id": "ngn-bowtie-020",
  "type": "bow-tie",
  "category": "fundamentals",
  "difficulty": "hard",
  "stem": "A patient receiving TPN via a central line develops sudden shortness of breath, chest pain, and hypoxia with SpO2 88% after tubing is disconnected for a bag change. Breath sounds are absent on the left.",
  "bowTie": {
    "conditions": {
      "options": [
        "A. Air embolism",
        "B. Tension pneumothorax",
        "C. Catheter-related bloodstream infection",
        "D. Central line occlusion",
        "E. Pulmonary embolism"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "action": {
      "options": [
        "A. Place the patient in left lateral Trendelenburg position and notify the provider",
        "B. Apply a non-rebreather mask and await spontaneous resolution",
        "C. Clamp the central line and continue TPN via a peripheral IV",
        "D. Perform needle decompression immediately"
      ],
      "correct": ["A"],
      "pick": 1
    },
    "parameters": {
      "options": [
        "A. SpO2 and respiratory effort continuously",
        "B. Blood pressure and heart rate",
        "C. Central venous pressure",
        "D. TPN infusion rate",
        "E. Level of consciousness"
      ],
      "correct": ["A", "B"],
      "pick": 2
    }
  },
  "rationale": "Air embolism can occur during CVC tubing disconnection. Left lateral Trendelenburg (Durant's maneuver) traps air in the right ventricle apex away from the pulmonary outflow tract. High-flow oxygen helps reabsorb the air bubble. Continuous SpO2 and hemodynamic monitoring are essential."
},

# ─── CLOZE (16 new) ──────────────────────────────────────────────────────────
{
  "id": "ngn-cloze-005",
  "type": "cloze",
  "category": "cardiac",
  "difficulty": "medium",
  "stem": "Complete the statement about heart failure medications.",
  "cloze": {
    "template": "In a patient with heart failure with reduced ejection fraction (HFrEF), the medication class that reduces mortality by blocking neurohormonal activation is {{blank1}}, and the expected hemodynamic effect is {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["ACE inhibitors or ARBs", "loop diuretics", "digoxin"],
        "correct": "ACE inhibitors or ARBs"
      },
      {
        "id": "blank2",
        "choices": ["reduction in afterload and preload", "increased heart rate and contractility", "increased preload only"],
        "correct": "reduction in afterload and preload"
      }
    ]
  },
  "rationale": "ACE inhibitors and ARBs block the renin-angiotensin-aldosterone system, reducing vasoconstriction (afterload) and sodium/water retention (preload). This neurohormonal blockade improves survival in HFrEF."
},
{
  "id": "ngn-cloze-006",
  "type": "cloze",
  "category": "respiratory",
  "difficulty": "medium",
  "stem": "Complete the statement about pulse oximetry interpretation.",
  "cloze": {
    "template": "A pulse oximetry reading may be falsely {{blank1}} in a patient with carbon monoxide poisoning because the oximeter cannot distinguish oxyhemoglobin from {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["high (normal or elevated)", "low", "absent"],
        "correct": "high (normal or elevated)"
      },
      {
        "id": "blank2",
        "choices": ["carboxyhemoglobin", "methemoglobin", "deoxyhemoglobin"],
        "correct": "carboxyhemoglobin"
      }
    ]
  },
  "rationale": "Pulse oximeters measure light absorption at two wavelengths and cannot distinguish carboxyhemoglobin from oxyhemoglobin, giving falsely normal or elevated SpO2 in CO poisoning. Co-oximetry is required for accurate measurement."
},
{
  "id": "ngn-cloze-007",
  "type": "cloze",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Complete the statement about heparin therapy monitoring.",
  "cloze": {
    "template": "Unfractionated heparin therapy is monitored using the {{blank1}}, with a therapeutic range of {{blank2}} seconds for most indications.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["activated partial thromboplastin time (aPTT)", "prothrombin time (PT/INR)", "platelet count alone"],
        "correct": "activated partial thromboplastin time (aPTT)"
      },
      {
        "id": "blank2",
        "choices": ["60-100", "2.0-3.0", "150-400"],
        "correct": "60-100"
      }
    ]
  },
  "rationale": "Unfractionated heparin is titrated using the aPTT, with a target of approximately 60-100 seconds (1.5-2.5\u00d7 the control). The INR/PT monitors warfarin; the platelet count alone does not reflect anticoagulation intensity."
},
{
  "id": "ngn-cloze-008",
  "type": "cloze",
  "category": "fundamentals",
  "difficulty": "easy",
  "stem": "Complete the statement about standard precautions.",
  "cloze": {
    "template": "When a nurse anticipates splashing of blood or body fluids, the appropriate PPE includes {{blank1}}, and the hand hygiene agent after removing gloves is {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["gloves, gown, mask, and eye protection", "gloves only", "mask and gown only"],
        "correct": "gloves, gown, mask, and eye protection"
      },
      {
        "id": "blank2",
        "choices": ["soap and water or an alcohol-based hand rub", "alcohol-based hand rub only", "no hand hygiene is needed if gloves were used"],
        "correct": "soap and water or an alcohol-based hand rub"
      }
    ]
  },
  "rationale": "Anticipated splashing requires full splash precautions: gloves, gown, surgical mask, and eye protection. After glove removal, hand hygiene is always required \u2014 gloves do not replace hand hygiene."
},
{
  "id": "ngn-cloze-009",
  "type": "cloze",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Complete the statement about increased intracranial pressure (ICP) management.",
  "cloze": {
    "template": "A patient with increased ICP should be positioned with the head of bed elevated {{blank1}}, and the nurse should avoid {{blank2}}, which can increase intrathoracic pressure and impede venous drainage from the brain.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["30-45 degrees in a neutral position", "flat supine", "Trendelenburg position"],
        "correct": "30-45 degrees in a neutral position"
      },
      {
        "id": "blank2",
        "choices": ["Valsalva maneuvers, coughing, or suctioning without preoxygenation", "quiet speech at the bedside", "passive range of motion"],
        "correct": "Valsalva maneuvers, coughing, or suctioning without preoxygenation"
      }
    ]
  },
  "rationale": "HOB elevation 30-45\u00b0 promotes cerebral venous drainage. Activities that increase intrathoracic pressure (Valsalva, sustained coughing, prolonged suctioning) impede jugular venous return and raise ICP, and should be minimized or preceded by preoxygenation."
},
{
  "id": "ngn-cloze-010",
  "type": "cloze",
  "category": "maternal-child",
  "difficulty": "medium",
  "stem": "Complete the statement about Rh incompatibility.",
  "cloze": {
    "template": "An Rh-negative mother who delivers an Rh-positive infant should receive {{blank1}} within {{blank2}} of delivery to prevent Rh sensitization.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["RhoGAM (Rh immune globulin)", "fresh frozen plasma", "iron dextran"],
        "correct": "RhoGAM (Rh immune globulin)"
      },
      {
        "id": "blank2",
        "choices": ["72 hours", "7 days", "30 minutes"],
        "correct": "72 hours"
      }
    ]
  },
  "rationale": "RhoGAM prevents the Rh-negative mother from developing antibodies against Rh-positive fetal cells. It must be administered within 72 hours of delivery (or sensitizing event) to be effective."
},
{
  "id": "ngn-cloze-011",
  "type": "cloze",
  "category": "pharmacology",
  "difficulty": "medium",
  "stem": "Complete the statement about insulin administration safety.",
  "cloze": {
    "template": "Regular insulin reaches its peak action approximately {{blank1}} after subcutaneous injection, which means the nurse must ensure the patient receives {{blank2}} within that window.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["2-4 hours", "15-30 minutes", "8-12 hours"],
        "correct": "2-4 hours"
      },
      {
        "id": "blank2",
        "choices": ["a meal", "additional insulin", "IV glucose only"],
        "correct": "a meal"
      }
    ]
  },
  "rationale": "Regular (short-acting) insulin peaks at 2-4 hours after subcutaneous injection. A meal must be provided before or shortly after administration to prevent hypoglycemia at peak action."
},
{
  "id": "ngn-cloze-012",
  "type": "cloze",
  "category": "mental-health",
  "difficulty": "medium",
  "stem": "Complete the statement about therapeutic communication.",
  "cloze": {
    "template": "When a patient says \"I feel like no one cares about me,\" the most therapeutic nursing response is to use {{blank1}}, such as saying: {{blank2}}",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["reflection or restating", "false reassurance", "changing the subject"],
        "correct": "reflection or restating"
      },
      {
        "id": "blank2",
        "choices": ["\"It sounds like you're feeling alone and uncared for. Tell me more about that.\"", "\"I'm sure people do care about you \u2014 your family visits!\"", "\"Let's talk about something more positive.\""],
        "correct": "\"It sounds like you're feeling alone and uncared for. Tell me more about that.\""
      }
    ]
  },
  "rationale": "Reflection and restating acknowledge the patient's feelings without interpretation or judgment, encouraging further expression. False reassurance dismisses feelings, and changing the subject blocks therapeutic communication."
},
{
  "id": "ngn-cloze-013",
  "type": "cloze",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Complete the statement about burn injury management.",
  "cloze": {
    "template": "In the first 24 hours following a major burn, the priority IV fluid for resuscitation is {{blank1}}, and a urinary output of {{blank2}} mL/kg/hr in adults is the primary indicator of adequate resuscitation.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["lactated Ringer's solution", "5% dextrose in water", "albumin"],
        "correct": "lactated Ringer's solution"
      },
      {
        "id": "blank2",
        "choices": ["0.5-1", "3-5", "0.1-0.3"],
        "correct": "0.5-1"
      }
    ]
  },
  "rationale": "Lactated Ringer's is the standard resuscitation fluid for major burns (Parkland formula). Dextrose solutions are avoided in the first 24 hours. A urine output of 0.5-1 mL/kg/hr indicates adequate renal perfusion and is the primary endpoint for fluid titration."
},
{
  "id": "ngn-cloze-014",
  "type": "cloze",
  "category": "pediatrics",
  "difficulty": "medium",
  "stem": "Complete the statement about fever management in a febrile infant.",
  "cloze": {
    "template": "A rectal temperature of 38\u00b0C (100.4\u00b0F) in an infant less than {{blank1}} days old is considered a medical emergency because this age group is at high risk for {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["28", "60", "90"],
        "correct": "28"
      },
      {
        "id": "blank2",
        "choices": ["serious bacterial infection including meningitis and sepsis", "dehydration only", "febrile seizures"],
        "correct": "serious bacterial infection including meningitis and sepsis"
      }
    ]
  },
  "rationale": "Neonates under 28 days with any fever (\u226538\u00b0C rectal) require a full sepsis workup and empiric antibiotics. Their immune systems are immature, and bacterial infections can progress rapidly."
},
{
  "id": "ngn-cloze-015",
  "type": "cloze",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Complete the statement about acetaminophen toxicity.",
  "cloze": {
    "template": "The antidote for acetaminophen overdose is {{blank1}}, and the organ most at risk for damage is the {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["N-acetylcysteine (NAC)", "activated charcoal alone", "naloxone"],
        "correct": "N-acetylcysteine (NAC)"
      },
      {
        "id": "blank2",
        "choices": ["liver", "kidney", "heart"],
        "correct": "liver"
      }
    ]
  },
  "rationale": "Acetaminophen overdose is the most common cause of acute liver failure in the US. Its toxic metabolite (NAPQI) depletes hepatic glutathione and causes hepatocyte necrosis. N-acetylcysteine replenishes glutathione stores and is most effective within 8-10 hours of ingestion."
},
{
  "id": "ngn-cloze-016",
  "type": "cloze",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "Complete the statement about hyponatremia correction.",
  "cloze": {
    "template": "When correcting severe hyponatremia, correcting sodium too rapidly (faster than {{blank1}} mEq/L per 24 hours) can cause {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["8-12", "20", "2"],
        "correct": "8-12"
      },
      {
        "id": "blank2",
        "choices": ["osmotic demyelination syndrome (central pontine myelinolysis)", "hypernatremia and seizures", "pulmonary edema only"],
        "correct": "osmotic demyelination syndrome (central pontine myelinolysis)"
      }
    ]
  },
  "rationale": "Rapid correction of chronic hyponatremia (>8-12 mEq/L/24 hours) can cause osmotic demyelination syndrome (central pontine myelinolysis), a devastating neurological complication. Slow correction allows brain cells to re-adapt."
},
{
  "id": "ngn-cloze-017",
  "type": "cloze",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "Complete the statement about nasogastric tube placement verification.",
  "cloze": {
    "template": "The most reliable method to confirm nasogastric tube placement before initiating tube feeding is {{blank1}}, and the pH of aspirate confirming gastric placement is typically {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["radiographic (X-ray) confirmation", "auscultation of air insufflation", "observing for bubbling in water"],
        "correct": "radiographic (X-ray) confirmation"
      },
      {
        "id": "blank2",
        "choices": ["5 or less", "7-7.5", "8 or greater"],
        "correct": "5 or less"
      }
    ]
  },
  "rationale": "X-ray is the gold standard for initial NGT placement confirmation. The auscultation method is no longer considered reliable. Gastric aspirate pH of \u22645 supports gastric placement, but pH alone is not sufficient if the patient is on acid-suppressing therapy."
},
{
  "id": "ngn-cloze-018",
  "type": "cloze",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "Complete the statement about pericardial tamponade.",
  "cloze": {
    "template": "Beck's triad in pericardial tamponade consists of hypotension, muffled heart sounds, and {{blank1}}, and the emergency treatment to relieve pressure on the heart is {{blank2}}.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["jugular vein distention (JVD)", "peripheral edema", "crackles in the lungs"],
        "correct": "jugular vein distention (JVD)"
      },
      {
        "id": "blank2",
        "choices": ["pericardiocentesis", "emergency thoracotomy only", "diuresis with furosemide"],
        "correct": "pericardiocentesis"
      }
    ]
  },
  "rationale": "Beck's triad \u2014 hypotension, muffled heart sounds, and JVD \u2014 is the classic presentation of cardiac tamponade. Pericardiocentesis (needle aspiration of pericardial fluid) is the emergency treatment to relieve compression and restore cardiac output."
},
{
  "id": "ngn-cloze-019",
  "type": "cloze",
  "category": "maternal-child",
  "difficulty": "hard",
  "stem": "Complete the statement about placental abruption.",
  "cloze": {
    "template": "Placental abruption classically presents with {{blank1}} and painful uterine bleeding, and a major risk to the fetus is {{blank2}} from impaired placental gas exchange.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["sudden, severe abdominal pain and a board-like rigid uterus", "painless bright red vaginal bleeding", "cervical dilation without contractions"],
        "correct": "sudden, severe abdominal pain and a board-like rigid uterus"
      },
      {
        "id": "blank2",
        "choices": ["fetal hypoxia and distress", "fetal macrosomia", "congenital anomalies"],
        "correct": "fetal hypoxia and distress"
      }
    ]
  },
  "rationale": "Placental abruption presents with sudden, severe abdominal pain, a rigid uterus, and painful dark red vaginal bleeding. Separation impairs fetal oxygen delivery, causing acute fetal distress requiring emergent delivery."
},
{
  "id": "ngn-cloze-020",
  "type": "cloze",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Complete the statement about corticosteroid adverse effects.",
  "cloze": {
    "template": "A patient on long-term corticosteroid therapy is at risk for {{blank1}} due to the drug's effect on glucose metabolism, and for {{blank2}} due to calcium and bone resorption effects.",
    "blanks": [
      {
        "id": "blank1",
        "choices": ["hyperglycemia", "hypoglycemia", "hyponatremia"],
        "correct": "hyperglycemia"
      },
      {
        "id": "blank2",
        "choices": ["osteoporosis and fractures", "hypercalcemia", "nephrolithiasis"],
        "correct": "osteoporosis and fractures"
      }
    ]
  },
  "rationale": "Corticosteroids cause hyperglycemia by increasing gluconeogenesis and decreasing peripheral glucose uptake. Long-term use depletes calcium from bones and inhibits bone formation, leading to osteoporosis and increased fracture risk."
},

# ─── DRAG-DROP (16 new) ───────────────────────────────────────────────────────
{
  "id": "ngn-dragdrop-005",
  "type": "drag-drop",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "Place the steps for performing CPR on an unresponsive adult in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Verify scene safety and determine unresponsiveness"},
      {"id": "i2", "text": "Call for help and activate emergency response/retrieve AED"},
      {"id": "i3", "text": "Check for pulse for no more than 10 seconds"},
      {"id": "i4", "text": "Begin chest compressions at 100-120/min, depth 2-2.4 inches"},
      {"id": "i5", "text": "Open airway and deliver 2 rescue breaths (30:2 ratio)"},
      {"id": "i6", "text": "Apply and use AED as soon as available"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "AHA CPR sequence: ensure scene safety, call for help and get the AED, check pulse (no more than 10 seconds), begin compressions immediately if no pulse, deliver breaths in 30:2 ratio, and use the AED as soon as it arrives."
},
{
  "id": "ngn-dragdrop-006",
  "type": "drag-drop",
  "category": "pharmacology",
  "difficulty": "medium",
  "stem": "Place the steps for safe medication administration in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Check the medication administration record (MAR) against the provider order"},
      {"id": "i2", "text": "Retrieve the medication and perform the second check of the 10 rights"},
      {"id": "i3", "text": "Perform hand hygiene"},
      {"id": "i4", "text": "Verify patient identity using two identifiers (name and DOB/MRN)"},
      {"id": "i5", "text": "Administer the medication and document in the MAR"},
      {"id": "i6", "text": "Assess and monitor the patient for therapeutic effect and adverse reactions"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Safe medication administration: MAR/order reconciliation, medication preparation with rights verification, hand hygiene, two-patient-identifier verification at the bedside, administration, documentation, and post-administration monitoring."
},
{
  "id": "ngn-dragdrop-007",
  "type": "drag-drop",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "A nurse is performing a sterile wound irrigation and dressing change. Place the steps in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Perform hand hygiene and don clean gloves; remove the old dressing"},
      {"id": "i2", "text": "Assess the wound (size, depth, drainage, odor, surrounding skin)"},
      {"id": "i3", "text": "Remove clean gloves, perform hand hygiene, and open sterile supplies"},
      {"id": "i4", "text": "Don sterile gloves and irrigate the wound"},
      {"id": "i5", "text": "Apply the prescribed sterile dressing"},
      {"id": "i6", "text": "Remove sterile gloves, dispose of materials, and document the assessment"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Wound dressing changes proceed from clean to sterile: remove the old dressing with clean gloves, assess, transition to sterile gloves after disposing of soiled items, irrigate, apply new dressing, then document. Maintaining the clean-to-sterile transition prevents wound contamination."
},
{
  "id": "ngn-dragdrop-008",
  "type": "drag-drop",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Place the nursing actions for a patient with suspected stroke in the correct priority sequence.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Perform rapid neurological assessment using the NIHSS"},
      {"id": "i2", "text": "Activate the stroke team alert"},
      {"id": "i3", "text": "Obtain a STAT non-contrast CT head scan"},
      {"id": "i4", "text": "Establish IV access and draw STAT labs (glucose, INR, CBC)"},
      {"id": "i5", "text": "Evaluate eligibility for IV alteplase (tPA) with the physician"},
      {"id": "i6", "text": "Administer tPA within the treatment window if eligible"}
    ],
    "correctOrder": ["i2", "i1", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Stroke protocol: alert the team first, then rapidly assess deficits, obtain CT to rule out hemorrhage, draw labs, determine tPA eligibility, and administer within the time window. 'Time is brain.'"
},
{
  "id": "ngn-dragdrop-009",
  "type": "drag-drop",
  "category": "maternal-child",
  "difficulty": "medium",
  "stem": "Place the immediate nursing priorities for a newborn at delivery in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Dry the newborn vigorously and stimulate"},
      {"id": "i2", "text": "Assess tone, color, and respiratory effort"},
      {"id": "i3", "text": "Provide warmth by placing under radiant warmer"},
      {"id": "i4", "text": "Clear the airway if necessary (suction only if secretions present)"},
      {"id": "i5", "text": "Assign 1-minute Apgar score"},
      {"id": "i6", "text": "Initiate resuscitation per NRP if needed; assign 5-minute Apgar"}
    ],
    "correctOrder": ["i3", "i1", "i4", "i2", "i5", "i6"]
  },
  "rationale": "NRP algorithm: provide warmth, dry and stimulate, clear the airway if needed, evaluate the infant, score the Apgar at 1 minute, and escalate to resuscitation if needed with a 5-minute Apgar."
},
{
  "id": "ngn-dragdrop-010",
  "type": "drag-drop",
  "category": "prioritization",
  "difficulty": "hard",
  "stem": "The nurse receives report on four patients. Place them in order of priority for assessment (first to last).",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Patient with SpO2 of 86% and new onset confusion"},
      {"id": "i2", "text": "Patient with a blood glucose of 52 mg/dL reporting shakiness"},
      {"id": "i3", "text": "Patient with mild surgical incision pain rated 4/10, vitals stable"},
      {"id": "i4", "text": "Patient requesting assistance to the bathroom"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4"]
  },
  "rationale": "SpO2 86% with altered mental status is a respiratory emergency and highest priority. Symptomatic hypoglycemia (glucose 52) requires rapid glucose administration. Pain that is stable is third. A bathroom request can be delegated."
},
{
  "id": "ngn-dragdrop-011",
  "type": "drag-drop",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "Place the steps for removing PPE after caring for a patient on contact precautions in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Remove gloves (peel off without touching outer surface)"},
      {"id": "i2", "text": "Perform hand hygiene"},
      {"id": "i3", "text": "Remove gown (roll away from body without touching outer surface)"},
      {"id": "i4", "text": "Remove mask or respirator"},
      {"id": "i5", "text": "Perform final hand hygiene after exiting the room"}
    ],
    "correctOrder": ["i1", "i3", "i4", "i2", "i5"]
  },
  "rationale": "CDC PPE doffing sequence: remove gloves first (most contaminated), then gown (rolling inward), then mask (touching only the ties/straps). Perform hand hygiene before and after removing the mask, and a final hand hygiene after exiting the room."
},
{
  "id": "ngn-dragdrop-012",
  "type": "drag-drop",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Place the steps for initiating a continuous heparin infusion in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Review the provider order and weight-based heparin protocol"},
      {"id": "i2", "text": "Draw baseline aPTT, CBC, and PT"},
      {"id": "i3", "text": "Calculate the loading bolus dose based on patient weight"},
      {"id": "i4", "text": "Administer the IV bolus dose and start the infusion"},
      {"id": "i5", "text": "Recheck aPTT 6 hours after initiation and adjust per protocol"},
      {"id": "i6", "text": "Document the bolus dose, infusion rate, and initial labs"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i6", "i5"]
  },
  "rationale": "A heparin infusion begins with order review and baseline labs (aPTT and CBC before the first dose). The weight-based bolus is calculated, administered, the infusion started, everything documented, and the aPTT rechecked at 6 hours to guide dose adjustments."
},
{
  "id": "ngn-dragdrop-013",
  "type": "drag-drop",
  "category": "cardiac",
  "difficulty": "medium",
  "stem": "Place the steps for performing a 12-lead ECG on a patient in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Explain the procedure and have the patient lie still"},
      {"id": "i2", "text": "Prepare the skin (clean, dry, clip hair if needed)"},
      {"id": "i3", "text": "Apply limb electrodes to the correct locations"},
      {"id": "i4", "text": "Apply the six precordial chest leads (V1-V6)"},
      {"id": "i5", "text": "Obtain the tracing with the patient at rest and not speaking"},
      {"id": "i6", "text": "Label the tracing and communicate findings to the provider"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Accurate ECG acquisition requires patient cooperation, proper skin preparation, correct electrode placement (limb leads first, then precordial), still quiet acquisition, and immediate provider communication for suspected ACS."
},
{
  "id": "ngn-dragdrop-014",
  "type": "drag-drop",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "Place the nursing actions for a patient experiencing a fall in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Lower the patient safely to the floor if possible; do not leave them alone"},
      {"id": "i2", "text": "Assess the patient for injuries (head, extremities, vital signs)"},
      {"id": "i3", "text": "Notify the provider and document the fall per facility policy"},
      {"id": "i4", "text": "Implement post-fall safety measures and reassess fall risk"},
      {"id": "i5", "text": "Complete an incident/occurrence report per facility policy"},
      {"id": "i6", "text": "Communicate the event to the oncoming shift during handoff"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "When a patient falls: prevent further injury first, assess for injuries before moving, notify the provider, implement prevention measures, complete the incident report (not part of the medical record), and include it in the handoff."
},
{
  "id": "ngn-dragdrop-015",
  "type": "drag-drop",
  "category": "pediatrics",
  "difficulty": "medium",
  "stem": "Place the steps for administering oral medication to a 2-year-old child in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Calculate the weight-based dose and verify against the safe dose range"},
      {"id": "i2", "text": "Prepare the correct amount in an oral syringe"},
      {"id": "i3", "text": "Verify the child's identity using two identifiers"},
      {"id": "i4", "text": "Position the child in a slightly upright position"},
      {"id": "i5", "text": "Administer the medication slowly into the side of the cheek (not the throat)"},
      {"id": "i6", "text": "Document the administration and observe for desired effects"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Pediatric medication safety: weight-based dose calculation and safe dose range verification first, oral syringe for accuracy, identity confirmation, upright positioning, slow administration into the cheek (not the throat to prevent choking), then document and monitor."
},
{
  "id": "ngn-dragdrop-016",
  "type": "drag-drop",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Place the nursing actions for chest tube insertion preparation in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Obtain informed consent and verify the correct site using imaging"},
      {"id": "i2", "text": "Gather equipment and set up the water-seal drainage system with sterile water"},
      {"id": "i3", "text": "Position the patient appropriately and pre-medicate for pain/anxiety"},
      {"id": "i4", "text": "Perform a time-out with the team"},
      {"id": "i5", "text": "Assist with insertion using sterile technique"},
      {"id": "i6", "text": "Confirm placement with post-procedure chest X-ray and assess drainage"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Chest tube insertion: consent and imaging verification prevent wrong-site errors, equipment preparation prevents interruptions, positioning and analgesia ensure cooperation, a timeout is mandated, sterile insertion follows, and X-ray confirms placement."
},
{
  "id": "ngn-dragdrop-017",
  "type": "drag-drop",
  "category": "maternal-child",
  "difficulty": "hard",
  "stem": "Place the interventions for a patient in active labor who develops a sudden cord prolapse in the correct priority order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Call for emergency help and notify the provider immediately"},
      {"id": "i2", "text": "With a gloved hand, elevate the presenting part off the cord"},
      {"id": "i3", "text": "Position the patient in knee-chest or Trendelenburg position"},
      {"id": "i4", "text": "Apply moist warm saline-soaked gauze to protect the cord if it is external"},
      {"id": "i5", "text": "Prepare for emergency cesarean delivery"},
      {"id": "i6", "text": "Administer supplemental oxygen via face mask"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i6", "i5"]
  },
  "rationale": "Cord prolapse is an obstetric emergency. Calling for help is simultaneous with manually elevating the presenting fetal part to relieve cord compression. Knee-chest or Trendelenburg positioning also relieves pressure. The cord is kept moist if external. Oxygen is applied while preparing for emergency cesarean."
},
{
  "id": "ngn-dragdrop-018",
  "type": "drag-drop",
  "category": "mental-health",
  "difficulty": "medium",
  "stem": "Place the nursing interventions for a patient experiencing an acute panic attack in the correct priority order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Stay with the patient and speak in a calm, low, firm voice"},
      {"id": "i2", "text": "Move the patient to a quiet, low-stimulation environment"},
      {"id": "i3", "text": "Guide the patient through slow, controlled breathing"},
      {"id": "i4", "text": "Administer prescribed anxiolytic (e.g., lorazepam) if ordered"},
      {"id": "i5", "text": "After resolution, debrief the patient and discuss coping strategies"},
      {"id": "i6", "text": "Document the episode and patient response"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "During a panic attack, the nurse's presence and calm demeanor are the first priority. Reducing stimulation, guiding breathing, and administering medication if needed follow. After the acute episode, patient education and coping strategy discussion help prevent future escalations."
},
{
  "id": "ngn-dragdrop-019",
  "type": "drag-drop",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Place the correct steps for care of a patient with a newly placed AV fistula for hemodialysis in the correct priority order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Assess for the presence of a bruit and thrill over the fistula site"},
      {"id": "i2", "text": "Avoid blood draws, IV access, and blood pressure measurements in the fistula arm"},
      {"id": "i3", "text": "Instruct the patient to avoid tight clothing, watches, or jewelry on the fistula arm"},
      {"id": "i4", "text": "Teach the patient to perform daily fistula checks (thrill and bruit) at home"},
      {"id": "i5", "text": "Report absence of thrill or bruit to the provider immediately (possible clotting)"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5"]
  },
  "rationale": "AV fistula care: first verify patency (thrill felt, bruit heard), then implement all protection measures (no BP/IV/labs in that arm, no compression), teach self-monitoring, and establish emergency reporting criteria. A missing bruit or thrill indicates thrombosis requiring immediate intervention."
},
{
  "id": "ngn-dragdrop-020",
  "type": "drag-drop",
  "category": "respiratory",
  "difficulty": "medium",
  "stem": "Place the steps of postural drainage therapy for a patient with excess pulmonary secretions in the correct order.",
  "dragDrop": {
    "items": [
      {"id": "i1", "text": "Assess the patient's respiratory status and review any contraindications"},
      {"id": "i2", "text": "Administer prescribed bronchodilator 20-30 minutes prior if ordered"},
      {"id": "i3", "text": "Position the patient to drain the targeted lung segment"},
      {"id": "i4", "text": "Perform chest percussion and vibration over the targeted area"},
      {"id": "i5", "text": "Instruct the patient to cough or suction if unable to cough"},
      {"id": "i6", "text": "Assess breath sounds and document the amount and character of secretions"}
    ],
    "correctOrder": ["i1", "i2", "i3", "i4", "i5", "i6"]
  },
  "rationale": "Postural drainage: respiratory assessment and contraindication review first, pre-treatment bronchodilator loosens secretions, positioning targets the specific segment, percussion and vibration mobilize secretions, coughing/suctioning clears them, and auscultation confirms effectiveness."
},

# ─── TREND (16 new) ───────────────────────────────────────────────────────────
{
  "id": "ngn-trend-005",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "The nurse is monitoring blood glucose following initiation of continuous insulin infusion for hyperglycemia.",
  "trend": {
    "metricLabel": "Blood Glucose",
    "unit": "mg/dL",
    "timeline": [
      {"time": "0 hr", "value": 420},
      {"time": "2 hr", "value": 310},
      {"time": "4 hr", "value": 180},
      {"time": "6 hr", "value": 68}
    ],
    "options": [
      "A. The trend shows adequate glucose control; continue the current infusion rate",
      "B. The trend shows hypoglycemia developing and the infusion rate should be reduced or stopped",
      "C. The trend shows the insulin is ineffective and the dose should be increased",
      "D. The trend is within the expected normal range throughout"
    ],
    "correct": "B"
  },
  "rationale": "A blood glucose of 68 mg/dL represents hypoglycemia. The rapid downward trend indicates the insulin infusion rate is too high. The infusion should be reduced or stopped per protocol. Target glucose during insulin infusion therapy is typically 140-180 mg/dL for critically ill patients."
},
{
  "id": "ngn-trend-006",
  "type": "trend",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "The nurse is reviewing a patient's urine output following cardiac surgery. What does this trend indicate?",
  "trend": {
    "metricLabel": "Urine Output",
    "unit": "mL/hr",
    "timeline": [
      {"time": "0800", "value": 65},
      {"time": "1000", "value": 42},
      {"time": "1200", "value": 25},
      {"time": "1400", "value": 12}
    ],
    "options": [
      "A. The output is adequate; no intervention is needed",
      "B. The trend indicates decreasing renal perfusion and should be reported to the provider",
      "C. The trend reflects expected diuresis after cardiac surgery",
      "D. The trend indicates excessive fluid overload"
    ],
    "correct": "B"
  },
  "rationale": "Urine output less than 30 mL/hr for two or more consecutive hours indicates oliguria and insufficient renal perfusion. The progressive decline to 12 mL/hr after cardiac surgery raises concern for acute kidney injury and must be reported immediately."
},
{
  "id": "ngn-trend-007",
  "type": "trend",
  "category": "pharmacology",
  "difficulty": "medium",
  "stem": "The nurse is monitoring blood pressure over 4 hours following initiation of a labetalol infusion for hypertensive urgency.",
  "trend": {
    "metricLabel": "Systolic Blood Pressure",
    "unit": "mmHg",
    "timeline": [
      {"time": "0 min", "value": 218},
      {"time": "60 min", "value": 188},
      {"time": "120 min", "value": 154},
      {"time": "180 min", "value": 122}
    ],
    "options": [
      "A. The BP is decreasing too rapidly and the infusion should be stopped",
      "B. The BP trend shows an appropriate gradual reduction in hypertensive urgency",
      "C. The BP remains dangerously elevated throughout",
      "D. The trend indicates the patient is developing orthostatic hypotension"
    ],
    "correct": "B"
  },
  "rationale": "In hypertensive urgency, the goal is a gradual reduction in BP by 10-20% in the first hour, avoiding excessive drops that can cause end-organ ischemia. A reduction from 218 to 122 over 3 hours is controlled and appropriate."
},
{
  "id": "ngn-trend-008",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "The nurse is monitoring serum sodium in a patient who received a rapid infusion of hypotonic IV fluids.",
  "trend": {
    "metricLabel": "Serum Sodium",
    "unit": "mEq/L",
    "timeline": [
      {"time": "Baseline", "value": 140},
      {"time": "4 hr", "value": 136},
      {"time": "8 hr", "value": 129},
      {"time": "12 hr", "value": 122}
    ],
    "options": [
      "A. The trend shows normal postoperative fluctuations",
      "B. The trend indicates dilutional hyponatremia requiring intervention",
      "C. The trend shows appropriate rehydration",
      "D. The trend indicates hypernatremia"
    ],
    "correct": "B"
  },
  "rationale": "A rapid fall in serum sodium to 122 mEq/L indicates severe dilutional hyponatremia from excessive hypotonic fluid administration. Below 125 mEq/L, patients are at risk for cerebral edema, altered mental status, and seizures. Immediate provider notification and fluid restriction are required."
},
{
  "id": "ngn-trend-009",
  "type": "trend",
  "category": "maternal-child",
  "difficulty": "medium",
  "stem": "The nurse is reviewing cervical dilation progress in a patient at 39 weeks gestation in active labor. What does this trend indicate?",
  "trend": {
    "metricLabel": "Cervical Dilation",
    "unit": "cm",
    "timeline": [
      {"time": "0800", "value": 6},
      {"time": "1000", "value": 7},
      {"time": "1200", "value": 7},
      {"time": "1400", "value": 7}
    ],
    "options": [
      "A. The trend shows normal active labor progression",
      "B. The trend shows arrest of active phase (labor dystocia) requiring evaluation",
      "C. The trend shows transition phase is imminent",
      "D. The trend shows the patient needs more time and no intervention is warranted yet"
    ],
    "correct": "B"
  },
  "rationale": "In active labor, cervical dilation should progress at least 1 cm per hour. Arrest of dilation (no change for \u22652 hours) in the active phase is labor dystocia and requires provider evaluation."
},
{
  "id": "ngn-trend-010",
  "type": "trend",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "A patient receiving vancomycin has the following trough levels drawn prior to each dose over three days.",
  "trend": {
    "metricLabel": "Vancomycin Trough",
    "unit": "mcg/mL",
    "timeline": [
      {"time": "Day 1", "value": 8},
      {"time": "Day 2", "value": 14},
      {"time": "Day 3", "value": 22}
    ],
    "options": [
      "A. The trough is subtherapeutic; the dose should be increased",
      "B. The trough is now supratherapeutic and the dose should be held and provider notified",
      "C. The trough is within the therapeutic range for all three days",
      "D. The trend reflects normal renal clearance and requires no action"
    ],
    "correct": "B"
  },
  "rationale": "Vancomycin trough targets for serious infections are typically 15-20 mcg/mL. A trough of 22 mcg/mL is supratherapeutic, increasing the risk of nephrotoxicity and ototoxicity. The dose should be held and the provider notified."
},
{
  "id": "ngn-trend-011",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "The nurse is reviewing a patient's hemoglobin trend following a gastrointestinal bleed.",
  "trend": {
    "metricLabel": "Hemoglobin",
    "unit": "g/dL",
    "timeline": [
      {"time": "Admission", "value": 11.2},
      {"time": "6 hr", "value": 9.6},
      {"time": "12 hr", "value": 7.8},
      {"time": "18 hr", "value": 6.4}
    ],
    "options": [
      "A. The trend reflects normal dilution from IV fluids",
      "B. The trend indicates ongoing blood loss requiring urgent intervention",
      "C. The trend is within acceptable limits for a GI bleed",
      "D. The trend indicates the patient needs oral iron replacement"
    ],
    "correct": "B"
  },
  "rationale": "A progressive hemoglobin decline to 6.4 g/dL indicates continued significant blood loss. Most transfusion thresholds are triggered at Hgb < 7-8 g/dL with ongoing bleeding. Urgent intervention includes blood transfusion and endoscopy."
},
{
  "id": "ngn-trend-012",
  "type": "trend",
  "category": "pediatrics",
  "difficulty": "hard",
  "stem": "The nurse is reviewing weight trend of a 4-month-old infant at consecutive well-child visits.",
  "trend": {
    "metricLabel": "Weight",
    "unit": "kg",
    "timeline": [
      {"time": "Birth", "value": 3.4},
      {"time": "2 months", "value": 5.1},
      {"time": "4 months", "value": 5.3}
    ],
    "options": [
      "A. The trend shows normal infant growth",
      "B. The trend shows a significant deceleration in weight gain suggesting failure to thrive",
      "C. The trend shows the infant is obese",
      "D. The trend is within the expected range and no follow-up is needed"
    ],
    "correct": "B"
  },
  "rationale": "Infants typically double their birth weight by 4-5 months. This infant gained only 0.2 kg between 2 and 4 months, representing a significant deceleration. Failure to thrive requires evaluation for inadequate intake, absorption problems, or underlying illness."
},
{
  "id": "ngn-trend-013",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "A patient with pneumonia has the following temperature trend over 3 days while on IV antibiotics.",
  "trend": {
    "metricLabel": "Temperature",
    "unit": "\u00b0F",
    "timeline": [
      {"time": "Day 1", "value": 102.8},
      {"time": "Day 2", "value": 101.4},
      {"time": "Day 3", "value": 104.2}
    ],
    "options": [
      "A. The trend shows the patient is responding to antibiotic therapy",
      "B. The trend suggests treatment failure or a new complication requiring reassessment",
      "C. The trend is expected with pneumonia and requires no action",
      "D. The trend reflects diurnal temperature variation"
    ],
    "correct": "B"
  },
  "rationale": "A fever that initially decreases but then spikes higher during antibiotic therapy suggests treatment failure, antibiotic resistance, or a complication such as empyema or sepsis. A new clinical evaluation is warranted."
},
{
  "id": "ngn-trend-014",
  "type": "trend",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "The nurse is monitoring a patient's central venous pressure (CVP) during aggressive fluid resuscitation for septic shock.",
  "trend": {
    "metricLabel": "CVP",
    "unit": "mmHg",
    "timeline": [
      {"time": "0 hr", "value": 2},
      {"time": "1 hr", "value": 5},
      {"time": "2 hr", "value": 8},
      {"time": "3 hr", "value": 14}
    ],
    "options": [
      "A. The trend shows hypovolemia persists and fluids should be increased",
      "B. The trend shows fluid resuscitation is complete and additional fluids may cause overload",
      "C. The trend shows normal values throughout",
      "D. The trend indicates cardiogenic shock"
    ],
    "correct": "B"
  },
  "rationale": "CVP of 8-12 mmHg is generally the resuscitation target in the sepsis bundle. A CVP of 14 mmHg indicates the patient may be approaching fluid overload. Additional fluid boluses should be held and hemodynamic status reassessed."
},
{
  "id": "ngn-trend-015",
  "type": "trend",
  "category": "mental-health",
  "difficulty": "medium",
  "stem": "The nurse is reviewing a patient's mood ratings during inpatient treatment for major depressive disorder.",
  "trend": {
    "metricLabel": "PHQ-9 Depression Score",
    "unit": "points",
    "timeline": [
      {"time": "Admission (Day 1)", "value": 22},
      {"time": "Day 4", "value": 18},
      {"time": "Day 7", "value": 14},
      {"time": "Day 10", "value": 9}
    ],
    "options": [
      "A. The trend shows worsening depression requiring medication adjustment",
      "B. The trend shows improvement in depressive symptoms with treatment",
      "C. The trend is within the normal range for a healthy person",
      "D. The trend indicates the patient is at increased suicide risk"
    ],
    "correct": "B"
  },
  "rationale": "PHQ-9 scores: 20+ = severe, 15-19 = moderately severe, 10-14 = moderate, 5-9 = mild, <5 = minimal. A decline from 22 (severe) to 9 (mild) over 10 days indicates meaningful improvement in depressive symptoms."
},
{
  "id": "ngn-trend-016",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "The nurse is monitoring INR after a warfarin dose decrease was made three days ago.",
  "trend": {
    "metricLabel": "INR",
    "unit": "",
    "timeline": [
      {"time": "Day 1 (pre-change)", "value": 4.8},
      {"time": "Day 2", "value": 3.9},
      {"time": "Day 3", "value": 3.1},
      {"time": "Day 4", "value": 2.4}
    ],
    "options": [
      "A. The INR remains critically elevated and vitamin K should be administered",
      "B. The INR is trending appropriately toward the therapeutic range after dose reduction",
      "C. The INR is subtherapeutic and the warfarin dose should be increased",
      "D. The trend indicates heparin should be added immediately"
    ],
    "correct": "B"
  },
  "rationale": "The therapeutic INR for most indications is 2.0-3.0. After a dose reduction, the INR is declining steadily from a supratherapeutic 4.8 toward a now-therapeutic 2.4. This trend shows an appropriate response and the approach should continue with close monitoring."
},
{
  "id": "ngn-trend-017",
  "type": "trend",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "The nurse is monitoring SpO2 during a spontaneous breathing trial (SBT) in preparation for extubation.",
  "trend": {
    "metricLabel": "SpO2",
    "unit": "%",
    "timeline": [
      {"time": "0 min", "value": 97},
      {"time": "15 min", "value": 94},
      {"time": "30 min", "value": 89},
      {"time": "45 min", "value": 85}
    ],
    "options": [
      "A. The patient is passing the SBT and extubation should proceed",
      "B. The patient is failing the SBT and mechanical ventilation should be resumed",
      "C. The trend shows normal SpO2 variation during an SBT",
      "D. The trend indicates the patient needs additional sedation"
    ],
    "correct": "B"
  },
  "rationale": "A successful SBT requires SpO2 \u2265 90-92% throughout. A progressive fall to 85% indicates the patient cannot maintain adequate gas exchange independently. Mechanical ventilation must be resumed and the cause of failure investigated."
},
{
  "id": "ngn-trend-018",
  "type": "trend",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "The nurse is reviewing a patient's pain scores during the postoperative period following abdominal surgery.",
  "trend": {
    "metricLabel": "Pain Score (0-10)",
    "unit": "NRS",
    "timeline": [
      {"time": "0800", "value": 8},
      {"time": "0900 (after IV morphine)", "value": 5},
      {"time": "1100", "value": 3},
      {"time": "1300", "value": 7}
    ],
    "options": [
      "A. The trend shows adequate pain control throughout; no action needed",
      "B. The trend shows the analgesic is wearing off with return of pain and reassessment is needed",
      "C. The trend indicates the patient is developing opioid tolerance",
      "D. The trend shows the patient should be discharged with oral pain medication"
    ],
    "correct": "B"
  },
  "rationale": "The pain score decreased from 8 to 3 after morphine but has rebounded to 7, suggesting the analgesia is wearing off. The nurse should reassess the pain, notify the provider, and evaluate whether the analgesic regimen needs adjustment."
},
{
  "id": "ngn-trend-019",
  "type": "trend",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "The nurse is reviewing a patient's troponin I trend following chest pain onset in the emergency department.",
  "trend": {
    "metricLabel": "Troponin I",
    "unit": "ng/mL",
    "timeline": [
      {"time": "0 hr (arrival)", "value": 0.03},
      {"time": "3 hr", "value": 0.28},
      {"time": "6 hr", "value": 1.94},
      {"time": "12 hr", "value": 3.41}
    ],
    "options": [
      "A. The trend is within the normal range and rules out myocardial infarction",
      "B. The rising troponin trend confirms myocardial injury and myocardial infarction",
      "C. The trend indicates pericarditis, not MI",
      "D. The trend shows normal troponin kinetics after a non-cardiac event"
    ],
    "correct": "B"
  },
  "rationale": "Normal troponin I is < 0.04 ng/mL. The progressive rise from 0.03 to 3.41 ng/mL is a classic rising troponin pattern confirming myocardial injury. Serial troponin measurement (0 and 3-6 hours) is the diagnostic standard for MI."
},
{
  "id": "ngn-trend-020",
  "type": "trend",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "The nurse is monitoring a patient's temperature following a blood transfusion reaction that was stopped 2 hours ago.",
  "trend": {
    "metricLabel": "Temperature",
    "unit": "\u00b0F",
    "timeline": [
      {"time": "Reaction identified", "value": 101.8},
      {"time": "30 min post-stop", "value": 100.6},
      {"time": "1 hr post-stop", "value": 100.1},
      {"time": "2 hr post-stop", "value": 99.0}
    ],
    "options": [
      "A. The temperature trend indicates a worsening transfusion reaction",
      "B. The temperature trend shows the febrile reaction is resolving after the transfusion was stopped",
      "C. The trend indicates a hemolytic reaction is occurring",
      "D. The trend means the transfusion can be safely restarted"
    ],
    "correct": "B"
  },
  "rationale": "A gradually resolving fever after stopping a blood transfusion is consistent with a febrile non-hemolytic transfusion reaction (FNHTR), the most common transfusion reaction. The temperature decline confirms the causative agent has been removed. The transfusion should not be restarted."
},

# ─── HOTSPOT (16 new) ─────────────────────────────────────────────────────────
{
  "id": "ngn-hotspot-005",
  "type": "hotspot",
  "category": "cardiac",
  "difficulty": "medium",
  "stem": "The nurse is auscultating heart sounds. Identify the location where the mitral valve (bicuspid) is best auscultated.",
  "hotspot": {
    "diagramLabel": "Simplified anterior chest with cardiac auscultation points",
    "regions": [
      {"id": "r1", "label": "Aortic area: 2nd ICS, right sternal border", "x": 60, "y": 22},
      {"id": "r2", "label": "Pulmonic area: 2nd ICS, left sternal border", "x": 40, "y": 22},
      {"id": "r3", "label": "Erb's point: 3rd ICS, left sternal border", "x": 42, "y": 38},
      {"id": "r4", "label": "Tricuspid area: 4th-5th ICS, left lower sternal border", "x": 44, "y": 52},
      {"id": "r5", "label": "Mitral area: 5th ICS, left midclavicular line", "x": 32, "y": 58}
    ],
    "correctRegionId": "r5"
  },
  "rationale": "The mitral (bicuspid) valve is best heard at the apex of the heart, located at the 5th intercostal space, left midclavicular line \u2014 the same location as the point of maximal impulse (PMI). This is where mitral murmurs and S3/S4 gallops are most prominent."
},
{
  "id": "ngn-hotspot-006",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "A nurse is preparing to administer a subcutaneous injection of insulin. Identify the preferred injection site for insulin administration.",
  "hotspot": {
    "diagramLabel": "Simplified anterior body diagram showing injection sites",
    "regions": [
      {"id": "r1", "label": "Abdomen (2 inches from umbilicus)", "x": 50, "y": 42},
      {"id": "r2", "label": "Outer upper arm (deltoid region)", "x": 20, "y": 28},
      {"id": "r3", "label": "Anterior thigh", "x": 45, "y": 70},
      {"id": "r4", "label": "Upper buttock/hip (ventrogluteal)", "x": 60, "y": 65}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "The abdomen is the preferred site for insulin injection because it provides the most rapid and consistent absorption, especially the area 2 inches from the umbilicus. Consistent site rotation within the same region helps prevent lipodystrophy."
},
{
  "id": "ngn-hotspot-007",
  "type": "hotspot",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "The nurse is assessing a patient with a right pleural effusion. Identify the area where breath sounds will be most diminished.",
  "hotspot": {
    "diagramLabel": "Simplified posterior lung diagram",
    "regions": [
      {"id": "r1", "label": "Right upper lung field", "x": 65, "y": 20},
      {"id": "r2", "label": "Right lower lung field", "x": 65, "y": 72},
      {"id": "r3", "label": "Left upper lung field", "x": 35, "y": 20},
      {"id": "r4", "label": "Left lower lung field", "x": 35, "y": 72},
      {"id": "r5", "label": "Midsternal area", "x": 50, "y": 45}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "Fluid in the pleural space accumulates in dependent areas due to gravity. In a right-sided pleural effusion, the right lower lung field will have the most diminished or absent breath sounds, dullness to percussion, and decreased fremitus."
},
{
  "id": "ngn-hotspot-008",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "easy",
  "stem": "The nurse is preparing to administer a ventrogluteal intramuscular injection. Identify the ventrogluteal injection site.",
  "hotspot": {
    "diagramLabel": "Simplified lateral hip/buttock diagram",
    "regions": [
      {"id": "r1", "label": "Dorsogluteal (upper outer buttock)", "x": 55, "y": 28},
      {"id": "r2", "label": "Ventrogluteal (lateral hip triangle between iliac crest and greater trochanter)", "x": 38, "y": 52},
      {"id": "r3", "label": "Vastus lateralis (lateral thigh)", "x": 42, "y": 72},
      {"id": "r4", "label": "Sciatic nerve area", "x": 62, "y": 55}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "The ventrogluteal site is the preferred IM injection site for adults because it is free of major blood vessels and nerves. It is located in the triangle formed by the anterior superior iliac spine, iliac crest, and greater trochanter."
},
{
  "id": "ngn-hotspot-009",
  "type": "hotspot",
  "category": "cardiac",
  "difficulty": "medium",
  "stem": "The nurse is performing CPR on an unresponsive adult. Identify the correct hand placement for chest compressions.",
  "hotspot": {
    "diagramLabel": "Simplified anterior chest diagram",
    "regions": [
      {"id": "r1", "label": "Upper third of sternum (manubrium)", "x": 50, "y": 18},
      {"id": "r2", "label": "Lower half of sternum (between nipple line and xiphoid)", "x": 50, "y": 45},
      {"id": "r3", "label": "Xiphoid process", "x": 50, "y": 68},
      {"id": "r4", "label": "Left lateral chest wall", "x": 22, "y": 45}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "AHA guidelines specify compressions on the lower half of the sternum (between the nipple line and xiphoid process). Compressions over the xiphoid can cause hepatic laceration; the upper sternum is ineffective for ventricular compression."
},
{
  "id": "ngn-hotspot-010",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "A nurse is assessing peripheral pulses. Identify the location to palpate the dorsalis pedis pulse.",
  "hotspot": {
    "diagramLabel": "Simplified diagram of the dorsal (top) surface of the foot",
    "regions": [
      {"id": "r1", "label": "Lateral border of the foot", "x": 80, "y": 50},
      {"id": "r2", "label": "Plantar surface (sole) of the foot", "x": 50, "y": 85},
      {"id": "r3", "label": "Dorsal surface, lateral to the extensor hallucis longus tendon", "x": 42, "y": 38},
      {"id": "r4", "label": "Posterior ankle (behind the medial malleolus)", "x": 20, "y": 75}
    ],
    "correctRegionId": "r3"
  },
  "rationale": "The dorsalis pedis pulse is palpated on the dorsal (top) surface of the foot, just lateral to the extensor hallucis longus tendon. It is a key assessment point for peripheral vascular disease and arterial insufficiency in the lower extremities."
},
{
  "id": "ngn-hotspot-011",
  "type": "hotspot",
  "category": "respiratory",
  "difficulty": "medium",
  "stem": "A patient develops a tension pneumothorax. Identify the direction the trachea would deviate on assessment.",
  "hotspot": {
    "diagramLabel": "Simplified head and neck/chest diagram",
    "regions": [
      {"id": "r1", "label": "Deviated TOWARD the affected (collapsed) side", "x": 62, "y": 18},
      {"id": "r2", "label": "Deviated AWAY from the affected side (toward the unaffected side)", "x": 38, "y": 18},
      {"id": "r3", "label": "Remains midline \u2014 no deviation", "x": 50, "y": 18},
      {"id": "r4", "label": "Deviated downward toward the sternum", "x": 50, "y": 35}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "In tension pneumothorax, air accumulates under pressure in the affected pleural space, pushing mediastinal structures \u2014 including the trachea \u2014 away from the affected side toward the unaffected side. Tracheal deviation is a late and critical sign requiring immediate needle decompression."
},
{
  "id": "ngn-hotspot-012",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "easy",
  "stem": "Identify the anatomical landmark used when placing a urinary catheter in a female patient.",
  "hotspot": {
    "diagramLabel": "Simplified female perineal anatomy diagram",
    "regions": [
      {"id": "r1", "label": "Vaginal opening", "x": 50, "y": 55},
      {"id": "r2", "label": "Urethral meatus (between clitoris and vagina)", "x": 50, "y": 40},
      {"id": "r3", "label": "Clitoris", "x": 50, "y": 25},
      {"id": "r4", "label": "Anus", "x": 50, "y": 75}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "The urethral meatus is located between the clitoris and the vaginal opening in females. Correct identification is essential; inadvertent insertion into the vagina requires withdrawal and use of a new sterile catheter."
},
{
  "id": "ngn-hotspot-013",
  "type": "hotspot",
  "category": "pediatrics",
  "difficulty": "medium",
  "stem": "The nurse is assessing a 4-month-old infant with fever and irritability. Which fontanelle finding warrants immediate concern?",
  "hotspot": {
    "diagramLabel": "Simplified infant head diagram from above, showing fontanelle",
    "regions": [
      {"id": "r1", "label": "Fontanelle is flat and soft \u2014 normal finding", "x": 50, "y": 38},
      {"id": "r2", "label": "Fontanelle is sunken \u2014 indicates dehydration", "x": 50, "y": 55},
      {"id": "r3", "label": "Fontanelle is bulging and tense \u2014 indicates increased ICP", "x": 50, "y": 22},
      {"id": "r4", "label": "Fontanelle is closed \u2014 expected after 18 months", "x": 50, "y": 72}
    ],
    "correctRegionId": "r3"
  },
  "rationale": "A bulging, tense anterior fontanelle in an infant with fever and irritability is a red flag for meningitis or encephalitis with increased intracranial pressure. This finding requires immediate provider notification and emergent evaluation."
},
{
  "id": "ngn-hotspot-014",
  "type": "hotspot",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "A patient reports right upper quadrant pain radiating to the right shoulder after eating a fatty meal. Identify the area to palpate to assess for Murphy's sign.",
  "hotspot": {
    "diagramLabel": "Simplified abdominal quadrant diagram",
    "regions": [
      {"id": "r1", "label": "Right upper quadrant (RUQ) \u2014 under the right costal margin", "x": 65, "y": 28},
      {"id": "r2", "label": "Left upper quadrant (LUQ)", "x": 35, "y": 28},
      {"id": "r3", "label": "Right lower quadrant (RLQ)", "x": 65, "y": 70},
      {"id": "r4", "label": "Left lower quadrant (LLQ)", "x": 35, "y": 70},
      {"id": "r5", "label": "Periumbilical area", "x": 50, "y": 50}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "Murphy's sign is elicited by palpating under the right costal margin and asking the patient to inhale. A positive sign \u2014 inspiratory arrest due to pain when the inflamed gallbladder descends onto the examiner's hand \u2014 is highly suggestive of acute cholecystitis."
},
{
  "id": "ngn-hotspot-015",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "The nurse is preparing to insert a peripheral IV catheter in an adult patient. Identify the preferred initial site for insertion.",
  "hotspot": {
    "diagramLabel": "Simplified arm diagram showing common peripheral IV sites",
    "regions": [
      {"id": "r1", "label": "Cephalic vein (forearm/wrist area)", "x": 30, "y": 62},
      {"id": "r2", "label": "Basilic vein (medial forearm)", "x": 68, "y": 62},
      {"id": "r3", "label": "Antecubital fossa (median cubital vein)", "x": 50, "y": 42},
      {"id": "r4", "label": "Hand veins (metacarpal veins)", "x": 50, "y": 82}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "The cephalic vein in the forearm is the preferred initial site for peripheral IV insertion because it is large, accessible, and allows for arm mobility. The antecubital fossa is avoided for routine IVs because elbow flexion can kink the catheter."
},
{
  "id": "ngn-hotspot-016",
  "type": "hotspot",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "A patient with inferior MI and right ventricular involvement needs a right-sided ECG. Identify where the nurse places lead V4R.",
  "hotspot": {
    "diagramLabel": "Simplified anterior chest with precordial lead reference points",
    "regions": [
      {"id": "r1", "label": "4th ICS, right sternal border (V1 position)", "x": 58, "y": 40},
      {"id": "r2", "label": "5th ICS, right midclavicular line (mirror of V4 on the right)", "x": 68, "y": 55},
      {"id": "r3", "label": "5th ICS, left midclavicular line (standard V4 position)", "x": 32, "y": 55},
      {"id": "r4", "label": "Left anterior axillary line at 5th ICS (V5 position)", "x": 20, "y": 58}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "V4R is placed at the 5th intercostal space, right midclavicular line \u2014 a mirror image of standard V4 on the right side. ST elevation \u2265 1 mm in V4R is diagnostic of right ventricular MI. Nitroglycerin is contraindicated in RV MI."
},
{
  "id": "ngn-hotspot-017",
  "type": "hotspot",
  "category": "maternal-child",
  "difficulty": "medium",
  "stem": "The nurse is performing Leopold's maneuvers. Which area of the abdomen is palpated during the FIRST maneuver to identify fetal lie?",
  "hotspot": {
    "diagramLabel": "Simplified anterior maternal abdomen diagram",
    "regions": [
      {"id": "r1", "label": "Fundus of the uterus (upper abdomen)", "x": 50, "y": 18},
      {"id": "r2", "label": "Lateral uterine walls (both sides)", "x": 35, "y": 45},
      {"id": "r3", "label": "Lower uterine segment (above symphysis pubis)", "x": 50, "y": 78},
      {"id": "r4", "label": "Mid-abdomen (umbilical area)", "x": 50, "y": 50}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "The first Leopold's maneuver (fundal grip) palpates the fundus to identify which fetal part occupies the upper pole of the uterus. The head feels round, firm, and ballotable; the breech feels soft and irregular."
},
{
  "id": "ngn-hotspot-018",
  "type": "hotspot",
  "category": "med-surg",
  "difficulty": "medium",
  "stem": "The nurse is assessing a patient after a below-knee amputation. Identify the area where residual limb edema should be monitored most closely.",
  "hotspot": {
    "diagramLabel": "Simplified lower leg amputation diagram",
    "regions": [
      {"id": "r1", "label": "Distal end of the residual limb (surgical closure area)", "x": 50, "y": 80},
      {"id": "r2", "label": "Mid-residual limb", "x": 50, "y": 60},
      {"id": "r3", "label": "Knee joint level", "x": 50, "y": 40},
      {"id": "r4", "label": "Thigh above the knee", "x": 50, "y": 25}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "The distal end of the residual limb is the most critical area for edema monitoring. Dependent edema at the surgical closure impairs healing and increases infection risk. Compressive bandaging (figure-of-eight wrapping) is applied starting distally and wrapping proximally."
},
{
  "id": "ngn-hotspot-019",
  "type": "hotspot",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "A patient with neutropenia (ANC < 500/mm\u00b3) has a fever of 38.5\u00b0C. Identify the correct action for temperature measurement.",
  "hotspot": {
    "diagramLabel": "Diagram showing thermometer route options and risk labels",
    "regions": [
      {"id": "r1", "label": "Rectal \u2014 acceptable; most accurate core temperature", "x": 25, "y": 55},
      {"id": "r2", "label": "Rectal \u2014 CONTRAINDICATED in neutropenia due to mucosal injury/infection risk", "x": 75, "y": 55},
      {"id": "r3", "label": "Oral or axillary/temporal \u2014 safe alternatives", "x": 50, "y": 30},
      {"id": "r4", "label": "No temperature measurement needed", "x": 50, "y": 75}
    ],
    "correctRegionId": "r2"
  },
  "rationale": "Rectal temperature measurement is contraindicated in neutropenic patients because even minor rectal mucosal trauma can allow intestinal bacteria to enter the bloodstream in an immunocompromised patient. Oral, axillary, or temporal artery thermometry should be used instead."
},
{
  "id": "ngn-hotspot-020",
  "type": "hotspot",
  "category": "neurological",
  "difficulty": "medium",
  "stem": "The nurse is assessing a patient for meningeal irritation. Identify the location where Kernig's sign is checked.",
  "hotspot": {
    "diagramLabel": "Simplified supine patient diagram",
    "regions": [
      {"id": "r1", "label": "Flex the hip and knee to 90\u00b0, then extend the knee \u2014 Kernig's sign", "x": 65, "y": 70},
      {"id": "r2", "label": "Flex the neck toward the chest \u2014 Brudzinski's sign", "x": 50, "y": 18},
      {"id": "r3", "label": "Palpate the abdomen for guarding", "x": 50, "y": 50},
      {"id": "r4", "label": "Palpate lymph nodes in the groin", "x": 45, "y": 75}
    ],
    "correctRegionId": "r1"
  },
  "rationale": "Kernig's sign is tested by flexing the patient's hip and knee to 90\u00b0, then attempting to extend the knee. Resistance and pain with knee extension due to meningeal inflammation is a positive sign. Brudzinski's sign (neck flexion causing involuntary hip flexion) is a separate meningeal sign."
},

# ─── CASE-STUDY (16 new) ─────────────────────────────────────────────────────
{
  "id": "ngn-case-005",
  "type": "case-study",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "62-year-old male, history of hypertension and dyslipidemia, presents with substernal chest pressure 7/10 radiating to the left arm for 45 minutes. Diaphoretic and pale."},
      {"id": "ecg", "title": "12-Lead ECG", "content": "ST elevation in leads V1-V4. Reciprocal ST depression in leads II, III, aVF. Rate 88 bpm, normal sinus rhythm."},
      {"id": "labs", "title": "Laboratory Results", "content": "Troponin I: 0.08 ng/mL (normal < 0.04). Repeat at 3 hr: 2.6 ng/mL. INR 1.0. Creatinine 1.0 mg/dL."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-005-sq1",
        "type": "multiple-choice",
        "category": "cardiac",
        "difficulty": "hard",
        "stem": "Which finding is most diagnostic of an anterior STEMI in this patient?",
        "options": [
          "A. ST elevation in V1-V4 with reciprocal changes",
          "B. A troponin I of 0.08 ng/mL on arrival",
          "C. A heart rate of 88 bpm",
          "D. Diaphoresis and pallor"
        ],
        "correct": "A",
        "rationale": "ST elevation in the anterior leads (V1-V4) with reciprocal ST depression is diagnostic of an acute anterior STEMI. While rising troponins confirm myocardial injury, the ECG pattern is the primary diagnostic criterion triggering the STEMI protocol and emergent PCI."
      },
      {
        "id": "ngn-case-005-sq2",
        "type": "select-all",
        "category": "cardiac",
        "difficulty": "hard",
        "stem": "Which nursing actions are immediately indicated? (Select all that apply.)",
        "options": [
          "A. Activate the STEMI protocol / cardiac catheterization lab",
          "B. Administer aspirin 325 mg PO (chewed) and an anticoagulant as ordered",
          "C. Administer sublingual nitroglycerin if systolic BP > 90 mmHg",
          "D. Administer IV furosemide immediately",
          "E. Obtain 12-lead ECG every 15 minutes or with symptom change",
          "F. Establish continuous cardiac monitoring"
        ],
        "correct": ["A", "B", "C", "E", "F"],
        "rationale": "STEMI protocol includes STEMI alert for PCI, antiplatelet and anticoagulant therapy, nitroglycerin for chest pain (if BP allows), serial ECGs, and continuous monitoring. IV furosemide is not part of the acute STEMI protocol unless pulmonary edema is present."
      }
    ]
  },
  "rationale": "This case illustrates recognition and initial management of an acute anterior STEMI, emphasizing ECG interpretation and time-sensitive interventions."
},
{
  "id": "ngn-case-006",
  "type": "case-study",
  "category": "respiratory",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "45-year-old female, history of breast cancer, presents with sudden dyspnea, pleuritic chest pain, and left calf swelling 10 days after chemotherapy. SpO2 85% on room air."},
      {"id": "vitals", "title": "Vital Signs", "content": "HR 118 bpm, RR 28/min, BP 102/68 mmHg, SpO2 85% on room air, improving to 93% on 6 L/min NC."},
      {"id": "labs", "title": "Laboratory Results", "content": "D-dimer: 4,850 ng/mL (normal < 500). ABG: pH 7.48, PaCO2 28, PaO2 58, HCO3 22. CT pulmonary angiography: bilateral pulmonary emboli."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-006-sq1",
        "type": "multiple-choice",
        "category": "respiratory",
        "difficulty": "hard",
        "stem": "The ABG result indicates which acid-base imbalance?",
        "options": [
          "A. Respiratory alkalosis (uncompensated)",
          "B. Metabolic acidosis",
          "C. Respiratory acidosis",
          "D. Metabolic alkalosis"
        ],
        "correct": "A",
        "rationale": "pH 7.48 (alkalotic), PaCO2 28 (low \u2014 respiratory cause), PaO2 58 (hypoxemic), HCO3 22 (normal \u2014 no metabolic compensation yet). This is uncompensated respiratory alkalosis from hyperventilation driven by hypoxia and anxiety from the PE."
      },
      {
        "id": "ngn-case-006-sq2",
        "type": "select-all",
        "category": "respiratory",
        "difficulty": "hard",
        "stem": "Which interventions should the nurse anticipate? (Select all that apply.)",
        "options": [
          "A. Administer systemic anticoagulation (heparin infusion)",
          "B. Administer supplemental oxygen titrated to SpO2 \u2265 94%",
          "C. Position the patient upright (high-Fowler's) to improve ventilation",
          "D. Administer thrombolytics if the patient develops hemodynamic instability",
          "E. Prepare for immediate intubation as the first intervention",
          "F. Monitor for signs of bleeding"
        ],
        "correct": ["A", "B", "C", "D", "F"],
        "rationale": "Bilateral PE management: anticoagulation, supplemental oxygen, upright positioning. Thrombolytics are reserved for massive PE with hemodynamic instability. Intubation is not the first step. Bleeding monitoring is essential with anticoagulant therapy."
      }
    ]
  },
  "rationale": "This case demonstrates pulmonary embolism recognition in a high-risk patient (malignancy + recent chemotherapy), ABG interpretation, and priority management."
},
{
  "id": "ngn-case-007",
  "type": "case-study",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "55-year-old male with bipolar I disorder on lithium carbonate 600 mg TID. Admitted with 3-day history of diarrhea, vomiting, and poor oral intake. Today: confusion, coarse tremor, slurred speech."},
      {"id": "labs", "title": "Laboratory Results", "content": "Serum lithium: 3.1 mEq/L. Serum creatinine: 2.2 mg/dL (baseline 0.9). BUN: 38 mg/dL. Serum sodium: 128 mEq/L."},
      {"id": "meds", "title": "Current Medications", "content": "Lithium carbonate 600 mg PO TID, ibuprofen 400 mg PO PRN pain (self-administered at home), hydrochlorothiazide 25 mg daily for hypertension."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-007-sq1",
        "type": "multiple-choice",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which factor most likely contributed to the elevated lithium level?",
        "options": [
          "A. NSAIDs (ibuprofen) reduce renal lithium clearance, raising serum levels",
          "B. Hydrochlorothiazide increases renal lithium excretion",
          "C. Increased protein intake raises lithium levels",
          "D. Lithium has a wide therapeutic index, so toxicity is rare"
        ],
        "correct": "A",
        "rationale": "NSAIDs reduce prostaglandin-mediated renal blood flow, decreasing lithium clearance and raising serum levels. Lithium has a NARROW therapeutic index (0.6-1.2 mEq/L for maintenance), making toxicity common with interacting drugs."
      },
      {
        "id": "ngn-case-007-sq2",
        "type": "select-all",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which priority nursing interventions are appropriate? (Select all that apply.)",
        "options": [
          "A. Hold lithium and notify the provider immediately",
          "B. Administer IV normal saline to correct dehydration and enhance renal lithium excretion",
          "C. Monitor serial lithium levels and neurological status",
          "D. Administer activated charcoal",
          "E. Prepare for possible hemodialysis if level does not decrease",
          "F. Correct the hyponatremia gradually"
        ],
        "correct": ["A", "B", "C", "E", "F"],
        "rationale": "Lithium toxicity: hold the drug, IV hydration to restore renal excretion, serial monitoring, hemodialysis for severe toxicity or non-declining levels, and gradual sodium correction. Activated charcoal is not effective for lithium (an inorganic ion)."
      }
    ]
  },
  "rationale": "This case illustrates lithium toxicity precipitated by drug-drug interactions (NSAIDs) and fluid/electrolyte imbalance, requiring immediate drug cessation and supportive management."
},
{
  "id": "ngn-case-008",
  "type": "case-study",
  "category": "pediatrics",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "3-year-old male with 2 days of fever, irritability, and refusal to eat. Today: stiff neck, photophobia, and a petechial rash on the trunk and legs."},
      {"id": "vitals", "title": "Vital Signs", "content": "Temp 39.8\u00b0C, HR 148 bpm, RR 32/min, BP 84/52 mmHg. SpO2 96%. Capillary refill 4 seconds."},
      {"id": "labs", "title": "Laboratory Results", "content": "WBC: 22,000/mm\u00b3 with left shift. CSF pending from lumbar puncture. Blood cultures drawn."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-008-sq1",
        "type": "multiple-choice",
        "category": "pediatrics",
        "difficulty": "hard",
        "stem": "Which finding is the most urgent indicator of a life-threatening complication?",
        "options": [
          "A. Fever and irritability",
          "B. Petechial/purpuric rash with signs of shock (hypotension, poor perfusion)",
          "C. Stiff neck (nuchal rigidity)",
          "D. Elevated WBC with left shift"
        ],
        "correct": "B",
        "rationale": "A petechial or purpuric rash combined with hemodynamic instability (BP 84/52, capillary refill 4 sec) is a hallmark of meningococcemia with septic shock. This can progress to DIC and death within hours."
      },
      {
        "id": "ngn-case-008-sq2",
        "type": "select-all",
        "category": "pediatrics",
        "difficulty": "hard",
        "stem": "Which nursing interventions should be initiated immediately? (Select all that apply.)",
        "options": [
          "A. Administer IV broad-spectrum antibiotics without delay",
          "B. Establish IV access and begin fluid resuscitation",
          "C. Implement droplet precautions",
          "D. Notify public health for possible meningococcal exposure reporting",
          "E. Prepare for lumbar puncture before antibiotic administration",
          "F. Monitor neurological status continuously"
        ],
        "correct": ["A", "B", "C", "D", "F"],
        "rationale": "Immediate actions: antibiotics must NOT be delayed for LP if the child is hemodynamically unstable (blood cultures suffice before antibiotics). Fluid resuscitation for shock, droplet precautions, public health notification, and continuous neuro monitoring are all indicated."
      }
    ]
  },
  "rationale": "This case demonstrates bacterial meningitis/meningococcemia in a child with septic shock, emphasizing that antibiotic administration must not be delayed by diagnostic procedures."
},
{
  "id": "ngn-case-009",
  "type": "case-study",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "78-year-old female, history of atrial fibrillation on warfarin, admitted for a right hip replacement 2 days ago. Today: severe headache (9/10), slurred speech, and left-sided weakness noted by the nurse."},
      {"id": "vitals", "title": "Vital Signs", "content": "BP 192/108 mmHg, HR 88 bpm (irregular), RR 18/min, SpO2 97%. GCS: 13."},
      {"id": "labs", "title": "Laboratory Results", "content": "INR: 3.6. Platelet count: 220,000/mm\u00b3. CT head: hyperdense area in the right basal ganglia consistent with intracerebral hemorrhage."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-009-sq1",
        "type": "multiple-choice",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which treatment is the priority intervention for this patient's elevated INR in the setting of intracerebral hemorrhage?",
        "options": [
          "A. Administer IV 4-factor prothrombin complex concentrate (PCC) to rapidly reverse anticoagulation",
          "B. Administer oral vitamin K and monitor INR in 24 hours",
          "C. Continue warfarin to prevent embolic stroke from atrial fibrillation",
          "D. Administer IV heparin to bridge therapy"
        ],
        "correct": "A",
        "rationale": "Intracerebral hemorrhage with a supratherapeutic INR requires the fastest possible anticoagulation reversal. IV 4-factor PCC replaces clotting factors within minutes, far faster than FFP or oral/IV vitamin K. Continuing anticoagulation is absolutely contraindicated with active ICH."
      },
      {
        "id": "ngn-case-009-sq2",
        "type": "select-all",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which nursing interventions are appropriate in this acute phase? (Select all that apply.)",
        "options": [
          "A. Elevate the head of the bed 30 degrees in a neutral position",
          "B. Administer IV labetalol to lower BP as ordered",
          "C. Administer aspirin 325 mg immediately",
          "D. Monitor for signs of increasing ICP (pupillary changes, Cushing's triad)",
          "E. Establish continuous cardiac monitoring",
          "F. Hold all anticoagulant medications"
        ],
        "correct": ["A", "B", "D", "E", "F"],
        "rationale": "ICH management: HOB 30\u00b0 (reduces ICP), BP control (reduces hematoma expansion), continuous cardiac monitoring, neurological assessment for herniation, and holding all anticoagulants. Aspirin is absolutely contraindicated in ICH \u2014 it worsens bleeding."
      }
    ]
  },
  "rationale": "This case illustrates anticoagulant-related intracerebral hemorrhage with the need for emergent reversal, BP control, and ICP prevention measures."
},
{
  "id": "ngn-case-010",
  "type": "case-study",
  "category": "maternal-child",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "28-year-old G1P0 at 36 weeks gestation. Reports painless bright red vaginal bleeding that started suddenly 30 minutes ago. No abdominal pain. Denies contractions."},
      {"id": "vitals", "title": "Vital Signs", "content": "BP 112/72 mmHg, HR 102 bpm. FHR 148 bpm with accelerations. Uterus is soft and non-tender."},
      {"id": "history", "title": "Obstetric History", "content": "Ultrasound at 20 weeks: low-lying placenta noted. Prior cesarean section 3 years ago for breech presentation."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-010-sq1",
        "type": "multiple-choice",
        "category": "maternal-child",
        "difficulty": "hard",
        "stem": "Based on these findings, which complication is most likely?",
        "options": [
          "A. Placenta previa",
          "B. Placental abruption",
          "C. Uterine rupture",
          "D. Vasa previa"
        ],
        "correct": "A",
        "rationale": "Painless bright red vaginal bleeding in the third trimester with a non-tender uterus and a history of low-lying placenta is the classic presentation of placenta previa. Abruption presents with painful bleeding and a rigid uterus."
      },
      {
        "id": "ngn-case-010-sq2",
        "type": "select-all",
        "category": "maternal-child",
        "difficulty": "hard",
        "stem": "Which nursing interventions are indicated at this time? (Select all that apply.)",
        "options": [
          "A. Perform a digital vaginal examination to assess cervical dilation",
          "B. Establish IV access and monitor maternal vital signs and FHR continuously",
          "C. Prepare for possible emergent cesarean section",
          "D. Assess blood loss (count and weigh pads)",
          "E. Administer RhoGAM if the patient is Rh-negative",
          "F. Notify the provider and obtain a STAT bedside ultrasound"
        ],
        "correct": ["B", "C", "D", "E", "F"],
        "rationale": "Placenta previa: IV access, continuous maternal/fetal monitoring, emergency C-section readiness, blood loss assessment, RhoGAM for Rh-negative mothers, and ultrasound. A digital vaginal exam is absolutely contraindicated with suspected placenta previa as it can precipitate massive hemorrhage."
      }
    ]
  },
  "rationale": "This case demonstrates placenta previa recognition and the critical contraindication to digital vaginal examination in the setting of painless third-trimester bleeding."
},
{
  "id": "ngn-case-011",
  "type": "case-study",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "52-year-old male, admitted for elective knee surgery. Postoperative day 2. Reports new swelling and tenderness in the right calf. Area is warm and erythematous."},
      {"id": "vitals", "title": "Vital Signs", "content": "HR 94 bpm, BP 128/78 mmHg, Temp 37.8\u00b0C. SpO2 97% on room air."},
      {"id": "labs", "title": "Diagnostics", "content": "D-dimer: elevated at 1,200 ng/mL. Duplex ultrasound: DVT in the right popliteal and posterior tibial veins confirmed."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-011-sq1",
        "type": "multiple-choice",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which action by the nurse is the highest priority?",
        "options": [
          "A. Apply compression stockings to the right leg",
          "B. Notify the provider and prepare for anticoagulation therapy",
          "C. Encourage ambulation to prevent further clot formation",
          "D. Apply a heating pad to the affected calf to reduce swelling"
        ],
        "correct": "B",
        "rationale": "Confirmed DVT requires immediate provider notification and initiation of anticoagulation (LMWH or unfractionated heparin) to prevent clot propagation and pulmonary embolism. Compression stockings are not applied over an acute DVT; heat is not indicated."
      },
      {
        "id": "ngn-case-011-sq2",
        "type": "select-all",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which findings would indicate the DVT has embolized to the pulmonary vasculature? (Select all that apply.)",
        "options": [
          "A. Sudden onset dyspnea",
          "B. Pleuritic chest pain",
          "C. Tachycardia with hypotension",
          "D. Decreased SpO2",
          "E. Increased calf swelling",
          "F. Hemoptysis"
        ],
        "correct": ["A", "B", "C", "D", "F"],
        "rationale": "Signs of pulmonary embolism include sudden dyspnea, pleuritic chest pain, tachycardia, hypotension, decreased SpO2, and hemoptysis. Increased calf swelling is a local DVT sign and does not indicate embolization."
      }
    ]
  },
  "rationale": "This case illustrates postoperative DVT recognition and management, plus identification of symptoms suggesting pulmonary embolism progression."
},
{
  "id": "ngn-case-012",
  "type": "case-study",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "67-year-old female with Parkinson's disease. Admitted with rigidity, hyperthermia (41\u00b0C), altered consciousness, and profuse diaphoresis 48 hours after stopping all her medications abruptly at home."},
      {"id": "vitals", "title": "Vital Signs", "content": "Temp 41\u00b0C, HR 136 bpm, BP 158/92 mmHg. Unable to cooperate due to altered consciousness."},
      {"id": "meds", "title": "Home Medications (now all stopped)", "content": "Carbidopa-levodopa 25/100 mg TID, pramipexole 1 mg TID."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-012-sq1",
        "type": "multiple-choice",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which condition is this presentation consistent with?",
        "options": [
          "A. Parkinsonism-hyperpyrexia syndrome (dopaminergic withdrawal syndrome)",
          "B. Serotonin syndrome",
          "C. Neuroleptic malignant syndrome from antipsychotic exposure",
          "D. Anticholinergic toxicity"
        ],
        "correct": "A",
        "rationale": "Abrupt discontinuation of dopaminergic medications in Parkinson's disease can precipitate parkinsonism-hyperpyrexia syndrome, presenting with hyperthermia, severe rigidity, altered consciousness, and autonomic instability \u2014 similar to NMS but caused by dopamine withdrawal."
      },
      {
        "id": "ngn-case-012-sq2",
        "type": "select-all",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which nursing interventions are appropriate? (Select all that apply.)",
        "options": [
          "A. Restart dopaminergic medications as soon as possible",
          "B. Provide active cooling measures for hyperthermia",
          "C. Monitor CK levels (risk of rhabdomyolysis from severe rigidity)",
          "D. Maintain strict NPO status and withhold all oral medications",
          "E. Ensure adequate IV hydration",
          "F. Monitor for arrhythmias and renal function"
        ],
        "correct": ["A", "B", "C", "E", "F"],
        "rationale": "Restarting dopaminergic therapy (via NG tube if necessary) is the cornerstone of treatment. Active cooling addresses hyperthermia. CK monitoring detects rhabdomyolysis. IV hydration protects the kidneys. Withholding oral meds would perpetuate the problem."
      }
    ]
  },
  "rationale": "This case illustrates parkinsonism-hyperpyrexia syndrome from abrupt dopaminergic medication withdrawal \u2014 a critical safety concern for nurses managing Parkinson's patients."
},
{
  "id": "ngn-case-013",
  "type": "case-study",
  "category": "mental-health",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "22-year-old female admitted voluntarily for anorexia nervosa. BMI 14.8. Restricting intake to fewer than 400 calories/day for 3 months. Denies purging. Enteral nutrition being considered."},
      {"id": "labs", "title": "Laboratory Results", "content": "Potassium: 2.8 mEq/L. Phosphorus: 1.8 mg/dL. Magnesium: 1.2 mg/dL. Glucose: 58 mg/dL. ECG: prolonged QTc interval."},
      {"id": "history", "title": "History", "content": "No prior hospitalizations. No cardiac history. HR 46 bpm (sinus bradycardia). Normal BP."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-013-sq1",
        "type": "multiple-choice",
        "category": "mental-health",
        "difficulty": "hard",
        "stem": "Which risk does the nurse prioritize before initiating enteral nutrition in this patient?",
        "options": [
          "A. Aspiration risk from the enteral tube",
          "B. Refeeding syndrome causing dangerous electrolyte shifts",
          "C. Worsening of food avoidance behavior with tube feeding",
          "D. Development of metabolic alkalosis from rapid calorie introduction"
        ],
        "correct": "B",
        "rationale": "Severely malnourished patients (BMI < 16) are at high risk for refeeding syndrome. Rapid refeeding shifts phosphorus, potassium, and magnesium intracellularly, causing life-threatening electrolyte imbalances. The already-low electrolytes must be corrected before and during feeding."
      },
      {
        "id": "ngn-case-013-sq2",
        "type": "select-all",
        "category": "mental-health",
        "difficulty": "hard",
        "stem": "Which nursing interventions are included in safe refeeding? (Select all that apply.)",
        "options": [
          "A. Start with a low-calorie, low-carbohydrate feeding and advance slowly",
          "B. Correct potassium, phosphorus, and magnesium deficits before and during refeeding",
          "C. Monitor ECG for QTc prolongation and arrhythmias",
          "D. Advance calories rapidly to achieve target weight gain within 2 days",
          "E. Monitor blood glucose due to insulin surge with carbohydrate reintroduction",
          "F. Weigh the patient daily and monitor for edema"
        ],
        "correct": ["A", "B", "C", "E", "F"],
        "rationale": "Safe refeeding begins slowly with low carbohydrates, electrolytes are repleted continuously, ECG monitors for arrhythmias, blood glucose is monitored, and daily weights/edema assessment tracks fluid shifts. Rapid calorie advancement causes refeeding syndrome."
      }
    ]
  },
  "rationale": "This case illustrates refeeding syndrome prevention in severe anorexia nervosa \u2014 a critical safety consideration before initiating nutrition in severely malnourished patients."
},
{
  "id": "ngn-case-014",
  "type": "case-study",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "38-year-old male with Crohn's disease on infliximab. Presents with fever of 38.9\u00b0C, severe right-sided abdominal pain, nausea, and rebound tenderness. Pain started 12 hours ago periumbilically and moved to the RLQ."},
      {"id": "vitals", "title": "Vital Signs", "content": "HR 108 bpm, BP 118/74 mmHg, Temp 38.9\u00b0C. Abdomen rigid with guarding in the RLQ."},
      {"id": "labs", "title": "Laboratory Results", "content": "WBC: 19,200/mm\u00b3 with left shift. CRP: 142 mg/L. CT abdomen: appendiceal diameter 11 mm with fat stranding consistent with acute appendicitis."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-014-sq1",
        "type": "multiple-choice",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which finding most increases this patient's surgical risk?",
        "options": [
          "A. Elevated CRP and WBC",
          "B. Infliximab (anti-TNF biologic) therapy causing immunosuppression",
          "C. History of Crohn's disease affecting wound healing",
          "D. Patient age of 38 years"
        ],
        "correct": "B",
        "rationale": "Anti-TNF biologic therapy (infliximab) suppresses the immune system, significantly increasing the risk of postoperative infection and impaired wound healing. Preoperative assessment of immunosuppressive therapy is critical for surgical planning."
      },
      {
        "id": "ngn-case-014-sq2",
        "type": "select-all",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which preoperative nursing interventions are indicated? (Select all that apply.)",
        "options": [
          "A. Administer IV broad-spectrum antibiotics preoperatively as ordered",
          "B. Withhold all oral intake (NPO)",
          "C. Establish IV access and administer IV fluids",
          "D. Administer an enema to prepare the bowel",
          "E. Apply a heating pad to the RLQ to relieve pain",
          "F. Complete preoperative checklist and obtain informed consent"
        ],
        "correct": ["A", "B", "C", "F"],
        "rationale": "Preoperative appendectomy preparation: prophylactic antibiotics, NPO status, IV access and hydration, and informed consent. A preoperative bowel enema is contraindicated in appendicitis (risk of perforation). Heat to the abdomen is also contraindicated (can increase inflammation and risk of rupture)."
      }
    ]
  },
  "rationale": "This case illustrates acute appendicitis in an immunocompromised patient on biologic therapy, emphasizing the perioperative implications of immunosuppression."
},
{
  "id": "ngn-case-015",
  "type": "case-study",
  "category": "fundamentals",
  "difficulty": "medium",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "82-year-old female admitted from a long-term care facility with altered mental status and decreased urine output for 2 days. Urine culture positive for E. coli. History: dementia, hypertension, type 2 diabetes. Receiving IV ceftriaxone."},
      {"id": "vitals", "title": "Vital Signs", "content": "Temp 37.2\u00b0C, HR 88 bpm, BP 108/62 mmHg. Alert to person only (baseline: person, place, and time)."},
      {"id": "labs", "title": "Laboratory Results", "content": "BUN: 48 mg/dL. Creatinine: 2.1 mg/dL (baseline 0.9). Glucose: 62 mg/dL. Sodium: 148 mEq/L. Urine specific gravity: 1.032 (concentrated)."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-015-sq1",
        "type": "multiple-choice",
        "category": "fundamentals",
        "difficulty": "medium",
        "stem": "Which finding best explains this patient's acute kidney injury (AKI)?",
        "options": [
          "A. Pre-renal AKI from dehydration (elevated BUN/Cr ratio, concentrated urine, hypernatremia)",
          "B. Intrinsic renal AKI from direct renal infection",
          "C. Post-renal AKI from urinary obstruction",
          "D. Antibiotic-induced nephrotoxicity from ceftriaxone"
        ],
        "correct": "A",
        "rationale": "The elevated BUN:Cr ratio (>20:1), concentrated urine (SG 1.032), hypernatremia, and decreased urine output all point to pre-renal AKI from dehydration. The patient's dementia may have prevented her from expressing thirst, and infection-related fluid losses compounded dehydration."
      },
      {
        "id": "ngn-case-015-sq2",
        "type": "select-all",
        "category": "fundamentals",
        "difficulty": "medium",
        "stem": "Which nursing interventions address the priority problems? (Select all that apply.)",
        "options": [
          "A. Administer IV fluids to restore intravascular volume",
          "B. Monitor urine output hourly",
          "C. Administer oral glucose for blood glucose of 62 mg/dL",
          "D. Implement fall prevention measures due to altered mental status",
          "E. Monitor renal function (BUN and creatinine) daily",
          "F. Reorient the patient frequently and minimize sedating medications"
        ],
        "correct": ["A", "B", "C", "D", "E", "F"],
        "rationale": "All interventions are appropriate: IV fluids for pre-renal AKI, hourly output monitoring, treatment of hypoglycemia, fall prevention (altered mental status + age + hypotension), daily renal monitoring, and delirium prevention strategies (reorientation, minimizing sedating drugs)."
      }
    ]
  },
  "rationale": "This case illustrates pre-renal AKI from dehydration in an older adult with dementia and UTI, demonstrating that altered mental status in the elderly often signals a physiological problem."
},
{
  "id": "ngn-case-016",
  "type": "case-study",
  "category": "pharmacology",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "Patient with type 1 diabetes, admitted for UTI, receiving NPH insulin 20 units SQ at 2200. At 0300, the patient is found diaphoretic, confused, and unresponsive to verbal stimuli."},
      {"id": "labs", "title": "Point-of-Care Glucose", "content": "Blood glucose at 0300: 38 mg/dL."},
      {"id": "history", "title": "Medication History", "content": "NPH insulin 20 units SQ at bedtime. Regular insulin sliding scale. Patient missed dinner tray due to nausea at 1800."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-016-sq1",
        "type": "multiple-choice",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which factor most contributed to this hypoglycemic episode?",
        "options": [
          "A. NPH insulin peaked overnight (peak 4-12 hours post-dose) without adequate carbohydrate intake due to missed dinner",
          "B. The patient received too much Regular insulin from the sliding scale at 2200",
          "C. The infection caused hypoglycemia by suppressing glucagon secretion",
          "D. The patient exercised excessively before bedtime"
        ],
        "correct": "A",
        "rationale": "NPH is an intermediate-acting insulin with a peak of 4-12 hours after injection. With bedtime administration and a missed dinner, the insulin peaked in the middle of the night with insufficient carbohydrates to prevent hypoglycemia."
      },
      {
        "id": "ngn-case-016-sq2",
        "type": "select-all",
        "category": "pharmacology",
        "difficulty": "hard",
        "stem": "Which actions are immediately indicated for this patient? (Select all that apply.)",
        "options": [
          "A. Administer 25 mL of 50% dextrose (D50W) IV push",
          "B. Administer glucagon IM if IV access is not immediately available",
          "C. Administer oral orange juice immediately",
          "D. Recheck blood glucose 15 minutes after treatment",
          "E. Notify the provider",
          "F. Document and perform a root cause analysis of the missed meal"
        ],
        "correct": ["A", "B", "D", "E", "F"],
        "rationale": "The patient is unconscious and cannot receive anything by mouth safely \u2014 oral glucose is contraindicated. D50W IV is first-line; glucagon IM is appropriate if IV access fails. Recheck at 15 minutes confirms response. Provider notification and root cause analysis prevent recurrence."
      }
    ]
  },
  "rationale": "This case illustrates the relationship between NPH insulin timing, missed meals, and nocturnal hypoglycemia \u2014 a preventable medication safety event."
},
{
  "id": "ngn-case-017",
  "type": "case-study",
  "category": "med-surg",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "48-year-old male, 3 days post-op after a right colectomy for colon cancer. Suddenly develops acute severe abdominal pain, rigid abdomen, and fever of 39.2\u00b0C."},
      {"id": "vitals", "title": "Vital Signs", "content": "BP 90/58 mmHg, HR 128 bpm, RR 26/min, Temp 39.2\u00b0C. SpO2 94% on room air."},
      {"id": "labs", "title": "Laboratory Results", "content": "WBC: 24,000/mm\u00b3. Lactate: 5.8 mmol/L. CT abdomen: free air under the diaphragm consistent with anastomotic leak."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-017-sq1",
        "type": "multiple-choice",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which complication does this clinical picture represent?",
        "options": [
          "A. Postoperative ileus",
          "B. Anastomotic leak with peritonitis and septic shock",
          "C. Wound dehiscence",
          "D. Postoperative pneumonia"
        ],
        "correct": "B",
        "rationale": "Free air under the diaphragm, acute abdominal pain, fever, rigid abdomen, tachycardia, hypotension, and elevated lactate after bowel surgery are hallmarks of an anastomotic leak with peritonitis and septic shock \u2014 a surgical emergency."
      },
      {
        "id": "ngn-case-017-sq2",
        "type": "select-all",
        "category": "med-surg",
        "difficulty": "hard",
        "stem": "Which immediate nursing interventions are indicated? (Select all that apply.)",
        "options": [
          "A. Notify the provider and surgical team immediately",
          "B. Administer broad-spectrum IV antibiotics as soon as ordered",
          "C. Establish large-bore IV access and initiate fluid resuscitation",
          "D. Prepare the patient for emergency surgery",
          "E. Administer oral analgesics for pain management",
          "F. Insert a Foley catheter to monitor urine output closely"
        ],
        "correct": ["A", "B", "C", "D", "F"],
        "rationale": "Anastomotic leak with peritonitis and septic shock requires immediate notification, broad-spectrum antibiotics, aggressive IV fluid resuscitation, emergency surgery preparation, and urine output monitoring. Oral medications are contraindicated before emergency surgery (NPO)."
      }
    ]
  },
  "rationale": "This case illustrates early recognition of anastomotic leak and septic shock following bowel surgery \u2014 a time-critical postoperative complication."
},
{
  "id": "ngn-case-018",
  "type": "case-study",
  "category": "mental-health",
  "difficulty": "medium",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "19-year-old male, voluntary admission for schizophrenia exacerbation. Reports hearing voices telling him to hurt himself. States a plan to jump from the hospital window. Has given his phone away permanently."},
      {"id": "history", "title": "History", "content": "Diagnosed with schizophrenia 1 year ago. Previous psychiatric hospitalization at 18. Non-adherent to risperidone for 6 weeks. Lives alone, no family contact."},
      {"id": "orders", "title": "Provider Orders", "content": "1:1 continuous observation. All sharp objects removed from room. Windows locked. Risperidone oral 4 mg daily ordered."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-018-sq1",
        "type": "multiple-choice",
        "category": "mental-health",
        "difficulty": "medium",
        "stem": "Which factor is the highest-ranking risk for imminent suicide in this patient?",
        "options": [
          "A. Age of 19 years",
          "B. A specific plan (jumping from a hospital window)",
          "C. Non-adherence to risperidone",
          "D. A prior psychiatric hospitalization"
        ],
        "correct": "B",
        "rationale": "Having a specific, detailed suicide plan is one of the highest risk factors for imminent suicide. The Columbia Suicide Severity Rating Scale assigns the highest risk level when the patient has ideation with a specific plan and intent."
      },
      {
        "id": "ngn-case-018-sq2",
        "type": "select-all",
        "category": "mental-health",
        "difficulty": "medium",
        "stem": "Which nursing interventions are appropriate for this patient on 1:1 observation? (Select all that apply.)",
        "options": [
          "A. Conduct a therapeutic conversation and express genuine concern",
          "B. Remove all potentially dangerous items from the environment",
          "C. Administer risperidone and document refusal if the patient declines",
          "D. Allow the patient free access to the unit common area without supervision",
          "E. Develop a collaborative safety plan with the patient",
          "F. Document the patient's statements about suicidal ideation verbatim"
        ],
        "correct": ["A", "B", "C", "E", "F"],
        "rationale": "Therapeutic presence, environmental safety, medication administration, safety planning, and accurate documentation of suicidal ideation are all appropriate. Free unsupervised unit access contradicts the 1:1 observation order, which requires the patient to be within arm's reach at all times."
      }
    ]
  },
  "rationale": "This case illustrates inpatient suicide risk assessment and the nursing responsibilities during 1:1 observation, emphasizing the distinction between risk factors and imminent risk indicators."
},
{
  "id": "ngn-case-019",
  "type": "case-study",
  "category": "cardiac",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "74-year-old female with atrial fibrillation on digoxin 0.25 mg daily and furosemide 40 mg daily. Reports 2 days of nausea, anorexia, and yellow-green halos around lights. HR 48 bpm, irregular."},
      {"id": "labs", "title": "Laboratory Results", "content": "Digoxin level: 3.1 ng/mL (therapeutic: 0.5-2.0). Serum potassium: 2.9 mEq/L. Creatinine: 1.6 mg/dL (elevated for age)."},
      {"id": "ecg", "title": "ECG Findings", "content": "Atrial fibrillation with slow ventricular response, rate 48 bpm. No ST-segment changes."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-019-sq1",
        "type": "multiple-choice",
        "category": "cardiac",
        "difficulty": "hard",
        "stem": "Which factor most likely precipitated this digoxin toxicity?",
        "options": [
          "A. Hypokalemia from furosemide therapy enhancing digoxin binding",
          "B. High dietary potassium intake antagonizing digoxin",
          "C. Rapid renal clearance of digoxin",
          "D. Excessive physical activity"
        ],
        "correct": "A",
        "rationale": "Hypokalemia potentiates digoxin toxicity by increasing digoxin's affinity for the Na+/K+ ATPase pump. Furosemide (a loop diuretic) promotes urinary potassium loss, commonly causing hypokalemia. Impaired renal function also slows digoxin clearance."
      },
      {
        "id": "ngn-case-019-sq2",
        "type": "select-all",
        "category": "cardiac",
        "difficulty": "hard",
        "stem": "Which actions are immediately indicated? (Select all that apply.)",
        "options": [
          "A. Hold digoxin and notify the provider",
          "B. Administer IV potassium replacement",
          "C. Place the patient on continuous cardiac monitoring",
          "D. Administer digoxin-specific antibody fragments (Digibind/DigiFab) if severe toxicity or life-threatening arrhythmia",
          "E. Increase the furosemide dose to promote digoxin excretion",
          "F. Assess for additional signs of toxicity (GI symptoms, visual disturbances, arrhythmias)"
        ],
        "correct": ["A", "B", "C", "D", "F"],
        "rationale": "Digoxin toxicity management: hold the drug, correct hypokalemia (potassium competes with digoxin for the pump), cardiac monitoring for arrhythmias, Digibind if severe, and full toxicity assessment. Furosemide must NOT be increased \u2014 it worsens hypokalemia."
      }
    ]
  },
  "rationale": "This case demonstrates digoxin toxicity precipitated by furosemide-induced hypokalemia in an elderly patient with reduced renal clearance \u2014 a classic high-risk combination."
},
{
  "id": "ngn-case-020",
  "type": "case-study",
  "category": "respiratory",
  "difficulty": "hard",
  "stem": "Review the case below, then answer the following questions.",
  "caseStudy": {
    "tabs": [
      {"id": "notes", "title": "Nurses Notes", "content": "34-year-old male, intubated and mechanically ventilated for ARDS following aspiration pneumonia. Day 5. SpO2 88% on FiO2 0.80 and PEEP 12 cmH2O. Bilateral crackles. CXR: bilateral ground-glass opacities."},
      {"id": "vitals", "title": "Vital Signs", "content": "HR 110 bpm, BP 96/62 mmHg, Temp 38.6\u00b0C. Plateau pressure 32 cmH2O. Driving pressure 20 cmH2O."},
      {"id": "labs", "title": "Laboratory Results and Vent Settings", "content": "ABG: pH 7.32, PaCO2 52, PaO2 58, HCO3 26. Tidal volume: 6 mL/kg IBW. Mode: A/C volume control."}
    ],
    "subQuestions": [
      {
        "id": "ngn-case-020-sq1",
        "type": "multiple-choice",
        "category": "respiratory",
        "difficulty": "hard",
        "stem": "Which ABG interpretation is correct for this patient?",
        "options": [
          "A. Partially compensated respiratory acidosis",
          "B. Uncompensated metabolic acidosis",
          "C. Respiratory alkalosis",
          "D. Fully compensated metabolic alkalosis"
        ],
        "correct": "A",
        "rationale": "pH 7.32 (acidotic), PaCO2 52 (elevated \u2014 respiratory cause), HCO3 26 (slightly elevated \u2014 beginning metabolic compensation). This is partially compensated respiratory acidosis. The kidneys are beginning to retain bicarbonate to buffer the acidosis, but the pH remains below 7.35."
      },
      {
        "id": "ngn-case-020-sq2",
        "type": "select-all",
        "category": "respiratory",
        "difficulty": "hard",
        "stem": "Which evidence-based interventions for ARDS management are indicated? (Select all that apply.)",
        "options": [
          "A. Maintain low tidal volume ventilation (4-8 mL/kg ideal body weight)",
          "B. Consider prone positioning to improve oxygenation",
          "C. Increase tidal volume to normalize PaCO2 rapidly",
          "D. Maintain PEEP to keep alveoli open and improve oxygenation",
          "E. Implement a conservative fluid strategy once the patient is hemodynamically stable",
          "F. Initiate daily spontaneous breathing trials when criteria are met"
        ],
        "correct": ["A", "B", "D", "E", "F"],
        "rationale": "ARDSNet lung-protective ventilation: low tidal volume (4-8 mL/kg IBW), adequate PEEP, prone positioning for severe ARDS, conservative fluid management, and daily SBTs. Increasing tidal volume worsens ventilator-induced lung injury (VILI) \u2014 permissive hypercapnia is acceptable in ARDS."
      }
    ]
  },
  "rationale": "This case illustrates ABG interpretation and evidence-based ARDS management, including lung-protective ventilation and prone positioning for refractory hypoxemia."
},

]

questions.extend(new_questions)

with open('artifacts/api-server/data/nclex-questions.json', 'w') as f:
    json.dump(questions, f, indent=2)

print(f"Total questions now: {len(questions)}")

from collections import Counter
c = Counter(q.get('type', 'multiple-choice') for q in questions)
for t, n in sorted(c.items()):
    print(f"  {t}: {n}")
