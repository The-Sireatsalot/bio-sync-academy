import { Router } from "express";
import { readFileSync } from "fs";
import path from "path";

const workspaceRoot = process.cwd().endsWith(path.join("artifacts", "api-server"))
  ? path.resolve(process.cwd(), "../..")
  : process.cwd();

const dataPath = path.resolve(workspaceRoot, "artifacts/api-server/data/procedures.json");
let categories: any[] = [];
try {
  categories = JSON.parse(readFileSync(dataPath, "utf-8"));
} catch (e) {
  // Fallback
}

const router = Router();

router.get("/procedures", (req, res) => {
  const summary = categories.map(c => ({
    id: c.id,
    title: c.title,
    icon: c.icon,
    procedureCount: c.procedures.length
  }));
  res.json(summary);
});

router.get("/procedures/:category", (req, res) => {
  const category = categories.find(c => c.category === req.params.category);
  if (!category) {
    res.status(404).json({ error: "Category not found" });
    return;
  }
  res.json(category.procedures);
});

export default router;
