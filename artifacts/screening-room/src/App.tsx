import { useEffect } from "react";
import { Switch, Route, Redirect, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";
import { ErrorBoundary } from "@/components/error-boundary";
import Auth from "@/pages/auth";
import Landing from "@/pages/landing";
import Today from "@/pages/today";
import { AppShell, Brand } from "@/components/app-shell";
import Films from "@/pages/films";
import MediaDetailPage from "@/pages/media-detail-page";
import Dining from "@/pages/dining";
import DiningDetailPage from "@/pages/dining-detail-page";
import Places from "@/pages/places";
import PlaceDetailPage from "@/pages/place-detail-page";
import Social from "@/pages/social";
import Evening from "@/pages/evening";
import WatchPage from "@/pages/watch";
import ResetPassword from "@/pages/reset-password";
import Privacy from "@/pages/privacy";
import PublicProfilePage from "@/pages/public-profile";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient();

function AppRouter() {
  const { loading, user } = useAuth();
  const [, nav] = useLocation();

  // When the user arrives from a password-reset email, Supabase emits
  // PASSWORD_RECOVERY — route them to the new-password form.
  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") nav("/reset");
    });
    return () => subscription.unsubscribe();
  }, [nav]);

  if (loading) {
    return (
      <div className="boot" role="status"><Brand /><span className="sr-only">Loading</span></div>
    );
  }

  // Members only: signed-out visitors get the hero and the auth/legal pages.
  // Every other route redirects home so no app content is reachable.
  if (!user) {
    return (
      <Switch>
        <Route path="/" component={Landing} />
        <Route path="/auth" component={Auth} />
        <Route path="/reset" component={ResetPassword} />
        <Route path="/privacy" component={Privacy} />
        {/* Opt-in share pages stay reachable — they exist to be shown to non-members. */}
        <Route path="/u/:id" component={PublicProfilePage} />
        <Route><Redirect to="/" /></Route>
      </Switch>
    );
  }

  return (
    <AppShell>
      <Switch>
        <Route path="/" component={Today} />
        <Route path="/auth" component={Auth} />
        <Route path="/reset" component={ResetPassword} />
        <Route path="/privacy" component={Privacy} />
        <Route path="/u/:id" component={PublicProfilePage} />
        <Route path="/films" component={Films} />
        <Route path="/films/:type/:id" component={MediaDetailPage} />
        <Route path="/dining" component={Dining} />
        <Route path="/dining/live" component={DiningDetailPage} />
        <Route path="/dining/:id" component={DiningDetailPage} />
        <Route path="/places" component={Places} />
        <Route path="/places/:id" component={PlaceDetailPage} />
        <Route path="/evening" component={Evening} />
        <Route path="/watch" component={WatchPage} />
        <Route path="/social" component={Social} />
        <Route component={NotFound} />
      </Switch>
    </AppShell>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <AppRouter />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
