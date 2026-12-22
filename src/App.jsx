import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { authClient } from "@/lib/auth-client";
import { oldRouteRedirect } from "@/lib/routes";
import { AppShell } from "@/components/AppShell";
import { ErrorMessage, LoadingState } from "@/components/ui";
import { ForgotPasswordPage, SignInPage, SignUpPage, VerifyEmailPage } from "@/pages/AuthPages";

const CreatePage = lazy(() => import("@/pages/CreatePage").then((module) => ({ default: module.CreatePage })));
const DecksPage = lazy(() => import("@/pages/DeckPages").then((module) => ({ default: module.DecksPage })));
const DeckDetailPage = lazy(() => import("@/pages/DeckPages").then((module) => ({ default: module.DeckDetailPage })));
const FolderDetailPage = lazy(() => import("@/pages/DeckPages").then((module) => ({ default: module.FolderDetailPage })));
const HomePage = lazy(() => import("@/pages/HomePage").then((module) => ({ default: module.HomePage })));
const ProfilePage = lazy(() => import("@/pages/ProfilePage").then((module) => ({ default: module.ProfilePage })));
const PracticePage = lazy(() => import("@/pages/PracticePage").then((module) => ({ default: module.PracticePage })));
const ReviewPage = lazy(() => import("@/pages/ReviewPage").then((module) => ({ default: module.ReviewPage })));
const StudyGuidePage = lazy(() => import("@/pages/StudyGuidePage").then((module) => ({ default: module.StudyGuidePage })));
const SettingsPage = lazy(() => import("@/pages/SettingsPage").then((module) => ({ default: module.SettingsPage })));
const TrainPage = lazy(() => import("@/pages/TrainPage").then((module) => ({ default: module.TrainPage })));
const WelcomePage = lazy(() => import("@/pages/WelcomePage").then((module) => ({ default: module.WelcomePage })));

function ProtectedPage({ session, title, children }) {
  const location = useLocation();
  if (!session) return <Navigate to="/sign-in" state={{ from: location.pathname }} replace />;
  return <AppShell session={session} title={title}>{children}</AppShell>;
}

function LegacyRedirect({ session }) {
  const location = useLocation();
  return <Navigate to={oldRouteRedirect(location.pathname) || (session ? "/home" : "/")} replace />;
}

function AppRoutes() {
  const { data: session, isPending, error: sessionError } = authClient.useSession();
  if (isPending) return <div className="entry-loading"><LoadingState label="Opening ClozeForge" /></div>;
  if (sessionError) return <div className="entry-loading"><ErrorMessage>{sessionError}</ErrorMessage></div>;

  const protectedPage = (title, page) => (
    <ProtectedPage session={session} title={title}>{page}</ProtectedPage>
  );
  const authRoute = (page) => session ? <Navigate to="/home" replace /> : page;

  return (
    <Suspense fallback={<div className="entry-loading"><LoadingState label="Opening your page" /></div>}>
      <Routes>
        <Route path="/" element={<WelcomePage session={session} />} />
        <Route path="/sign-in" element={authRoute(<SignInPage />)} />
        <Route path="/sign-up" element={authRoute(<SignUpPage />)} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/verify-email" element={protectedPage("Verify email", <VerifyEmailPage session={session} />)} />
        <Route path="/home" element={protectedPage("Overview", <HomePage />)} />
        <Route path="/practice" element={protectedPage("Practice", <PracticePage />)} />
        <Route path="/profile" element={protectedPage("Profile", <ProfilePage session={session} />)} />
        <Route path="/create" element={protectedPage("New study session", <CreatePage />)} />
        <Route path="/decks/:id/practice" element={protectedPage("Practice deck", <PracticePage />)} />
        <Route path="/review" element={protectedPage("Review cards", <ReviewPage />)} />
        <Route path="/study-guide/:id" element={protectedPage("Study guide", <StudyGuidePage />)} />
        <Route path="/decks" element={protectedPage("Your decks", <DecksPage />)} />
        <Route path="/decks/:id" element={protectedPage("Deck details", <DeckDetailPage />)} />
        <Route path="/folders/:id" element={protectedPage("Folder", <FolderDetailPage />)} />
        <Route path="/settings" element={protectedPage("Settings", <SettingsPage />)} />
        <Route path="/train" element={protectedPage("Train AI", <TrainPage />)} />
        <Route path="*" element={<LegacyRedirect session={session} />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}
