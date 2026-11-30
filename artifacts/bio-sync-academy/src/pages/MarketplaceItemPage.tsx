import { Helmet } from "react-helmet-async";
import PageMeta from "../components/PageMeta";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Star, Download, Tag, ShoppingBag, CheckCircle2, ChevronRight } from "lucide-react";
import { SITE_URL } from "../lib/routeMeta";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const MARKETPLACE_ITEMS = [
  {
    id: 1,
    title: "NCLEX Mastery Bundle — 1,250 Practice Questions",
    author: "Bio-Sync Academy",
    price: "Free",
    priceValue: 0,
    rating: 4.9,
    ratingCount: 312,
    downloads: 2841,
    category: "Question Bank",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
    description:
      "A comprehensive collection of 1,250 NCLEX-style practice questions spanning all major content areas. Includes rationales for every answer.",
    features: [
      "1,250 NCLEX-RN style questions across all content categories",
      "Detailed rationale for every correct and incorrect answer choice",
      "Organized by NCLEX test blueprint: safe care, health promotion, psychosocial, physiological integrity",
      "Includes Next Generation NCLEX (NGN) format questions (bow-tie, matrix, extended drag-and-drop)",
      "PDF format — printable and compatible with all devices",
      "Updated to reflect the 2026 NCLEX-RN test plan",
    ],
  },
  {
    id: 2,
    title: "Pharmacology Flash Card Deck — 300 drugs",
    author: "NurseNerd Community",
    price: "$4.99",
    priceValue: 4.99,
    rating: 4.7,
    ratingCount: 187,
    downloads: 1203,
    category: "Flash Cards",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
    description:
      "300 pharmacology flashcards covering drug classes, mechanisms, side effects, and nursing implications. Perfect for NCLEX prep.",
    features: [
      "300 individual drug cards — one card per high-yield medication",
      "Each card includes: drug class, mechanism, indications, contraindications, side effects, and nursing considerations",
      "Organized by body system and drug class for systematic review",
      "Includes drug suffix patterns (e.g., -olol, -pril, -sartan) for NCLEX pattern recognition",
      "Digital PDF format with printable front/back layout",
      "Covers all drug categories tested on the NCLEX-RN",
    ],
  },
  {
    id: 3,
    title: "Clinical Calculations Cheat Sheet PDF",
    author: "Bio-Sync Academy",
    price: "Free",
    priceValue: 0,
    rating: 4.8,
    ratingCount: 541,
    downloads: 5621,
    category: "Reference",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
    description:
      "One-page reference for dosage calculations, IV drip rates, unit conversions, and pediatric dosing formulas.",
    features: [
      "Dosage calculation formulas: D/H × V, weight-based dosing",
      "IV drip rate calculations: mL/hr and gtts/min with macro and micro tubing",
      "Unit conversions: metric, apothecary, and household measurements",
      "Pediatric dosing: mg/kg calculations and safe dosage range verification",
      "Infusion rate adjustments and titration reference",
      "Single-page design — print and keep at clinical for quick reference",
    ],
  },
  {
    id: 4,
    title: "Med-Surg Study Guide — Comprehensive Notes",
    author: "Sarah M., RN",
    price: "$2.99",
    priceValue: 2.99,
    rating: 4.6,
    ratingCount: 143,
    downloads: 874,
    category: "Study Guide",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
    description:
      "Detailed med-surg notes covering cardiovascular, respiratory, GI, renal, and neuro content — organized for NCLEX review.",
    features: [
      "Cardiovascular: heart failure, MI, dysrhythmias, hypertension management",
      "Respiratory: pneumonia, COPD, asthma, pulmonary embolism, ARDS",
      "Gastrointestinal: GI bleed, Crohn's, ulcerative colitis, pancreatitis, cirrhosis",
      "Renal: acute kidney injury, chronic kidney disease, dialysis nursing care",
      "Neurological: stroke, increased ICP, seizures, spinal cord injury",
      "Priority nursing assessments and NCLEX-style mnemonics throughout",
    ],
  },
  {
    id: 5,
    title: "SBAR Communication Templates Bundle",
    author: "Bio-Sync Academy",
    price: "Free",
    priceValue: 0,
    rating: 4.9,
    ratingCount: 428,
    downloads: 3102,
    category: "Templates",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
    description:
      "Ready-to-use SBAR templates for clinical handoffs, rapid response communication, and shift reporting.",
    features: [
      "Shift handoff SBAR template — standardized for medical-surgical units",
      "Rapid Response / Code Blue SBAR template for emergent escalation",
      "Physician call SBAR with documentation prompts",
      "Pediatric SBAR template adapted for pediatric patient communication",
      "Electronic and printable formats included",
      "Includes SBAR coaching guide with example completed templates",
    ],
  },
  {
    id: 6,
    title: "Maternal-Child Nursing — Complete Study Pack",
    author: "OB Community Team",
    price: "$6.99",
    priceValue: 6.99,
    rating: 4.7,
    ratingCount: 98,
    downloads: 612,
    category: "Study Guide",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
    description:
      "Comprehensive OB/GYN and pediatric nursing study pack covering antepartum, intrapartum, postpartum, and newborn care.",
    features: [
      "Antepartum: prenatal assessment, high-risk pregnancies (preeclampsia, gestational diabetes, placenta previa)",
      "Intrapartum: labor stages, fetal monitoring interpretation, complications",
      "Postpartum: involution, hemorrhage prevention, breastfeeding support",
      "Newborn care: APGAR scoring, thermoregulation, hypoglycemia management",
      "Pediatric milestones, immunization schedule, and growth parameters",
      "Practice questions with rationales for each topic area",
    ],
  },
];

export default function MarketplaceItemPage() {
  const { slug } = useParams<{ slug: string }>();
  const item = MARKETPLACE_ITEMS.find(i => slugify(i.title) === slug);

  if (!item) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <h1 className="text-2xl font-bold text-white mb-3">Resource not found</h1>
        <p className="text-[#8A9BB0] mb-6">This resource may have been removed or the link is invalid.</p>
        <Link to="/marketplace" className="text-[#D1A84B] hover:underline">Back to Marketplace</Link>
      </div>
    );
  }

  const canonicalUrl = `${SITE_URL}/marketplace/${slug}`;

  const productSchema = {
    "@context": "https://schema.org",
    "@type": "Product",
    "name": item.title,
    "description": item.description,
    "category": item.category,
    "url": canonicalUrl,
    "brand": {
      "@type": item.badge === "Official" ? "Organization" : "Person",
      "name": item.author,
    },
    "offers": {
      "@type": "Offer",
      "price": item.priceValue.toFixed(2),
      "priceCurrency": "USD",
      "availability": "https://schema.org/InStock",
      "url": canonicalUrl,
    },
    "aggregateRating": {
      "@type": "AggregateRating",
      "ratingValue": item.rating,
      "bestRating": "5",
      "worstRating": "1",
      "ratingCount": item.ratingCount,
    },
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL },
      { "@type": "ListItem", "position": 2, "name": "Marketplace", "item": `${SITE_URL}/marketplace` },
      { "@type": "ListItem", "position": 3, "name": item.title },
    ],
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full">
      <PageMeta
        title={`${item.title} — Marketplace — Bio-Sync Academy`}
        description={item.description}
        path={`/marketplace/${slug}`}
      />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(productSchema)}</script>
        <script type="application/ld+json">{JSON.stringify(breadcrumbSchema)}</script>
      </Helmet>

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#8A9BB0] mb-5">
        <Link to="/" className="hover:text-white transition-colors">Home</Link>
        <ChevronRight className="w-3 h-3" />
        <Link to="/marketplace" className="hover:text-white transition-colors">Marketplace</Link>
        <ChevronRight className="w-3 h-3" />
        <span className="text-[#D1A84B] truncate">{item.title}</span>
      </nav>

      <Link to="/marketplace" className="inline-flex items-center gap-2 text-[#8A9BB0] hover:text-white transition-colors text-sm mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Marketplace
      </Link>

      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 mb-6">
        <div className="flex items-start justify-between mb-4">
          <span className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full border ${item.badgeColor}`}>
            <Tag className="w-3 h-3" /> {item.badge}
          </span>
          <span className={`text-lg font-bold ${item.price === "Free" ? "text-green-400" : "text-white"}`}>
            {item.price}
          </span>
        </div>

        <div className="flex items-start gap-4 mb-4">
          <div className="w-12 h-12 rounded-xl bg-[#D1A84B]/10 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-6 h-6 text-[#D1A84B]" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-white leading-snug">{item.title}</h1>
            <p className="text-[#8A9BB0] text-sm mt-1">by {item.author} · {item.category}</p>
          </div>
        </div>

        <p className="text-[#8A9BB0] leading-relaxed mb-6">{item.description}</p>

        <div className="flex items-center gap-6 text-sm text-[#8A9BB0] pt-4 mb-6 border-t border-[#1B2331]">
          <span className="flex items-center gap-1.5">
            <Star className="w-4 h-4 text-[#D1A84B]" /> {item.rating} ({item.ratingCount.toLocaleString()} ratings)
          </span>
          <span className="flex items-center gap-1.5">
            <Download className="w-4 h-4" /> {item.downloads.toLocaleString()} downloads
          </span>
        </div>

        <button className="w-full py-3 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold text-sm transition-colors">
          {item.price === "Free" ? "Download Free" : `Buy — ${item.price}`}
        </button>
      </div>

      {/* What's included */}
      <div className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6">
        <h2 className="text-white font-bold text-lg mb-4">What's Included</h2>
        <ul className="space-y-3">
          {item.features.map((feature, i) => (
            <li key={i} className="flex items-start gap-3">
              <CheckCircle2 className="w-4 h-4 text-[#D1A84B] mt-0.5 shrink-0" />
              <span className="text-[#8A9BB0] text-sm leading-relaxed">{feature}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
