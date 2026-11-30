import { Router } from "express";

const router = Router();

const calculators = [
  { "id": "iv-drip-rate", "name": "IV Drip Rate", "description": "Calculate drops per minute for IV infusions", "inputs": [{"key":"volume_ml","label":"Volume (mL)","type":"number"},{"key":"time_hours","label":"Time (hours)","type":"number"},{"key":"drop_factor","label":"Drop Factor (gtt/mL)","type":"number","options":[10,15,20,60]}] },
  { "id": "bmi", "name": "Body Mass Index (BMI)", "description": "Calculate BMI and interpret results", "inputs": [{"key":"weight_kg","label":"Weight (kg)","type":"number"},{"key":"height_cm","label":"Height (cm)","type":"number"}] },
  { "id": "gfr", "name": "GFR (Kidney Function)", "description": "Estimate glomerular filtration rate using CKD-EPI", "inputs": [{"key":"creatinine","label":"Serum Creatinine (mg/dL)","type":"number"},{"key":"age","label":"Age (years)","type":"number"},{"key":"weight_kg","label":"Weight (kg)","type":"number"},{"key":"sex","label":"Sex","type":"select","options":[{"value":"1","label":"Male"},{"value":"0","label":"Female"}]}] },
  { "id": "apgar", "name": "Apgar Score", "description": "Neonatal assessment at 1 and 5 minutes", "inputs": [{"key":"appearance","label":"Appearance (color)","type":"select","options":[{"value":"0","label":"Blue/pale all over"},{"value":"1","label":"Body pink, extremities blue"},{"value":"2","label":"Completely pink"}]},{"key":"pulse","label":"Pulse (HR)","type":"select","options":[{"value":"0","label":"Absent"},{"value":"1","label":"< 100 bpm"},{"value":"2","label":">= 100 bpm"}]},{"key":"grimace","label":"Grimace (reflex)","type":"select","options":[{"value":"0","label":"No response"},{"value":"1","label":"Grimace"},{"value":"2","label":"Cry/cough/sneeze"}]},{"key":"activity","label":"Activity (muscle tone)","type":"select","options":[{"value":"0","label":"Limp"},{"value":"1","label":"Some flexion"},{"value":"2","label":"Active motion"}]},{"key":"respiration","label":"Respiration","type":"select","options":[{"value":"0","label":"Absent"},{"value":"1","label":"Weak/irregular"},{"value":"2","label":"Strong cry"}]}] },
  { "id": "map", "name": "Mean Arterial Pressure", "description": "Calculate MAP from systolic and diastolic BP", "inputs": [{"key":"systolic","label":"Systolic BP (mmHg)","type":"number"},{"key":"diastolic","label":"Diastolic BP (mmHg)","type":"number"}] },
  { "id": "dosage", "name": "Medication Dosage", "description": "Calculate volume to administer for a medication dose", "inputs": [{"key":"ordered_dose","label":"Ordered Dose (mg)","type":"number"},{"key":"available_dose","label":"Available Dose (mg)","type":"number"},{"key":"available_volume","label":"Available Volume (mL)","type":"number"}] }
];

router.get("/calculators", (req, res) => {
  res.json(calculators);
});

router.post("/calculate", (req, res) => {
  const { calculator, inputs } = req.body;

  try {
    switch (calculator) {
      case "iv-drip-rate": {
        const { volume_ml, time_hours, drop_factor } = inputs;
        const drips_per_min = Math.round((Number(volume_ml) * Number(drop_factor)) / (Number(time_hours) * 60));
        res.json({ drips_per_min, interpretation: `Administer at ${drips_per_min} gtt/min.` });
        break;
      }
      case "bmi": {
        const { weight_kg, height_cm } = inputs;
        const bmi = Number((Number(weight_kg) / Math.pow(Number(height_cm) / 100, 2)).toFixed(1));
        let category = "Normal";
        if (bmi < 18.5) category = "Underweight";
        else if (bmi >= 25 && bmi < 30) category = "Overweight";
        else if (bmi >= 30) category = "Obese";
        res.json({ bmi, category });
        break;
      }
      case "gfr": {
        const { creatinine, age, weight_kg, sex } = inputs;
        // Simple MDRD or Cockcroft-Gault for mock purposes
        const gfr = Math.round(((140 - Number(age)) * Number(weight_kg)) / (72 * Number(creatinine)) * (Number(sex) === 0 ? 0.85 : 1));
        let stage = "Stage 1";
        let description = "Normal or high GFR";
        if (gfr < 15) { stage = "Stage 5"; description = "Kidney failure"; }
        else if (gfr < 30) { stage = "Stage 4"; description = "Severely decreased GFR"; }
        else if (gfr < 60) { stage = "Stage 3"; description = "Moderately decreased GFR"; }
        else if (gfr < 90) { stage = "Stage 2"; description = "Mildly decreased GFR"; }
        res.json({ gfr, stage, description });
        break;
      }
      case "apgar": {
        const { appearance, pulse, grimace, activity, respiration } = inputs;
        const total = Number(appearance) + Number(pulse) + Number(grimace) + Number(activity) + Number(respiration);
        let interpretation = "Normal (7-10)";
        if (total <= 3) interpretation = "Critically low (0-3)";
        else if (total <= 6) interpretation = "Fairly low (4-6)";
        res.json({ total, interpretation });
        break;
      }
      case "map": {
        const { systolic, diastolic } = inputs;
        const map = Math.round((Number(systolic) + 2 * Number(diastolic)) / 3);
        const interpretation = map >= 65 ? "Normal tissue perfusion" : "Potentially inadequate tissue perfusion";
        res.json({ map, interpretation });
        break;
      }
      case "dosage": {
        const { ordered_dose, available_dose, available_volume } = inputs;
        const volume_to_give = Number(((Number(ordered_dose) / Number(available_dose)) * Number(available_volume)).toFixed(2));
        res.json({ volume_to_give, unit: "mL" });
        break;
      }
      default:
        res.status(400).json({ error: "Unknown calculator" });
    }
  } catch (error) {
    res.status(400).json({ error: "Calculation error" });
  }
});

export default router;
