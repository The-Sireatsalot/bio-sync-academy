import { useEffect, useState } from "react";
import { ArrowRight, Check, Play } from "lucide-react";
import PageMeta from "../components/PageMeta";
import { api } from "../lib/api";
import { CONTACT_HREF, SUPPORT_EMAIL } from "../lib/contact";
import ModelInquiryForms from "../components/ModelInquiryForms";
import {
  areModelInquiriesEnabled,
  getHlhsQuoteHref,
  HLHS_DISPLAY_VARIANTS,
  HLHS_ETSY_URL,
  HLHS_MODEL_NAME,
  MODEL_ORDERING_TEXT,
  MODEL_QUOTE_HREF,
} from "../lib/modelShop";

type VariantId = "small-no-stand" | "life-size-no-stand" | "life-size-engraved-stand";
type ModelVariant = { id: VariantId; name: string; unitAmount: number };

const MODEL_GALLERY_IMAGES = [
  {
    src: "/images/models/turner-heart-sections-on-base.jpg",
    alt: "Three sections of the Turner Syndrome heart model standing on the engraved wood base.",
  },
  {
    src: "/images/models/turner-heart-sections-laid-out.jpg",
    alt: "Three sections of the Turner Syndrome heart model laid out in front of the engraved wood base.",
  },
  {
    src: "/images/models/turner-heart-assembled-on-base.jpg",
    alt: "Assembled Turner Syndrome heart model on the engraved wood base.",
  },
] as const;

const HLHS_GALLERY_IMAGES = [
  {
    src: "/images/models/hlhs-fontan-sections-on-base.jpg",
    alt: "Two sections of the hypoplastic left heart syndrome model on its engraved wooden base.",
  },
  {
    src: "/images/models/hlhs-fontan-exterior.jpg",
    alt: "Exterior of the two-part HLHS s/p Fontan heart model held in hand.",
  },
  {
    src: "/images/models/hlhs-fontan-open-interior.jpg",
    alt: "Open interior of the two-part HLHS s/p Fontan heart model showing internal anatomy.",
  },
] as const;

const HLHS_YOUTUBE_EMBED_URL = "https://www.youtube.com/embed/BzR0VxCmodQ";
const HLHS_NIH_SOURCE_URL = "https://3d.nih.gov/entries/3DPX-001296";

const WHAT_IT_SHOWS = [
  "Bicuspid aortic valve (right-left cusp fusion)",
  "Repaired coarctation of the aorta, with mild residual narrowing and dilation just beyond the repair",
  "Left upper lobe pulmonary vein draining into the left innominate vein (PAPVR), with a Qp:Qs of 1.37:1",
  "Three cross-sections that come apart and fit back together",
];

const VERSION_DESCRIPTIONS: Record<VariantId, string> = {
  "small-no-stand": "A smaller version of the model, without the base. Assembled: about 3 x 2.5 x 2.5 inches (L x W x H). Separates into three sections.",
  "life-size-no-stand": "The model at life size, without the base. Assembled: about 5 x 4.5 x 4 inches (L x W x H). Separates into three sections.",
  "life-size-engraved-stand": "The life-size model on a hand-finished pine base with a laser-engraved label and the Bio-Sync Academy mark. Metal pins hold the sections upright for display and teaching. Overall with base: about 10 x 5.5 x 6 inches (L x W x H).",
};

const MODEL_YOUTUBE_EMBED_URL = "https://www.youtube.com/embed/Zy2J5kW-d5k";

export default function ModelsPage() {
  const [selected, setSelected] = useState<VariantId>("life-size-no-stand");
  const [selectedHlhs, setSelectedHlhs] = useState<VariantId>("life-size-no-stand");
  const [configError, setConfigError] = useState("");
  const [variants, setVariants] = useState<ModelVariant[]>([]);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [hlhsVideoLoaded, setHlhsVideoLoaded] = useState(false);
  const inquiriesEnabled = areModelInquiriesEnabled();

  useEffect(() => {
    let cancelled = false;
    api.models.getConfig()
      .then((result) => {
        if (!Array.isArray(result.variants) || result.variants.length !== 3
          || !/^[a-f0-9]{64}$/.test(result.catalogVersion) || !result.shippingPolicyText) {
          throw new Error("Invalid model configuration");
        }
        if (!cancelled) {
          setVariants(result.variants);
        }
      })
      .catch(() => {
        if (!cancelled) setConfigError("Model version details are unavailable right now.");
      });
    return () => { cancelled = true; };
  }, []);

  return (
    <main className="min-h-[100dvh] bg-[#080d16] text-[#f1f3f4]">
      <PageMeta
        title="Turner Syndrome Heart Model | Bio-Sync Academy"
        description="Explore the Turner Syndrome Heart Model for schools, clinics and practices. View three versions and request a quote by email."
        path="/models"
      />

      <div className="mx-auto max-w-[1240px] px-5 pb-20 pt-8 sm:px-8 lg:px-10 lg:pt-12">
        <section className="grid gap-10 lg:grid-cols-[1.08fr_.92fr] lg:gap-14" aria-labelledby="model-title">
          <div>
            <div className="overflow-hidden border border-[#29313b] bg-[#101823]">
              <img
                src={MODEL_GALLERY_IMAGES[0].src}
                alt={MODEL_GALLERY_IMAGES[0].alt}
                data-testid="img-model-gallery-1"
                width={1200}
                height={1594}
                fetchPriority="high"
                className="aspect-[3/4] w-full object-cover"
              />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3">
              {MODEL_GALLERY_IMAGES.slice(1).map((image, index) => (
                <img
                  key={image.src}
                  src={image.src}
                  alt={image.alt}
                  data-testid={`img-model-gallery-${index + 2}`}
                  width={1200}
                  height={1594}
                  loading="lazy"
                  className="aspect-[3/4] w-full border border-[#29313b] object-cover"
                />
              ))}
            </div>
            <div className="mt-5 flex justify-center">
              {videoLoaded ? (
                <iframe
                  src={MODEL_YOUTUBE_EMBED_URL}
                  title="Turner Syndrome Heart Model video"
                  data-testid="iframe-model-video"
                  className="aspect-[9/16] w-full max-w-[360px] border border-[#29313b] bg-[#0c131d]"
                  allow="encrypted-media; picture-in-picture; web-share"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setVideoLoaded(true)}
                  aria-label="Play video"
                  data-testid="button-load-model-video"
                  className="group relative aspect-[9/16] w-full max-w-[360px] overflow-hidden border border-[#29313b] bg-[#0c131d]"
                >
                  <img
                    src={MODEL_GALLERY_IMAGES[2].src}
                    alt=""
                    width={1200}
                    height={1594}
                    loading="lazy"
                    className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-90"
                  />
                  <span className="absolute inset-0 grid place-items-center">
                    <span className="grid h-16 w-16 place-items-center rounded-full border border-white/70 bg-black/50 text-white">
                      <Play size={24} fill="currentColor" />
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>

          <div className="lg:pt-2">
            <h1 id="model-title" data-testid="text-product-title" className="max-w-xl text-[clamp(2.1rem,4.2vw,3.8rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-[#f3f2ed]">
              Turner Syndrome Heart Model
            </h1>
            <p data-testid="text-tagline" className="mt-5 max-w-xl text-lg leading-7 text-[#d8dce0]">
              A hands-on model of a congenital heart case, with three cross-sections that open up the chambers and vessels.
            </p>
            <p data-testid="text-intro" className="mt-6 max-w-xl text-[15px] leading-7 text-[#b5bec8]">
              This 3D-printed model shows the heart of an 8-year-old girl with Turner syndrome. It combines three findings that commonly appear together in Turner syndrome: a bicuspid aortic valve, a repaired coarctation of the aorta, and partial anomalous pulmonary venous return (PAPVR). The model separates into three sections, so you can see how the chambers, valves and vessels sit in relation to each other.
            </p>
            <p className="mt-4 max-w-xl text-[15px] leading-7 text-[#b5bec8]">
              It is made for teaching: nursing and medical students, instructors, and anyone studying congenital heart disease.
            </p>

            <section className="mt-10 border-t border-[#29313b] pt-7" aria-labelledby="what-it-shows">
              <h2 id="what-it-shows" className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">WHAT IT SHOWS</h2>
              <ul data-testid="list-model-details" className="mt-3 grid gap-x-8 sm:grid-cols-2">
                {WHAT_IT_SHOWS.map((detail) => (
                  <li key={detail} className="flex items-start gap-3 border-b border-[#202a35] py-4 text-sm leading-6 text-[#c7cdd2]">
                    <Check size={15} className="mt-1 shrink-0 text-[#d1a84b]" />
                    {detail}
                  </li>
                ))}
              </ul>
            </section>

            <fieldset className="mt-8">
              <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">VERSIONS — LIST PRICES</legend>
              <div className="space-y-3">
                {variants.map((variant) => {
                  const active = variant.id === selected;
                  return (
                    <label
                      key={variant.id}
                      data-testid={`option-${variant.id}`}
                      className={`flex cursor-pointer items-start gap-4 border px-4 py-4 transition-colors ${
                        active ? "border-[#d1a84b] bg-[#171b1d]" : "border-[#29313b] bg-[#0d141e] hover:border-[#59616a]"
                      }`}
                    >
                      <input
                        type="radio"
                        name="model-variant"
                        value={variant.id}
                        checked={active}
                        onChange={() => setSelected(variant.id)}
                        className="mt-1 h-4 w-4 accent-[#d1a84b]"
                        data-testid={`radio-${variant.id}`}
                      />
                      <span className="min-w-0 flex-1">
                        <span data-testid={`price-${variant.id}`} className="block text-sm font-medium leading-5 text-[#eff0ec]">
                          {variant.name}: {formatWholeDollarPrice(variant.unitAmount)}
                        </span>
                        <span className="mt-1 block text-xs leading-5 text-[#aeb8c2]">{VERSION_DESCRIPTIONS[variant.id]}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <a
              href={MODEL_QUOTE_HREF}
              data-testid="link-request-quote"
              className="mt-5 flex min-h-[54px] w-full items-center justify-between bg-[#d1a84b] px-5 text-sm font-semibold text-[#17160f] transition-colors hover:bg-[#e0bb63]"
            >
              <span>Request a quote</span>
              <ArrowRight size={18} />
            </a>
            {configError && <p role="alert" className="mt-3 text-sm text-[#f0aaa0]">{configError}</p>}

            <section className="mt-10 border-t border-[#29313b] pt-7">
              <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">ORDERING</h2>
              <p data-testid="text-model-ordering" className="mt-3 text-sm leading-7 text-[#c7cdd2]">{MODEL_ORDERING_TEXT}</p>
            </section>
          </div>
        </section>

        <section className="mt-14 grid gap-4 border-t border-[#29313b] pt-10 md:grid-cols-2">
          <div className="border border-[#29313b] bg-[#0d141e] p-6 sm:p-7">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">HOW IT&apos;S MADE</h2>
            <p className="mt-3 text-sm leading-7 text-[#c7cdd2]">Resin-printed, hand-finished and clear-coated, with metal pins. Pine base, laser-engraved and lacquered.</p>
          </div>
          <div className="border border-[#29313b] bg-[#0d141e] p-6 sm:p-7">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">ABOUT THE MODEL</h2>
            <p data-testid="text-model-attribution" className="mt-3 text-sm leading-7 text-[#c7cdd2]">
              Based on a public-domain (CC0) model published by the NIH: &quot;8 yo with Turner Syndrome Bicuspid Aortic Valve and Coarctation s/p Repair in Infancy,&quot; by Matthew Bramlet, NIH 3D Print Exchange (<a href="https://3d.nih.gov/entries/3DPX-002637" target="_blank" rel="noreferrer" className="underline underline-offset-4">https://3d.nih.gov/entries/3DPX-002637</a>). Bio-Sync Academy printed, finished and assembled this version. This product is not endorsed by or affiliated with the NIH.
            </p>
          </div>
          <div className="border border-[#29313b] bg-[#0d141e] p-6 sm:p-7">
            <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">EDUCATIONAL USE ONLY</h2>
            <p data-testid="text-disclaimer" className="mt-3 text-sm leading-7 text-[#c7cdd2]">This model is for teaching and learning. It is not a medical device and is not for diagnosis, treatment, or any clinical decision. It is not a toy, and it contains small parts. Intended for ages 18 and up.</p>
          </div>
        </section>

        {inquiriesEnabled && <ModelInquiryForms variants={variants} />}

        <section className="mt-16 border-t border-[#29313b] pt-10" aria-labelledby="hlhs-model-title">
          <div className="grid gap-10 lg:grid-cols-[1.08fr_.92fr] lg:gap-14">
            <div>
              <div className="overflow-hidden border border-[#29313b] bg-[#101823]">
                <img
                  src={HLHS_GALLERY_IMAGES[0].src}
                  alt={HLHS_GALLERY_IMAGES[0].alt}
                  data-testid="img-hlhs-gallery-1"
                  width={1200}
                  height={1594}
                  loading="lazy"
                  className="aspect-[3/4] w-full object-cover"
                />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {HLHS_GALLERY_IMAGES.slice(1).map((image, index) => (
                  <img
                    key={image.src}
                    src={image.src}
                    alt={image.alt}
                    data-testid={`img-hlhs-gallery-${index + 2}`}
                    width={896}
                    height={1594}
                    loading="lazy"
                    className="aspect-[3/4] w-full border border-[#29313b] bg-[#101823] object-contain"
                  />
                ))}
              </div>
              <div className="mt-5 flex justify-center">
                {hlhsVideoLoaded ? (
                  <iframe
                    src={HLHS_YOUTUBE_EMBED_URL}
                    title="HLHS s/p Fontan model walkthrough"
                    data-testid="iframe-hlhs-model-video"
                    className="aspect-[9/16] w-full max-w-[360px] border border-[#29313b] bg-[#0c131d]"
                    allow="encrypted-media; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => setHlhsVideoLoaded(true)}
                    aria-label="Play HLHS s/p Fontan model walkthrough"
                    data-testid="button-load-hlhs-video"
                    className="group relative aspect-[9/16] w-full max-w-[360px] overflow-hidden border border-[#29313b] bg-[#0c131d]"
                  >
                    <img
                      src={HLHS_GALLERY_IMAGES[0].src}
                      alt=""
                      width={1200}
                      height={1594}
                      loading="lazy"
                      className="h-full w-full object-cover opacity-75 transition-opacity group-hover:opacity-90"
                    />
                    <span className="absolute inset-0 grid place-items-center">
                      <span className="grid h-16 w-16 place-items-center rounded-full border border-white/70 bg-black/50 text-white">
                        <Play size={24} fill="currentColor" />
                      </span>
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="lg:pt-2">
              <h2 id="hlhs-model-title" data-testid="text-hlhs-title" className="max-w-xl text-[clamp(2rem,3.8vw,3.3rem)] font-semibold leading-[1.05] tracking-[-0.04em] text-[#f3f2ed]">
                {HLHS_MODEL_NAME}
              </h2>
              <p data-testid="text-hlhs-description" className="mt-5 max-w-xl text-lg leading-7 text-[#d8dce0]">
                A two-part, 3D-printed model of hypoplastic left heart syndrome after the Fontan procedure. It opens to show the internal anatomy and the surgical connections, and is mounted on an engraved wooden base.
              </p>
              <p data-testid="text-hlhs-intended-use" className="mt-4 max-w-xl text-sm leading-7 text-[#c7cdd2]">
                Educational model only. Not for diagnosis or treatment decisions.
              </p>
              <div className="mt-8 border-t border-[#29313b] pt-7">
                <fieldset>
                  <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">
                    VERSIONS — LIST PRICES
                  </legend>
                  <div className="space-y-3">
                    {HLHS_DISPLAY_VARIANTS.map((variant) => {
                      const active = variant.id === selectedHlhs;
                      return (
                        <label
                          key={variant.id}
                          data-testid={`option-hlhs-${variant.id}`}
                          className={`flex cursor-pointer items-start gap-4 border px-4 py-4 transition-colors ${
                            active ? "border-[#d1a84b] bg-[#171b1d]" : "border-[#29313b] bg-[#0d141e] hover:border-[#59616a]"
                          }`}
                        >
                          <input
                            type="radio"
                            name="hlhs-model-variant"
                            value={variant.id}
                            checked={active}
                            onChange={() => setSelectedHlhs(variant.id)}
                            className="mt-1 h-4 w-4 accent-[#d1a84b]"
                            data-testid={`radio-hlhs-${variant.id}`}
                          />
                          <span className="min-w-0 flex-1">
                            <span data-testid={`price-hlhs-${variant.id}`} className="block text-sm font-medium leading-5 text-[#eff0ec]">
                              {variant.name}: {formatWholeDollarPrice(variant.unitAmount)}
                            </span>
                            <span className="mt-1 block text-xs leading-5 text-[#aeb8c2]">{variant.description}</span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <a
                  href={getHlhsQuoteHref(selectedHlhs)}
                  data-testid="link-hlhs-request-quote"
                  className="mt-5 flex min-h-[54px] w-full items-center justify-between bg-[#d1a84b] px-5 text-sm font-semibold text-[#17160f] transition-colors hover:bg-[#e0bb63]"
                >
                  <span>Request a quote</span>
                  <ArrowRight size={18} />
                </a>
                <a
                  href={HLHS_ETSY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="link-hlhs-etsy"
                  className="mt-4 inline-flex items-center gap-2 text-sm text-[#d1a84b] underline underline-offset-4"
                >
                  Also on Etsy <ArrowRight size={15} />
                </a>
              </div>

              <section className="mt-8 border-t border-[#29313b] pt-7">
                <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#d1a84b]">ABOUT THE MODEL</h3>
                <p data-testid="text-hlhs-attribution" className="mt-3 text-sm leading-7 text-[#c7cdd2]">
                  Kevin Gralewski. Hypoplastic Left Heart Syndrome s/p Fontan [3D model]. Version 2. NIH 3D. Published March 6, 2023.{" "}
                  <a href={HLHS_NIH_SOURCE_URL} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                    {HLHS_NIH_SOURCE_URL}
                  </a>
                </p>
              </section>
            </div>
          </div>
        </section>

        <p className="mt-4 text-center text-sm text-[#aeb8c2]">
          Questions? Contact{" "}
          <a href={CONTACT_HREF} className="text-[#d1a84b] underline underline-offset-4">
            {SUPPORT_EMAIL}
          </a>
        </p>
      </div>
    </main>
  );
}

function formatWholeDollarPrice(amountCents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amountCents / 100);
}
