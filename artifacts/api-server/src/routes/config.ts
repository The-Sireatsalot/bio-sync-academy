import { Router, type IRouter } from "express";

const router: IRouter = Router();

router.get("/config/features", (_req, res) => {
  res.json({
    pathwaysPublic: process.env.FEATURE_PATHWAYS_PUBLIC === "true",
  });
});

export default router;
