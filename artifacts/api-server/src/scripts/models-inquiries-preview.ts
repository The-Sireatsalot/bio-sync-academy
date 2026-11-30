import express from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";
import authRouter from "../routes/auth";
import modelInquiriesRouter from "../routes/modelInquiries";
import { logger } from "../lib/logger";
import { sessionCookieOptions } from "../lib/sessionCookie";
import { getPublicModelConfig } from "../stripe/modelShopConfig";
import { isModelsInquiryPreviewRequestAllowed } from "../lib/modelsInquiryPreviewAllowlist";
import {
  MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES,
  prepareModelsInquiryPreviewEnvironment,
} from "../lib/modelsInquiryPreviewEnvironment";

prepareModelsInquiryPreviewEnvironment(process.env);

const sessionSecret = process.env.SESSION_SECRET;
if (!sessionSecret) {
  throw new Error("The Models inquiry preview is missing a required development setting.");
}

for (const name of ["DATABASE_URL", "CLERK_PUBLISHABLE_KEY", "CLERK_SECRET_KEY"]) {
  if (!process.env[name]) {
    throw new Error("The Models inquiry preview is missing a required development setting.");
  }
}

const port = Number(process.env.PORT);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("A valid PORT is required for the Models inquiry preview.");
}

const app = express();
// Keep this local to the isolated app, not in the inherited environment.
app.locals.modelInquiryEmailMode = "off";
app.disable("x-powered-by");
app.set("trust proxy", 1);

// Deny unknown API paths before body parsing, sessions, Clerk, or route handlers.
app.use((req, res, next) => {
  if (!isModelsInquiryPreviewRequestAllowed(req.method, req.path)) {
    res.status(404).json({ error: "This isolated preview does not expose that route." });
    return;
  }
  next();
});

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return { id: req.id, method: req.method, url: req.url?.split("?")[0] };
      },
      res(res) {
        return { statusCode: res.statusCode };
      },
    },
  }),
);
app.use(cors({ credentials: true, origin: true }));
app.use(express.json({ limit: "16kb" }));
app.use(session({
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  cookie: sessionCookieOptions,
}));
app.use(
  clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  })),
);

app.get("/api/healthz", (_req, res) => {
  res.json({ ok: true, mode: "models-inquiries-only" });
});
app.get("/api/models/config", (_req, res) => {
  res.set("Cache-Control", "no-store").json(getPublicModelConfig());
});
const approvedAuthRoutes = new Set(["GET /auth/me", "POST /auth/logout"]);
const approvedInquiryRoutes = new Set([
  "POST /models/inquiries",
  "GET /admin/model-inquiries",
]);
const approvedInquiryStatusPath = /^\/admin\/model-inquiries\/[^/]+$/;
app.use("/api", (req, res, next) => {
  const route = `${req.method.toUpperCase()} ${req.path}`;
  if (approvedAuthRoutes.has(route)) {
    authRouter(req, res, next);
    return;
  }
  if (
    approvedInquiryRoutes.has(route)
    || (req.method.toUpperCase() === "PATCH" && approvedInquiryStatusPath.test(req.path))
  ) {
    modelInquiriesRouter(req, res, next);
    return;
  }
  next();
});
app.use((_req, res) => {
  res.status(404).json({ error: "Route not found." });
});

app.listen(port, "0.0.0.0", () => {
  logger.info(
    {
      port,
      notificationMode: "email-off",
      environmentNames: [...MODELS_INQUIRY_PREVIEW_ENVIRONMENT_NAMES].sort(),
    },
    "Isolated Models inquiry preview listening",
  );
});
