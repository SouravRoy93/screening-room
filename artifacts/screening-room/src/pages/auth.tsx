import { useState, useEffect } from "react";
import { cleanName } from "@/lib/profile";
import { Brand } from "@/components/app-shell";
import "@/pages/settings.css";
import { supabase } from "@/lib/supabase";
import { Link, useLocation, useSearch } from "wouter";
import { useAuth } from "@/hooks/use-auth";

export default function Auth() {
  const [, nav] = useLocation();
  const { user } = useAuth();
  useEffect(() => { if (user) nav("/"); }, [user, nav]);

  const search = useSearch();
  const [mode, setMode] = useState<"signin" | "signup">(
    () => (new URLSearchParams(search).get("mode") === "signup" ? "signup" : "signin"),
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMsg(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) setMsg({ type: "error", text: error.message });
      } else {
        const fn = cleanName(firstName);
        const { error } = await supabase.auth.signUp({
          email, password,
          ...(fn ? { options: { data: { first_name: fn } } } : {}),
        });
        if (error) setMsg({ type: "error", text: error.message });
        else setMsg({ type: "ok", text: "Check your email to confirm your account." });
      }
    } finally {
      setLoading(false);
    }
  }

  async function forgotPassword() {
    if (!email) { setMsg({ type: "error", text: "Enter your email first." }); return; }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset`,
    });
    setLoading(false);
    if (error) setMsg({ type: "error", text: error.message });
    else setMsg({ type: "ok", text: "Check your inbox for a link to reset your password." });
  }

  async function magicLink() {
    if (!email) { setMsg({ type: "error", text: "Enter your email first." }); return; }
    setLoading(true);
    const { error } = await supabase.auth.signInWithOtp({ email });
    setLoading(false);
    if (error) setMsg({ type: "error", text: error.message });
    else setMsg({ type: "ok", text: "Check your inbox for your sign-in link." });
  }

  async function signInWithGoogle() {
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
  }

  async function signInWithApple() {
    await supabase.auth.signInWithOAuth({
      provider: "apple",
      options: { redirectTo: window.location.origin },
    });
  }

  const signup = mode === "signup";
  const flip = () => { setMode(signup ? "signin" : "signup"); setMsg(null); };

  return (
    <main className="au">
      <Link href="/" className="au-brand"><Brand /></Link>
      <h1 className="au-title">{signup ? "Create your account" : "Sign in"}</h1>

      <div className="au-social">
        <button className="btn btn-lg" onClick={signInWithGoogle}>
          <svg aria-hidden width="18" height="18" viewBox="0 0 18 18">
              <path fill="#4285F4" d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844c-.209 1.125-.843 2.078-1.796 2.717v2.258h2.908c1.702-1.567 2.684-3.875 2.684-6.615z"/>
              <path fill="#34A853" d="M9 18c2.43 0 4.467-.806 5.956-2.184l-2.908-2.258c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z"/>
              <path fill="#FBBC05" d="M3.964 10.707A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.707V4.961H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.039l3.007-2.332z"/>
              <path fill="#EA4335" d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.961L3.964 7.293C4.672 5.163 6.656 3.58 9 3.58z"/>
            </svg>
          Google
        </button>
        <button className="btn btn-lg" onClick={signInWithApple}>
          <svg aria-hidden width="17" height="20" viewBox="0 0 814 1000" fill="currentColor">
              <path d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76 0-103.7 40.8-165.9 40.8s-105-57.8-155.5-127.4C46 790.8 0 663.2 0 541.8c0-207.5 135.4-317.3 270.1-317.3 69.8 0 127.9 45.6 172.1 45.6 42.4 0 109.2-48.7 188.3-48.7 30.1 0 108.2 2.6 168 97.6zm-234.5-172.7c31.7-38.7 54.3-92.4 54.3-146.1 0-7.1-.6-14.3-1.9-20.1-52 1.9-113.1 34.7-149.4 79.2-28.5 32.4-55.1 86.1-55.1 140.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 46.1 0 101.3-31.1 136.6-72.9z"/>
            </svg>
          Apple
        </button>
      </div>
      <p className="au-or">or use your email</p>

      <form onSubmit={submit}>
        {signup && (
          <label className="fld">
            <span>First name, if you like</span>
            <input type="text" value={firstName} onChange={e => setFirstName(e.target.value)} maxLength={30} autoComplete="given-name" />
          </label>
        )}
        <label className="fld">
          <span>Email</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label className="fld">
          <span>Password{signup && ", 6 characters or more"}</span>
          <input
            type="password" value={password} onChange={e => setPassword(e.target.value)}
            required minLength={6} autoComplete={signup ? "new-password" : "current-password"}
          />
        </label>

        {msg && <p className={`au-msg ${msg.type}`} role={msg.type === "error" ? "alert" : "status"}>{msg.text}</p>}

        <button type="submit" disabled={loading} className="btn btn-primary btn-lg">
          {loading ? "One moment" : signup ? "Create account" : "Sign in"}
        </button>
      </form>

      <div className="au-links">
        <button className="lnk" onClick={magicLink} disabled={loading}>Email me a sign-in link</button>
        {!signup && <button className="lnk" onClick={forgotPassword} disabled={loading}>Forgot password</button>}
      </div>

      <p className="au-flip">
        {signup ? "Already have an account?" : "New here?"}{" "}
        <button className="lnk" onClick={flip}>{signup ? "Sign in" : "Create an account"}</button>
      </p>
    </main>
  );
}
