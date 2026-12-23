import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import LivAssistant from "./components/LivAssistant";
import { ThemeProvider } from "./contexts/ThemeContext";
import { LivContextProvider } from "./contexts/LivContext";
import Admin from "./pages/Admin";
import CreateBook from "./pages/CreateBook";
import MakeBook from "./pages/MakeBook";
import Home from "./pages/Home";
import MyBooks from "./pages/MyBooks";
import Collaborations from "./pages/Collaborations";
import SharedBookWorkspace from "./pages/SharedBookWorkspace";
import FamilyReview from "./pages/FamilyReview";
import CollaborationAwarenessValidation from "./pages/CollaborationAwarenessValidation";
import CompletionWorkflowValidation from "./pages/CompletionWorkflowValidation";
import FinalReviewValidation from "./pages/FinalReviewValidation";
import ProofHandoffValidation from "./pages/ProofHandoffValidation";
import ProofNoteTemplateValidation from "./pages/ProofNoteTemplateValidation";
import HandoffAdminValidation from "./pages/HandoffAdminValidation";
import AiUsageDashboard from "./pages/AiUsageDashboard";
import AiUsageValidation from "./pages/AiUsageValidation";
import { validationRoutesEnabled } from "./lib/validationRoutes";

function Router() {
  // make sure to consider if you need authentication for certain routes
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/create/:flow"} component={MakeBook} />
      <Route path={"/edit/:flow"} component={CreateBook} />
      <Route path={"/my-books"} component={MyBooks} />
      <Route path={"/ai-usage"} component={AiUsageDashboard} />
      <Route path={"/collaborations"} component={Collaborations} />
      <Route path={"/shared/:bookId"} component={SharedBookWorkspace} />
      <Route path={"/admin"} component={Admin} />
      <Route path={"/review/:token"} component={FamilyReview} />
      {validationRoutesEnabled ? (
        <>
          <Route path={"/validation/ai-usage"} component={AiUsageValidation} />
          <Route path={"/validation/collaboration-awareness"} component={CollaborationAwarenessValidation} />
          <Route path={"/validation/completion-workflow"} component={CompletionWorkflowValidation} />
          <Route path={"/validation/final-review"} component={FinalReviewValidation} />
          <Route path={"/validation/proof-handoff"} component={ProofHandoffValidation} />
          <Route path={"/validation/proof-note-templates"} component={ProofNoteTemplateValidation} />
          <Route path={"/validation/handoff-admin"} component={HandoffAdminValidation} />
        </>
      ) : null}
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <LivContextProvider>
            <Router />
            <LivAssistant />
          </LivContextProvider>
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
