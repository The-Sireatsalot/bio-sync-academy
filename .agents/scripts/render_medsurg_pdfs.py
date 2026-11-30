import fitz
import os

pdfs = {
    "acid-base": "attached_assets/1_Adult_Acid_Base_Imbalances_Cheat_Sheet_1786395814843.pdf",
    "electrolytes": "attached_assets/2_Adult_Electrolyte_Imbalances_Cheat_Sheet_1786395831049.pdf",
    "cardiac-rhythms": "attached_assets/3_Critical_Care_Cardiac_Rhythms_Cheat_Sheet_1786395847050.pdf",
    "endocrine": "attached_assets/4_Endocrine_Emergencies_Cheat_Sheet_1786395862207.pdf",
    "neuro": "attached_assets/5_Acute_Neuro_Emergencies_Cheat_Sheet_1786395883808.pdf",
    "shock": "attached_assets/6_Shock_States_Hemodynamics_Cheat_Sheet_1786395899009.pdf",
}

os.makedirs(".agents/outputs/medsurg", exist_ok=True)

for name, path in pdfs.items():
    doc = fitz.open(path)
    print(f"\n=== {name} ({doc.page_count} pages) ===")
    for i, page in enumerate(doc):
        text = page.get_text("text")
        print(f"--- Page {i+1} ---")
        print(text[:3000])
    doc.close()
