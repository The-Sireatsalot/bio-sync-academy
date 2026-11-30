import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { CircleAlert } from "lucide-react";
import { api, type ModelInquiryInput, type ModelVersionId } from "../lib/api";
import { INQUIRY_LIMITS, MODEL_INQUIRY_CONFIRMATION } from "../lib/modelShop";

function newSubmissionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (Number(c) ^ (Math.floor(Math.random() * 256) & (15 >> (Number(c) / 4)))).toString(16));
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputCls = "mt-1.5 w-full border border-[#29313b] bg-[#080d16] px-3 py-2.5 text-sm text-[#eff0ec] outline-none focus:border-[#d1a84b]";
const labelCls = "block text-xs font-medium text-[#c7cdd2]";

function Field({ label, htmlFor, children, optional }: { label: string; htmlFor: string; children: ReactNode; optional?: boolean }) {
  return (
    <div>
      <label htmlFor={htmlFor} className={labelCls}>
        {label}{optional && <span className="text-[#7d8792]"> (optional)</span>}
      </label>
      {children}
    </div>
  );
}

function Notices() {
  return (
    <div className="space-y-2 text-xs leading-5 text-[#aeb8c2]">
      <p>Please do not include personal health information, student records or patient data.</p>
      <p>
        We only use these details to reply to your request. See our{" "}
        <Link to="/privacy" className="underline underline-offset-4">privacy policy</Link>.
      </p>
    </div>
  );
}

function Honeypot({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  return (
    <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
      <label htmlFor={id}>Website</label>
      <input id={id} name="website" type="text" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} data-testid={`${id}`} />
    </div>
  );
}

/** Shared submit lifecycle: synchronous ref lock, stable submissionId per attempt. */
function useInquirySubmit() {
  const submissionId = useRef(newSubmissionId());
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(build: (id: string) => ModelInquiryInput, onReset: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError("");
    try {
      await api.models.createInquiry(build(submissionId.current));
      submissionId.current = newSubmissionId();
      onReset();
      setDone(true);
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : "";
      setError(message || "We couldn't send your request. Please try again.");
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }
  return { submit, pending, error, setError, done, setDone };
}

function Status({ done, error, prefix }: { done: boolean; error: string; prefix: string }) {
  return (
    <>
      {done && <p role="status" data-testid={`${prefix}-confirmation`} className="border border-emerald-500/30 bg-emerald-950/30 px-3 py-2 text-sm text-emerald-100">{MODEL_INQUIRY_CONFIRMATION}</p>}
      {error && (
        <p role="alert" data-testid={`${prefix}-error`} className="flex items-start gap-2 text-sm text-[#f0aaa0]">
          <CircleAlert size={16} className="mt-0.5 shrink-0" /> {error}
        </p>
      )}
    </>
  );
}

function parseQuantity(value: string): number | null {
  if (!/^\d+$/.test(value.trim())) return null;
  const n = Number(value);
  return n >= INQUIRY_LIMITS.quantityMin && n <= INQUIRY_LIMITS.quantityMax ? n : null;
}

const submitCls = "flex min-h-[48px] w-full items-center justify-center bg-[#d1a84b] px-5 text-sm font-semibold text-[#17160f] transition-colors hover:bg-[#e0bb63] disabled:cursor-wait disabled:opacity-70";

const SCHOOL_EMPTY = {
  name: "", organization: "", role: "", email: "", phone: "", modelVersion: "" as ModelVersionId | "",
  quantity: "1", neededBy: "", purchaseDocument: "" as "" | "purchase_order" | "invoice" | "both" | "neither",
  taxExempt: "" as "" | "yes" | "no" | "not_sure", notes: "", website: "",
};

export function SchoolQuoteForm({ variants }: { variants: Array<{ id: ModelVersionId; name: string }> }) {
  const [f, setF] = useState(SCHOOL_EMPTY);
  const { submit, pending, error, setError, done, setDone } = useInquirySubmit();
  const set = <K extends keyof typeof SCHOOL_EMPTY>(k: K, v: (typeof SCHOOL_EMPTY)[K]) => { setF((p) => ({ ...p, [k]: v })); setDone(false); };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const quantity = parseQuantity(f.quantity);
    if (!f.name.trim() || !f.organization.trim() || !f.role.trim()) return setError("Please enter your name, organization and role.");
    if (!EMAIL_RE.test(f.email.trim())) return setError("Please enter a valid email address.");
    if (!f.modelVersion) return setError("Please choose a model version.");
    if (quantity === null) return setError("Quantity must be a whole number from 1 to 100.");
    if (!f.purchaseDocument) return setError("Please choose a purchase document option.");
    if (!f.taxExempt) return setError("Please tell us whether your organization is tax-exempt.");
    const { modelVersion, purchaseDocument, taxExempt } = f;
    void submit((submissionId) => ({
      type: "school_quote", submissionId,
      name: f.name.trim(), organization: f.organization.trim(), role: f.role.trim(), email: f.email.trim(),
      phone: f.phone.trim() || null, modelVersion, quantity, neededBy: f.neededBy || null,
      purchaseDocument, taxExempt, notes: f.notes.trim() || undefined, website: f.website,
    }), () => setF(SCHOOL_EMPTY));
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="form-school-quote" className="relative space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="sq-name"><input id="sq-name" className={inputCls} maxLength={INQUIRY_LIMITS.name} value={f.name} onChange={(e) => set("name", e.target.value)} required /></Field>
        <Field label="Organization" htmlFor="sq-org"><input id="sq-org" className={inputCls} maxLength={INQUIRY_LIMITS.organization} value={f.organization} onChange={(e) => set("organization", e.target.value)} required /></Field>
        <Field label="Role" htmlFor="sq-role"><input id="sq-role" className={inputCls} maxLength={INQUIRY_LIMITS.role} value={f.role} onChange={(e) => set("role", e.target.value)} required /></Field>
        <Field label="Email" htmlFor="sq-email"><input id="sq-email" type="email" className={inputCls} maxLength={INQUIRY_LIMITS.email} value={f.email} onChange={(e) => set("email", e.target.value)} required /></Field>
        <Field label="Phone" htmlFor="sq-phone" optional><input id="sq-phone" type="tel" className={inputCls} maxLength={INQUIRY_LIMITS.phone} value={f.phone} onChange={(e) => set("phone", e.target.value)} /></Field>
        <Field label="Model version" htmlFor="sq-version">
          <select id="sq-version" className={inputCls} value={f.modelVersion} onChange={(e) => set("modelVersion", e.target.value as ModelVersionId)} required>
            <option value="">Choose a version</option>
            {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </Field>
        <Field label="Quantity" htmlFor="sq-qty"><input id="sq-qty" type="number" min={1} max={100} step={1} className={inputCls} value={f.quantity} onChange={(e) => set("quantity", e.target.value)} required /></Field>
        <Field label="Needed by" htmlFor="sq-date" optional><input id="sq-date" type="date" className={inputCls} value={f.neededBy} onChange={(e) => set("neededBy", e.target.value)} /></Field>
        <Field label="Purchase order or invoice" htmlFor="sq-doc">
          <select id="sq-doc" className={inputCls} value={f.purchaseDocument} onChange={(e) => set("purchaseDocument", e.target.value as typeof f.purchaseDocument)} required>
            <option value="">Choose one</option>
            <option value="purchase_order">Purchase order</option>
            <option value="invoice">Invoice</option>
            <option value="both">Both</option>
            <option value="neither">Neither</option>
          </select>
        </Field>
        <Field label="Tax-exempt" htmlFor="sq-tax">
          <select id="sq-tax" className={inputCls} value={f.taxExempt} onChange={(e) => set("taxExempt", e.target.value as typeof f.taxExempt)} required>
            <option value="">Choose one</option>
            <option value="yes">Yes</option>
            <option value="no">No</option>
            <option value="not_sure">Not sure</option>
          </select>
        </Field>
      </div>
      <Field label="Notes" htmlFor="sq-notes" optional><textarea id="sq-notes" rows={4} className={inputCls} maxLength={INQUIRY_LIMITS.notes} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      <Honeypot id="sq-website" value={f.website} onChange={(v) => set("website", v)} />
      <Notices />
      <button type="submit" disabled={pending} data-testid="button-submit-school-quote" className={submitCls}>
        {pending ? "Sending request..." : "Request a school quote"}
      </button>
      <Status done={done} error={error} prefix="school-quote" />
    </form>
  );
}

const DM_EMPTY = { name: "", organization: "", email: "", requestedAnatomy: "", teachingUse: "", quantity: "1", notes: "", website: "" };

export function DifferentModelForm() {
  const [f, setF] = useState(DM_EMPTY);
  const { submit, pending, error, setError, done, setDone } = useInquirySubmit();
  const set = (k: keyof typeof DM_EMPTY, v: string) => { setF((p) => ({ ...p, [k]: v })); setDone(false); };

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    const quantity = parseQuantity(f.quantity);
    if (!f.name.trim()) return setError("Please enter your name.");
    if (!EMAIL_RE.test(f.email.trim())) return setError("Please enter a valid email address.");
    if (!f.requestedAnatomy.trim()) return setError("Please describe the condition or anatomy you need.");
    if (!f.teachingUse.trim()) return setError("Please describe the teaching use and level.");
    if (quantity === null) return setError("Quantity must be a whole number from 1 to 100.");
    void submit((submissionId) => ({
      type: "different_model", submissionId, name: f.name.trim(),
      organization: f.organization.trim() || undefined, email: f.email.trim(),
      requestedAnatomy: f.requestedAnatomy.trim(), teachingUse: f.teachingUse.trim(), quantity,
      notes: f.notes.trim() || undefined, website: f.website,
    }), () => setF(DM_EMPTY));
  }

  return (
    <form onSubmit={onSubmit} noValidate data-testid="form-different-model" className="relative space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="dm-name"><input id="dm-name" className={inputCls} maxLength={INQUIRY_LIMITS.name} value={f.name} onChange={(e) => set("name", e.target.value)} required /></Field>
        <Field label="Organization" htmlFor="dm-org" optional><input id="dm-org" className={inputCls} maxLength={INQUIRY_LIMITS.organization} value={f.organization} onChange={(e) => set("organization", e.target.value)} /></Field>
        <Field label="Email" htmlFor="dm-email"><input id="dm-email" type="email" className={inputCls} maxLength={INQUIRY_LIMITS.email} value={f.email} onChange={(e) => set("email", e.target.value)} required /></Field>
        <Field label="Quantity" htmlFor="dm-qty"><input id="dm-qty" type="number" min={1} max={100} step={1} className={inputCls} value={f.quantity} onChange={(e) => set("quantity", e.target.value)} required /></Field>
      </div>
      <Field label="Requested condition or anatomy" htmlFor="dm-anatomy"><input id="dm-anatomy" className={inputCls} maxLength={INQUIRY_LIMITS.requestedAnatomy} value={f.requestedAnatomy} onChange={(e) => set("requestedAnatomy", e.target.value)} required /></Field>
      <Field label="Teaching use and level" htmlFor="dm-use"><textarea id="dm-use" rows={3} className={inputCls} maxLength={INQUIRY_LIMITS.teachingUse} value={f.teachingUse} onChange={(e) => set("teachingUse", e.target.value)} required /></Field>
      <Field label="Notes" htmlFor="dm-notes" optional><textarea id="dm-notes" rows={4} className={inputCls} maxLength={INQUIRY_LIMITS.notes} value={f.notes} onChange={(e) => set("notes", e.target.value)} /></Field>
      <Honeypot id="dm-website" value={f.website} onChange={(v) => set("website", v)} />
      <Notices />
      <button type="submit" disabled={pending} data-testid="button-submit-different-model" className={submitCls}>
        {pending ? "Sending request..." : "Request a different model"}
      </button>
      <Status done={done} error={error} prefix="different-model" />
    </form>
  );
}

export default function ModelInquiryForms({ variants }: { variants: Array<{ id: ModelVersionId; name: string }> }) {
  return (
    <section className="mt-14 grid gap-4 border-t border-[#29313b] pt-10 lg:grid-cols-2" aria-label="Model requests">
      <div className="border border-[#29313b] bg-[#0d141e] p-6 sm:p-7">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">SCHOOL AND PROGRAM QUOTES</h2>
        <p className="mb-5 mt-3 text-sm leading-7 text-[#c7cdd2]">Buying for a class or program? Tell us what you need and how your school pays.</p>
        <SchoolQuoteForm variants={variants} />
      </div>
      <div className="border border-[#29313b] bg-[#0d141e] p-6 sm:p-7">
        <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">REQUEST A DIFFERENT MODEL</h2>
        <p className="mb-5 mt-3 text-sm leading-7 text-[#c7cdd2]">Teaching a different condition? Tell us the anatomy and how you would use it.</p>
        <DifferentModelForm />
      </div>
    </section>
  );
}
