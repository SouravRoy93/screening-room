import { useEffect, useState } from "react";
import { useParams } from "wouter";
import "@/pages/settings.css";
import { PageHead } from "@/components/page-head";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";
import { IMG_BASE } from "@/types";

interface PublicProfile {
  display_name: string | null;
  watched_count: number;
  want_count: number;
  recent: { title: string; poster_path: string | null; media_type: string; rating: number | null }[];
}

export default function PublicProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let alive = true;
    supabase.rpc("get_public_profile", { p_user: id }).then(({ data, error }) => {
      if (!alive) return;
      if (error || !data) { setState("missing"); return; }
      setProfile(data as PublicProfile);
      setState("ready");
    });
    return () => { alive = false; };
  }, [id]);

  return (
    <div>
      <PageHead back={{ label: user ? "Social" : "Screening Room", href: user ? "/social" : "/" }} />

      <main className="page page-narrow">
        {state === "loading" && <p className="quiet" role="status">Loading</p>}
        {state === "missing" && <div className="empty"><p>This profile is private or no longer exists.</p></div>}

        {state === "ready" && profile && (
          <>
            <h1 className="ddp-title">{profile.display_name || "Screening Room member"}</h1>
            <p className="ddp-subtitle"><span>{profile.watched_count} watched</span><span>{profile.want_count} on the watchlist</span></p>

            {profile.recent.length > 0 && (
              <section>
                <h2 className="dc-mine-head">Watched recently</h2>
                <div className="pub-grid">
                  {profile.recent.map((r, i) => (
                    <div key={i}>
                      <div className="poster">
                        {r.poster_path
                          ? <img src={`${IMG_BASE}${r.poster_path}`} alt="" loading="lazy" />
                          : <div className="fallback">{r.title}</div>}
                      </div>
                      <h3 className="ptitle">{r.title}</h3>
                      {r.rating ? <p className="pmeta">{r.rating} of 10</p> : null}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
