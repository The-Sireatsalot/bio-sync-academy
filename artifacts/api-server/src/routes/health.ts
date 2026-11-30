import { Router, type IRouter } from "express";
import { HealthCheckResponse } from "@workspace/api-zod";
import { getBackfillStatus } from "../lib/stripeBackfillStatus";

const router: IRouter = Router();

router.get("/healthz", (_req, res) => {
  const data = HealthCheckResponse.parse({ status: "ok" });
  res.json({ ...data, stripeBackfill: getBackfillStatus() });
});

export default router;
