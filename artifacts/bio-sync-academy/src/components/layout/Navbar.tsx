import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Menu, X, ChevronDown, Flame, GraduationCap, Brain, Library,
  User, CreditCard, Bell, Users2, Shield, LogOut, Zap, Search, Stethoscope,
} from "lucide-react";
import { GlobalSearch, SearchButton } from "./GlobalSearch";
import { useQuery } from "@tanstack/react-query";
import logoPngPath from "@assets/logo.jpg";
import { useAuth } from "../../contexts/AuthContext";
import { api } from "../../lib/api";
import { isAdminEmail } from "../../lib/admin";
import { PATHWAYS_RELATED_ROUTES, usePathwaysAvailability } from "../../lib/pathwayVisibility";

// A standalone destination now; it can gain child items when a second page exists.
const MODELS_NAV_ITEM = { label: "Models", to: "/models" } as const;

function StreakBadge() {
  const { data } = useQuery<{ currentStreak: number; dueCount: number }>({
    queryKey: ["review-summary"],
    queryFn: () => api.review.summary(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!data || data.currentStreak <= 0) return null;

  return (
    <Link
      to="/review"
      className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/10 border border-orange-500/30 text-orange-400 text-sm font-semibold hover:bg-orange-500/20 transition-colors"
      title={`${data.currentStreak}-day study streak`}
    >
      <Flame className="w-4 h-4" />
      {data.currentStreak}
    </Link>
  );
}

function CreditsBadge() {
  const { isAuthenticated } = useAuth();
  const { data } = useQuery<{ freeBalance: number; paidBalance: number; total: number }>({
    queryKey: ["credits-balance"],
    queryFn: () => api.credits.balance(),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchInterval: 60_000,
  });

  if (!isAuthenticated || !data) return null;
  const total = (data.freeBalance ?? 0) + (data.paidBalance ?? 0);
  const isLow = total < 45;

  return (
    <Link
      to="/credits"
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold transition-colors ${
        isLow
          ? "bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20"
          : "bg-[#D1A84B]/10 border border-[#D1A84B]/30 text-[#D1A84B] hover:bg-[#D1A84B]/20"
      }`}
      title={isLow ? "Low credits — top up to continue" : "Credit balance"}
    >
      <Zap className="w-4 h-4" />
      {total.toLocaleString()}
      {isLow && <span className="text-xs ml-0.5">Low</span>}
    </Link>
  );
}

interface DropdownItem {
  label: string;
  to: string;
  description?: string;
}

interface DropdownGroup {
  heading?: string;
  items: DropdownItem[];
}

const teachMeGroups: DropdownGroup[] = [
  {
    items: [
      { label: "Study Pathways", to: "/pathways", description: "Duolingo-style mastery courses" },
      { label: "Clinical Tools", to: "/clinical", description: "Calculators & interaction checker" },
      { label: "FDA Drug Index", to: "/drugs", description: "134K+ drug entries" },
      { label: "Knowledge Web", to: "/knowledge-web", description: "Interactive concept map" },
    ],
  },
];

const testMeGroups: DropdownGroup[] = [
  {
    items: [
      { label: "NCLEX Practice", to: "/nclex", description: "Free adaptive question bank" },
      { label: "Med Math Practice", to: "/medmathquestions", description: "Adaptive medication calculations" },
      { label: "Review Queue", to: "/review", description: "Due flashcards & missed questions" },
    ],
  },
];

const libraryGroups: DropdownGroup[] = [
  {
    heading: "My Library",
    items: [
      { label: "Document Library", to: "/files", description: "Upload & generate from your materials" },
    ],
  },
  {
    heading: "Community",
    items: [
      { label: "Discovery Hub", to: "/discovery", description: "Explore community pathways" },
      { label: "Community", to: "/community", description: "Forums & peer support" },
      { label: "Teams", to: "/teams", description: "Study groups & cohorts" },
      { label: "Blog", to: "/blog", description: "Tips, guides & updates" },
    ],
  },
  {
    heading: "Official",
    items: [
      { label: "Learn", to: "/learn", description: "Bio-Sync lessons & video content" },
      { label: "Marketplace", to: "/marketplace", description: "Official tools & study resources" },
    ],
  },
];

function NavDropdown({
  label,
  icon: Icon,
  groups,
}: {
  label: string;
  icon: typeof GraduationCap;
  groups: DropdownGroup[];
}) {
  const { isAuthenticated } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(prev => !prev)}
        className="flex items-center gap-1.5 text-white hover:text-[#D1A84B] transition-colors text-sm font-medium py-4 select-none cursor-pointer"
      >
        <Icon className="w-4 h-4 opacity-80" />
        {label}
        <ChevronDown
          className={`w-4 h-4 opacity-70 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>

      {open && (
        <div className="absolute top-full left-0 mt-1 w-64 bg-[#0D1422] border border-[#1B2331] rounded-xl shadow-2xl z-50 animate-in fade-in slide-in-from-top-1 duration-100">
          <div className="py-2">
            {groups.map((group, gi) => (
              <div key={gi} className={gi > 0 ? "mt-1 pt-1 border-t border-[#1B2331]/60" : ""}>
                {group.heading && (
                  <div className="px-4 pt-1.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8A9BB0]/70">
                    {group.heading}
                  </div>
                )}
                {group.items.map((item) => (
                  <Link
                    key={item.to}
                    to={isAuthenticated ? item.to : "/sign-in"}
                    onClick={() => setOpen(false)}
                    className="flex flex-col px-4 py-2.5 hover:bg-[#1B2331]/60 transition-colors group/item"
                  >
                    <span className="text-sm text-white font-medium group-hover/item:text-[#D1A84B] transition-colors">
                      {item.label}
                    </span>
                    {item.description && (
                      <span className="text-xs text-[#8A9BB0] mt-0.5">{item.description}</span>
                    )}
                  </Link>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout, isSigningOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isAdmin = isAdminEmail(user?.email);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const menuItems: { label: string; to: string; icon: typeof User }[] = [
    { label: "My Account", to: "/account", icon: User },
    { label: "Credits", to: "/credits", icon: Zap },
    { label: "Pricing & Plans", to: "/pricing", icon: CreditCard },
    { label: "Notifications", to: "/notifications", icon: Bell },
    { label: "Affiliate Program", to: "/affiliate", icon: Users2 },
  ];

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(prev => !prev)}
        className="flex items-center gap-2 hover:opacity-80 transition-opacity"
      >
        <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center text-white font-bold text-sm overflow-hidden">
          {user?.avatar
            ? <img src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
            : (user?.name?.charAt(0) || "U")}
        </div>
        <div className="hidden lg:flex flex-col items-start">
          <span className="text-sm text-white font-medium leading-tight">{user?.name}</span>
          <span className="text-[10px] text-[#D1A84B] uppercase tracking-wider">{user?.plan}</span>
        </div>
        <ChevronDown className={`w-3.5 h-3.5 text-[#8A9BB0] transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute top-full right-0 mt-2 w-56 bg-[#0D1422] border border-[#1B2331] rounded-xl shadow-2xl z-50 animate-in fade-in slide-in-from-top-1 duration-100">
          <div className="px-4 py-3 border-b border-[#1B2331]">
            <p className="text-sm text-white font-medium truncate">{user?.name}</p>
            <p className="text-xs text-[#8A9BB0] truncate">{user?.email}</p>
          </div>
          <div className="py-1.5">
            {menuItems.map(item => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#8A9BB0] hover:text-white hover:bg-[#1B2331]/60 transition-colors"
                >
                  <Icon className="w-4 h-4" /> {item.label}
                </Link>
              );
            })}
            {isAdmin && (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 px-4 py-2.5 text-sm text-[#D1A84B] hover:bg-[#1B2331]/60 transition-colors"
              >
                <Shield className="w-4 h-4" /> Admin Panel
              </Link>
            )}
          </div>
          <div className="border-t border-[#1B2331] py-1.5">
            <button
              onClick={async () => {
                try {
                  await logout();
                  setOpen(false);
                } catch {
                  // AuthProvider displays the recoverable error and keeps the session active.
                }
              }}
              disabled={isSigningOut}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[#8A9BB0] hover:text-white hover:bg-[#1B2331]/60 transition-colors disabled:cursor-wait disabled:opacity-60"
            >
              <LogOut className="w-4 h-4" /> {isSigningOut ? "Signing out…" : "Logout"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

const clinicalHubsGroups: DropdownGroup[] = [
  {
    items: [
      { label: "🫀 Med-Surg Review", to: "/medsurg" },
      { label: "👶 Pediatric Nursing", to: "/pediatrics" },
      { label: "💊 Med-Math & Dosage Calc", to: "/medmath" },
      { label: "🧪 Pharmacology Essentials", to: "/pharmacology" },
    ],
  },
];

const NAV_SECTIONS: { label: string; icon: typeof GraduationCap; groups: DropdownGroup[] }[] = [
  { label: "Teach Me", icon: GraduationCap, groups: teachMeGroups },
  { label: "Test Me", icon: Brain, groups: testMeGroups },
  { label: "Clinical Hubs", icon: Stethoscope, groups: clinicalHubsGroups },
  { label: "Library", icon: Library, groups: libraryGroups },
];

export default function Navbar() {
  const { user, loginDev, logout, isAuthenticated } = useAuth();
  const { canAccessPathways } = usePathwaysAvailability();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const isAdmin = isAdminEmail(user?.email);
  const navSections = NAV_SECTIONS
    .map(section => ({
      ...section,
      groups: section.groups
        .map(group => ({
          ...group,
          items: group.items.filter(item =>
            canAccessPathways ||
            !PATHWAYS_RELATED_ROUTES.some(route =>
              item.to === route || item.to.startsWith(`${route}/`),
            ),
          ),
        }))
        .filter(group => group.items.length > 0),
    }))
    .filter(section => section.groups.length > 0);

  const closeMobile = () => { setMobileMenuOpen(false); setOpenSection(null); };

  // Global keyboard shortcut: Cmd/Ctrl+K
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setSearchOpen(prev => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <>
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
      <nav className="sticky top-0 z-50 bg-[#070B14]/80 backdrop-blur-md border-b border-[#1B2331]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Logo */}
          <Link to={isAuthenticated ? "/dashboard" : "/"} className="flex items-center gap-3 shrink-0">
            <img src={logoPngPath} alt="Bio-Sync Academy" className="w-8 h-8 rounded-full" />
            <span className="text-white font-bold text-lg tracking-tight">Bio-Sync Academy</span>
          </Link>

          {/* Desktop nav */}
          <div className="hidden md:flex items-center gap-8">
            <Link to={MODELS_NAV_ITEM.to} className="text-sm font-medium text-white hover:text-[#D1A84B]">
              {MODELS_NAV_ITEM.label}
            </Link>
            {navSections.map(section => (
              <NavDropdown key={section.label} label={section.label} icon={section.icon} groups={section.groups} />
            ))}
          </div>

          {/* Desktop right: search + auth */}
          <div className="hidden md:flex items-center gap-3">
            <SearchButton onClick={() => setSearchOpen(true)} />
            {isAuthenticated ? (
              <div className="flex items-center gap-3">
                <StreakBadge />
                <CreditsBadge />
                <ProfileMenu />
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Link to="/pricing" className="text-white hover:text-[#D1A84B] transition-colors text-sm font-medium">
                  Pricing
                </Link>
                <button
                  onClick={() => navigate("/sign-in")}
                  className="px-5 py-2 rounded-full border border-[#1B2331] text-white text-sm font-medium hover:bg-[#1B2331]/50 transition-colors"
                >
                  Login
                </button>
              </div>
            )}
          </div>

          {/* Mobile: search icon + hamburger */}
          <div className="md:hidden flex items-center gap-2">
            <button
              onClick={() => setSearchOpen(true)}
              className="text-[#8A9BB0] hover:text-white transition-colors p-1"
              aria-label="Search"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              className="text-white hover:text-[#D1A84B] transition-colors"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="md:hidden bg-[#0D1422] border-b border-[#1B2331] px-4 pt-2 pb-4 space-y-1">
          <Link to={MODELS_NAV_ITEM.to} onClick={closeMobile} className="block py-3 text-sm font-medium text-white hover:text-[#D1A84B]">
            {MODELS_NAV_ITEM.label}
          </Link>
          {navSections.map(section => {
            const Icon = section.icon;
            const isOpen = openSection === section.label;
            return (
              <div key={section.label}>
                <button
                  className="w-full flex items-center justify-between text-white font-medium text-sm py-3 border-b border-[#1B2331]/50"
                  onClick={() => setOpenSection(isOpen ? null : section.label)}
                >
                  <span className="flex items-center gap-2"><Icon className="w-4 h-4 opacity-80" /> {section.label}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>
                {isOpen && (
                  <div className="pl-3 space-y-2 py-2">
                    {section.groups.map((group, gi) => (
                      <div key={gi}>
                        {group.heading && (
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8A9BB0]/70 py-1">
                            {group.heading}
                          </div>
                        )}
                        {group.items.map(item => (
                          <Link key={item.to} to={isAuthenticated ? item.to : "/sign-in"} className="block text-[#8A9BB0] py-1.5 text-sm hover:text-white" onClick={closeMobile}>
                            {item.label}
                          </Link>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-3">
            {isAuthenticated ? (
              <div className="flex flex-col gap-1">
                <Link to="/account" className="flex items-center gap-2 text-white text-sm py-2" onClick={closeMobile}>
                  <User className="w-4 h-4" /> My Account — <span className="text-[#D1A84B] uppercase">{user?.plan}</span>
                </Link>
                <Link to="/credits" className="flex items-center gap-2 text-[#D1A84B] text-sm py-2" onClick={closeMobile}>
                  <Zap className="w-4 h-4" /> Credits
                </Link>
                <Link to="/pricing" className="flex items-center gap-2 text-[#8A9BB0] text-sm py-2 hover:text-white" onClick={closeMobile}>
                  <CreditCard className="w-4 h-4" /> Pricing & Plans
                </Link>
                <Link to="/notifications" className="flex items-center gap-2 text-[#8A9BB0] text-sm py-2 hover:text-white" onClick={closeMobile}>
                  <Bell className="w-4 h-4" /> Notifications
                </Link>
                <Link to="/affiliate" className="flex items-center gap-2 text-[#8A9BB0] text-sm py-2 hover:text-white" onClick={closeMobile}>
                  <Users2 className="w-4 h-4" /> Affiliate Program
                </Link>
                {isAdmin && (
                  <Link to="/admin" className="flex items-center gap-2 text-[#D1A84B] text-sm py-2" onClick={closeMobile}>
                    <Shield className="w-4 h-4" /> Admin Panel
                  </Link>
                )}
                <button
                  onClick={() => { logout(); closeMobile(); }}
                  className="mt-2 w-full flex items-center gap-2 text-left px-5 py-2 rounded-full border border-[#1B2331] text-white text-sm font-medium hover:bg-[#1B2331]/50 transition-colors"
                >
                  <LogOut className="w-4 h-4" /> Logout
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <Link to="/pricing" className="flex items-center gap-2 text-white text-sm py-2" onClick={closeMobile}>
                  <CreditCard className="w-4 h-4" /> Pricing
                </Link>
                <button
                  onClick={() => { navigate("/sign-in"); closeMobile(); }}
                  className="w-full px-5 py-2 rounded-full border border-[#1B2331] text-white text-sm font-medium hover:bg-[#1B2331]/50 transition-colors"
                >
                  Login
                </button>
              </div>
            )}
          </div>
        </div>
      )}
      </nav>
    </>
  );
}
