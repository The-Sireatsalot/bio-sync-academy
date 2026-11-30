const exactAllowedRequests = new Set([
  "GET /api/healthz",
  "GET /api/models/config",
  "POST /api/models/inquiries",
  "GET /api/auth/me",
  "POST /api/auth/logout",
  "GET /api/admin/model-inquiries",
]);

const inquiryStatusPath = /^\/api\/admin\/model-inquiries\/[^/]+$/;

export function isModelsInquiryPreviewRequestAllowed(method: string, path: string): boolean {
  const normalizedMethod = method.toUpperCase();
  if (exactAllowedRequests.has(`${normalizedMethod} ${path}`)) return true;
  return normalizedMethod === "PATCH" && inquiryStatusPath.test(path);
}
