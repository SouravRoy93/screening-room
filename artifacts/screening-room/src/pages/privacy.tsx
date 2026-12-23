import "@/pages/settings.css";
import { PageHead } from "@/components/page-head";
import { useAuth } from "@/hooks/use-auth";

export default function Privacy() {
  const { user } = useAuth();
  return (
    <div>
      <PageHead title="Privacy and terms" back={{ label: user ? "Today" : "Home", href: "/" }} />

      <div className="page page-narrow prose-room">
        <h2 className="h2">What we store</h2>
        <p>
          Your email address (for sign-in) and the items you track, with their titles,
          statuses and ratings. Your day plans are stored the same way, with a copy in each browser you use. We don't sell your data, run ads, or share your activity with anyone.
        </p>
        <h2 className="h2">Where it lives</h2>
        <p>
          Data is stored with Supabase (Postgres, US region) and protected so only your signed-in
          account can read or change your rows.
        </p>
        <h2 className="h2">Third-party content</h2>
        <p>
          Film and TV metadata comes from TMDB. This product uses the TMDB API but is not endorsed
          or certified by TMDB. Restaurant and place details, photos, and reviews are provided by
          Google. Their respective terms apply to that content.
        </p>
        <h2 className="h2">Deleting your account</h2>
        <p>
          You can permanently delete your account and all tracked data at any time from the home
          screen ("Delete account"). Deletion is immediate and irreversible.
        </p>
        <h2 className="h2">Contact</h2>
        <p>Questions? Reach out to the maintainer via the GitHub repository.</p>
      </div>
    </div>
  );
}
