import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Link as LinkIcon } from "lucide-react";
import "@/pages/settings.css";
import { PageHead } from "@/components/page-head";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { preferredName } from "@/lib/profile";

export default function Social() {
  const { user } = useAuth();
  const { toast } = useToast();

  const [shareEnabled, setShareEnabled] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase
      .from("profiles")
      .select("share_enabled")
      .eq("user_id", user.id)
      .maybeSingle()
      .then(({ data }) => setShareEnabled(!!data?.share_enabled));
  }, [user]);

  async function toggleShare() {
    if (!user) return;
    setShareLoading(true);
    const next = !shareEnabled;
    const { error } = await supabase.from("profiles").upsert({
      user_id: user.id,
      display_name: preferredName(user) || null,
      share_enabled: next,
      updated_at: new Date().toISOString(),
    });
    setShareLoading(false);
    if (error) { toast({ title: "Couldn't update sharing", description: error.message, variant: "destructive" }); return; }
    setShareEnabled(next);
    toast({ title: next ? "Public profile on" : "Public profile off" });
  }

  const shareLink = () => {
    const url = user && shareEnabled ? `${window.location.origin}/u/${user.id}` : window.location.origin;
    navigator.clipboard
      .writeText(url)
      .then(() => toast({ title: "Link copied" }))
      .catch(() => toast({ title: "Couldn't copy link", variant: "destructive" }));
  };

  return (
    <div>
      <PageHead title="Social" />

      <div className="page page-narrow">
        <section className="set-row">
          <div>
            <h2 className="h2" id="share-h">Public profile</h2>
            <p className="quiet">
              {shareEnabled
                ? "Anyone with your link can see your name, what you watched recently and your totals."
                : "Turn this on to share what you've watched. Your day plans, tables and places are never included."}
            </p>
          </div>
          <Switch checked={shareEnabled} disabled={shareLoading || !user} onCheckedChange={toggleShare} aria-labelledby="share-h" />
        </section>

        <div className="set-actions">
          <button className="btn btn-primary" onClick={shareLink}>
            <LinkIcon size={16} strokeWidth={1.5} aria-hidden /> {shareEnabled ? "Copy profile link" : "Copy link to Screening Room"}
          </button>
          {user && shareEnabled && <Link className="btn" href={`/u/${user.id}`}>See your profile</Link>}
        </div>
      </div>
    </div>
  );
}
