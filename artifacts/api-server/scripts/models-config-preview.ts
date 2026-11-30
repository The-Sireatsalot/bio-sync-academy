import express from "express";
import { getPublicModelConfig } from "../src/stripe/modelShopConfig.ts";

const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("A valid PORT is required for the isolated Models config preview.");
}

const app = express();
app.disable("x-powered-by");

app.get("/api/healthz", (_request, response) => {
  response.json({ ok: true, mode: "models-config-only" });
});

app.get("/api/models/config", (_request, response) => {
  response.set("Cache-Control", "no-store").json(getPublicModelConfig());
});

app.use((_request, response) => {
  response.status(404).json({
    error: "This isolated preview exposes only public Models configuration.",
  });
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Models config-only preview listening on port ${port}.`);
});
