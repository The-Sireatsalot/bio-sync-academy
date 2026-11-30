import PageMeta from "../components/PageMeta";
import { Newspaper, Clock, ChevronRight, Tag } from "lucide-react";
import { Link } from "react-router-dom";
import { BLOG_POSTS } from "../lib/blogPosts";

const CATEGORY_COLORS: Record<string, string> = {
  "NCLEX Prep": "bg-[#D1A84B]/20 text-[#D1A84B] border-[#D1A84B]/30",
  "Platform": "bg-blue-500/20 text-blue-400 border-blue-500/30",
  "Clinical": "bg-green-500/20 text-green-400 border-green-500/30",
  "Student Stories": "bg-purple-500/20 text-purple-400 border-purple-500/30",
};

export default function BlogPage() {
  const featured = BLOG_POSTS.find(p => p.featured);
  const rest = BLOG_POSTS.filter(p => !p.featured);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <PageMeta
        title="Nursing Education Blog — Bio-Sync Academy"
        description="Expert articles on NCLEX prep strategies, pharmacology, clinical skills, and nursing student life — written for nursing students by nursing educators."
        path="/blog"
      />
      {/* Header */}
      <div className="mb-10">
        <h1 className="text-3xl font-bold text-white flex items-center gap-3 mb-2">
          <Newspaper className="w-8 h-8 text-[#D1A84B]" />
          Blog
        </h1>
        <p className="text-[#8A9BB0]">Tips, clinical guides, platform updates, and student stories</p>
      </div>

      {/* Featured post */}
      {featured && (
        <Link
          to={`/blog/${featured.id}`}
          className="block bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8 mb-8 hover:border-[#D1A84B]/40 transition-all group"
        >
          <div className="flex items-center gap-3 mb-4">
            <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1 rounded-full border ${CATEGORY_COLORS[featured.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]"}`}>
              <Tag className="w-3 h-3" /> {featured.category}
            </span>
            <span className="text-xs text-[#8A9BB0] bg-green-500/20 text-green-400 border border-green-500/30 px-2 py-0.5 rounded-full font-medium">Featured</span>
          </div>
          <h2 className="text-2xl font-bold text-white mb-3 group-hover:text-[#D1A84B] transition-colors leading-snug">
            {featured.title}
          </h2>
          <p className="text-[#8A9BB0] leading-relaxed mb-6 max-w-3xl">{featured.excerpt}</p>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4 text-sm text-[#8A9BB0]">
              <span className="flex items-center gap-1.5"><Clock className="w-4 h-4" /> {featured.readTime}</span>
              <time dateTime={featured.dateISO}>{featured.date}</time>
            </div>
            <span className="flex items-center gap-1.5 text-sm text-[#D1A84B] font-medium">
              Read more <ChevronRight className="w-4 h-4" />
            </span>
          </div>
        </Link>
      )}

      {/* Post grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {rest.map((post) => (
          <Link
            key={post.id}
            to={`/blog/${post.id}`}
            className="bg-[#0D1422] border border-[#1B2331] rounded-2xl p-6 hover:border-[#D1A84B]/40 transition-all hover:-translate-y-1 group flex flex-col justify-between"
          >
            <div>
              <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full border mb-4 ${CATEGORY_COLORS[post.category] ?? "bg-[#1B2331] text-[#8A9BB0] border-[#1B2331]"}`}>
                <Tag className="w-2.5 h-2.5" /> {post.category}
              </span>
              <h3 className="text-white font-semibold text-sm leading-snug mb-2 group-hover:text-[#D1A84B] transition-colors">
                {post.title}
              </h3>
              <p className="text-[#8A9BB0] text-xs leading-relaxed line-clamp-3">{post.excerpt}</p>
            </div>
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-[#1B2331]">
              <div className="flex items-center gap-3 text-xs text-[#8A9BB0]">
                <span className="flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {post.readTime}</span>
                <time dateTime={post.dateISO}>{post.date}</time>
              </div>
              <ChevronRight className="w-4 h-4 text-[#8A9BB0] group-hover:text-[#D1A84B] transition-colors" />
            </div>
          </Link>
        ))}
      </div>

      {/* Newsletter CTA */}
      <div className="mt-12 bg-[#0D1422] border border-[#1B2331] rounded-2xl p-8">
        <div className="max-w-xl mx-auto text-center">
          <h2 className="text-xl font-bold text-white mb-2">Get weekly study tips in your inbox</h2>
          <p className="text-[#8A9BB0] text-sm mb-6">NCLEX strategies, clinical pearls, and platform updates — delivered every Tuesday.</p>
          <div className="flex gap-3">
            <input
              type="email"
              placeholder="your@email.com"
              className="flex-1 bg-[#070B14] border border-[#1B2331] rounded-xl px-4 py-2.5 text-white placeholder:text-[#8A9BB0]/60 focus:outline-none focus:border-[#D1A84B] text-sm"
            />
            <button className="px-5 py-2.5 rounded-xl bg-[#D1A84B] hover:bg-[#b8923d] text-white font-semibold text-sm transition-colors whitespace-nowrap">
              Subscribe
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
