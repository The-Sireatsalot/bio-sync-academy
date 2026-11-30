import React, { useEffect } from "react";
import { Routes, Route, Navigate, useSearchParams } from "react-router-dom";
import { AuthProvider } from "./contexts/AuthContext";
import { MaiaProvider } from "./contexts/MaiaContext";
import Layout from "./components/layout/Layout";
import HomePage, { DashboardPage } from "./pages/HomePage";
import MaiaPage from "./pages/MaiaPage";
import NclexPage from "./pages/NclexPage";
import ExamSimPage from "./pages/ExamSimPage";
import DrugCardsPage from "./pages/DrugCardsPage";
import ClinicalToolsPage from "./pages/ClinicalToolsPage";
import CommunityPage from "./pages/CommunityPage";
import DiscoveryPage from "./pages/DiscoveryPage";
import PathwaysPage from "./pages/PathwaysPage";
import PathwayPlayerPage from "./pages/PathwayPlayerPage";
import SharedPathwayPage from "./pages/SharedPathwayPage";
import PricingPage from "./pages/PricingPage";
import AccountPage from "./pages/AccountPage";
import LearnPage from "./pages/LearnPage";
import MarketplacePage from "./pages/MarketplacePage";
import BlogPage from "./pages/BlogPage";
import BlogPostPage from "./pages/BlogPostPage";
import KnowledgeWebPage from "./pages/KnowledgeWebPage";
import AdminPage from "./pages/AdminPage";
import BillingSuccessPage from "./pages/BillingSuccessPage";
import PrivacyPage from "./pages/PrivacyPage";
import TermsPage from "./pages/TermsPage";
import RefundPage from "./pages/RefundPage";
import FilesPage from "./pages/FilesPage";
import ReviewPage from "./pages/ReviewPage";
import NotificationsPage from "./pages/NotificationsPage";
import TeamsPage from "./pages/TeamsPage";
import CommunityProfilePage from "./pages/CommunityProfilePage";
import NotFoundPage from "./pages/NotFoundPage";
import SignInPage from "./pages/SignInPage";
import SignUpPage from "./pages/SignUpPage";
import AffiliatePage from "./pages/AffiliatePage";
import AffiliateDashboardPage from "./pages/AffiliateDashboardPage";
import CommunityThreadPage from "./pages/CommunityThreadPage";
import DiscoveryDetailPage from "./pages/DiscoveryDetailPage";
import LearnLessonPage from "./pages/LearnLessonPage";
import MarketplaceItemPage from "./pages/MarketplaceItemPage";
import NclexPharmacologyStudyPage from "./pages/NclexPharmacologyStudyPage";
import NclexPharmacologyQuestionsPage from "./pages/NclexPharmacologyQuestionsPage";
import PediatricsPage from "./pages/PediatricsPage";
import PharmacologyPage from "./pages/PharmacologyPage";
import MedSurgPage from "./pages/MedSurgPage";
import CreditsPage from "./pages/CreditsPage";
import QuickReviewPage from "./pages/QuickReviewPage";
import LoginGate from "./components/LoginGate";
import RequireAuth from "./components/RequireAuth";
import PathwaysFeatureRoute from "./components/PathwaysFeatureRoute";
import FlashcardsPanel from "./components/study/FlashcardsPanel";
import ProceduresPanel from "./components/study/ProceduresPanel";
import DrugStudyTab from "./components/study/DrugStudyTab";
import StandaloneStudyPage from "./pages/StandaloneStudyPage";

import MedMathPage from "./pages/MedMathPage";
import MedMathHubPage from "./pages/MedMathHubPage";
import ModelsPage from "./pages/ModelsPage";

function useReferral() {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    const ref = searchParams.get("ref");
    if (!ref) return;

    const existing = localStorage.getItem("referral_code");
    const existingExpiry = localStorage.getItem("referral_code_expiry");
    if (existing && existingExpiry && Date.now() < parseInt(existingExpiry, 10)) return;

    fetch(`/api/referral/track?ref=${encodeURIComponent(ref)}`, { credentials: "include" })
      .then(r => r.ok ? r.json() : null)
      .then((data: { ok?: boolean; affiliateName?: string } | null) => {
        if (data?.ok) {
          const expiry = Date.now() + 30 * 24 * 60 * 60 * 1000;
          localStorage.setItem("referral_code", ref);
          localStorage.setItem("referral_code_expiry", String(expiry));
          if (data.affiliateName) {
            localStorage.setItem("referral_affiliate_name", data.affiliateName);
          }
        }
      })
      .catch(() => {});
  }, [searchParams]);
}

function App() {
  useReferral();

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  return (
    <AuthProvider>
        <LoginGate>
        <MaiaProvider>
        <Routes>
          <Route path="sign-in/*" element={<SignInPage />} />
          <Route path="sign-up/*" element={<SignUpPage />} />
          <Route path="nclex/exam" element={<RequireAuth><ExamSimPage /></RequireAuth>} />
          <Route path="/" element={<Layout />}>
            <Route index element={<HomePage />} />
            <Route path="dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
            {/* ── Auth-gated pages ── */}
            <Route path="maia" element={<RequireAuth><MaiaPage /></RequireAuth>} />
            <Route path="nclex" element={<RequireAuth><NclexPage /></RequireAuth>} />
            <Route path="pathways" element={<PathwaysFeatureRoute><RequireAuth><PathwaysPage /></RequireAuth></PathwaysFeatureRoute>} />
            <Route path="pathways/:id/quick-review" element={<PathwaysFeatureRoute><RequireAuth><QuickReviewPage /></RequireAuth></PathwaysFeatureRoute>} />
            <Route path="pathways/:id" element={<PathwaysFeatureRoute><RequireAuth><PathwayPlayerPage /></RequireAuth></PathwaysFeatureRoute>} />
            <Route path="files" element={<RequireAuth><FilesPage /></RequireAuth>} />
            <Route path="review" element={<RequireAuth><ReviewPage /></RequireAuth>} />
            <Route path="medmathquestions" element={<RequireAuth><MedMathPage /></RequireAuth>} />
            <Route path="med-math" element={<Navigate to="/medmathquestions" replace />} />
            <Route path="account" element={<RequireAuth><AccountPage /></RequireAuth>} />
            <Route path="admin" element={<RequireAuth><AdminPage /></RequireAuth>} />
            <Route path="billing/success" element={<RequireAuth><BillingSuccessPage /></RequireAuth>} />
            <Route path="credits" element={<RequireAuth><CreditsPage /></RequireAuth>} />
            <Route path="affiliate/dashboard" element={<RequireAuth><AffiliateDashboardPage /></RequireAuth>} />
            <Route path="notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
            <Route path="knowledge-web" element={<PathwaysFeatureRoute><RequireAuth><KnowledgeWebPage /></RequireAuth></PathwaysFeatureRoute>} />
            <Route path="learn" element={<RequireAuth><LearnPage /></RequireAuth>} />
            <Route path="learn/:slug" element={<RequireAuth><LearnLessonPage /></RequireAuth>} />
            <Route path="teams" element={<RequireAuth><TeamsPage /></RequireAuth>} />
            {/* ── Public pages ── */}
            <Route path="pathways/shared/:token" element={<PathwaysFeatureRoute><SharedPathwayPage /></PathwaysFeatureRoute>} />
            <Route path="clinical" element={<ClinicalToolsPage />} />
            <Route path="drugs" element={<DrugCardsPage />} />
            <Route path="procedures" element={<RequireAuth><StandaloneStudyPage title="Nursing Procedures" description="Browse independent step-by-step nursing procedure guides." path="/procedures"><ProceduresPanel /></StandaloneStudyPage></RequireAuth>} />
            <Route path="community" element={<PathwaysFeatureRoute><CommunityPage /></PathwaysFeatureRoute>} />
            <Route path="community/profile/:userId" element={<PathwaysFeatureRoute><CommunityProfilePage /></PathwaysFeatureRoute>} />
            <Route path="community/thread/:slug" element={<PathwaysFeatureRoute><CommunityThreadPage /></PathwaysFeatureRoute>} />
            <Route path="discovery" element={<PathwaysFeatureRoute><DiscoveryPage /></PathwaysFeatureRoute>} />
            <Route path="discovery/:slug" element={<PathwaysFeatureRoute><DiscoveryDetailPage /></PathwaysFeatureRoute>} />
            <Route path="marketplace" element={<PathwaysFeatureRoute><MarketplacePage /></PathwaysFeatureRoute>} />
            <Route path="marketplace/:slug" element={<PathwaysFeatureRoute><MarketplaceItemPage /></PathwaysFeatureRoute>} />
            <Route path="nclex-pharmacology-study" element={<NclexPharmacologyStudyPage />} />
            <Route path="pharmacology-questions" element={<RequireAuth><NclexPharmacologyQuestionsPage /></RequireAuth>} />
            <Route path="pediatrics" element={<PediatricsPage />} />
            <Route path="pharmacology" element={<PharmacologyPage />} />
            <Route path="medsurg" element={<MedSurgPage />} />
            <Route path="medmath" element={<MedMathHubPage />} />
            <Route path="blog" element={<BlogPage />} />
            <Route path="blog/:id" element={<BlogPostPage />} />
            <Route path="pricing" element={<PricingPage />} />
            <Route path="models" element={<ModelsPage />} />
            <Route path="privacy" element={<PrivacyPage />} />
            <Route path="terms" element={<TermsPage />} />
            <Route path="refund" element={<RefundPage />} />
            <Route path="affiliate" element={<AffiliatePage />} />
            <Route path="flashcards" element={<RequireAuth><StandaloneStudyPage title="Flashcards" description="Review the built-in nursing flashcard decks." path="/flashcards"><FlashcardsPanel /></StandaloneStudyPage></RequireAuth>} />
            <Route path="drugs/study" element={<RequireAuth><StandaloneStudyPage title="Drug Study" description="Study drug facts with focused memorization drills." path="/drugs/study"><DrugStudyTab /></StandaloneStudyPage></RequireAuth>} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
        </MaiaProvider>
        </LoginGate>
    </AuthProvider>
  );
}

export default App;
