import { Link } from "react-router-dom";
import PageMeta from "../components/PageMeta";
import { ShoppingBag, Star, Download, Filter, Search, Tag } from "lucide-react";

const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

const ITEMS = [
  {
    id: 1,
    title: "NCLEX Mastery Bundle — 1,250 Practice Questions",
    author: "Bio-Sync Academy",
    price: "Free",
    rating: 4.9,
    downloads: 2841,
    category: "Question Bank",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
  },
  {
    id: 2,
    title: "Pharmacology Flash Card Deck — 300 drugs",
    author: "NurseNerd Community",
    price: "$4.99",
    rating: 4.7,
    downloads: 1203,
    category: "Flash Cards",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  },
  {
    id: 3,
    title: "Clinical Calculations Cheat Sheet PDF",
    author: "Bio-Sync Academy",
    price: "Free",
    rating: 4.8,
    downloads: 5621,
    category: "Reference",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
  },
  {
    id: 4,
    title: "Med-Surg Study Guide — Comprehensive Notes",
    author: "Sarah M., RN",
    price: "$2.99",
    rating: 4.6,
    downloads: 874,
    category: "Study Guide",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  },
  {
    id: 5,
    title: "SBAR Communication Templates Bundle",
    author: "Bio-Sync Academy",
    price: "Free",
    rating: 4.9,
    downloads: 3102,
    category: "Templates",
    badge: "Official",
    badgeColor: "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
  },
  {
    id: 6,
    title: "Maternal-Child Nursing — Complete Study Pack",
    author: "OB Community Team",
    price: "$6.99",
    rating: 4.7,
    downloads: 612,
    category: "Study Guide",
    badge: "Community",
    badgeColor: "bg-purple-500/20 text-purple-400 border-purple-500/30",
  },
];

const CATEGORIES = ["All", "Question Bank", "Flash Cards", "Study Guide", "Reference", "Templates"];

export default function MarketplacePage() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageMeta
        title="Marketplace — Bio-Sync Academy"
        description="Discover and share premium nursing study resources, question decks, and pathways created by top nursing educators and students."
        path="/marketplace"
      />
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-2">
          <ShoppingBag className="w-8 h-8 text-[#D1A84B]" />
          Marketplace
        </h1>
        <p className="text-[#8A9BB0]">Study resources, tools, and guides from the Bio-Sync community</p>
      </div>

      {/* Search + Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-8">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#8A9BB0]" />
          <input
            type="text"
            placeholder="Search resources…"
            className="w-full bg-[#0D1422] border border-[#1B2331] rounded-xl pl-10 pr-4 py-2.5 text-white placeholder:text-[#8A9BB0]/60 focus:outline-none focus:border-[#D1A84B] text-sm"
          />
        </div>
        <button className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white text-sm transition-colors">
          <Filter className="w-4 h-4" /> Filter
        </button>
      </div>

      {/* Category tabs */}
      <div className="mb-8 overflow-x-auto pb-2">
        <div className="flex gap-2 min-w-max">
          {CATEGORIES.map((cat, i) => (
            <button
              key={cat}
              className={`px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
                i === 0
                  ? "bg-[#D1A84B] text-white"
                  : "bg-[#0D1422] border border-[#1B2331] text-[#8A9BB0] hover:text-white"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Items grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {ITEMS.map((item) => (
          <Link
            key={item.id}
            to={`/marketplace/${slugify(item.title)}`}
            className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-5 hover:border-[#D1A84B]/40 transition-all group flex flex-col justify-between"
          >
            <div>
              <div className="flex items-start justify-between mb-3">
                <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${item.badgeColor}`}>
                  <Tag className="w-2.5 h-2.5" /> {item.badge}
                </span>
                <span className={`text-sm font-bold ${item.price === "Free" ? "text-green-400" : "text-white"}`}>
                  {item.price}
                </span>
              </div>
              <h3 className="text-white font-semibold text-sm leading-snug mb-1 group-hover:text-[#D1A84B] transition-colors">
                {item.title}
              </h3>
              <p className="text-xs text-[#8A9BB0] mb-4">by {item.author}</p>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3 text-xs text-[#8A9BB0]">
                <span className="flex items-center gap-1">
                  <Star className="w-3.5 h-3.5 text-[#D1A84B]" /> {item.rating}
                </span>
                <span className="flex items-center gap-1">
                  <Download className="w-3.5 h-3.5" /> {item.downloads.toLocaleString()}
                </span>
              </div>
              <button className="text-xs px-3 py-1.5 rounded-full bg-[#1B2331] hover:bg-[#D1A84B] text-white transition-colors font-medium">
                {item.price === "Free" ? "Download" : "Buy"}
              </button>
            </div>
          </Link>
        ))}
      </div>

      {/* Sell CTA */}
      <div className="mt-12 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
        <div>
          <h2 className="text-xl font-bold text-white mb-1">Share your study resources</h2>
          <p className="text-[#8A9BB0] text-sm">Upload your notes, flash cards, or guides and earn when the community downloads them.</p>
        </div>
        <button className="shrink-0 px-6 py-3 rounded-full bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold transition-colors whitespace-nowrap">
          Upload Resource
        </button>
      </div>
    </div>
  );
}
