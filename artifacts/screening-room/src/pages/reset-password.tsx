import { useState } from "react";
import { useLocation } from "wouter";
import { supabase } from "@/lib/supabase";
import { Brand } from "@/components/app-shell";
import "@/pages/settings.css";

export default function ResetPassword() {
  const [, nav] = useLocation();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) { setMsg({ type: "error", text: "Use at least 8 characters." }); return; }
    if (password !== confirm) { setMsg({ type: "error", text: "Passwords don't match." }); return; }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) { setMsg({ type: "error", text: error.message }); return; }
    setMsg({ type: "ok", text: "Password saved. Taking you to Today." });
    setTimeout(() => nav("/"), 1200);
  }

  return (
    <main className="au">
      <div className="au-brand"><Brand /></div>
      <h1 className="au-title">Set a new password</h1>
      <form onSubmit={submit}>
        <label className="fld">
          <span>New password, 8 characters or more</span>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        <label className="fld">
          <span>Same password again</span>
          <input type="password" value={confirm} onChange={e => setConfirm(e.target.value)} required minLength={8} autoComplete="new-password" />
        </label>
        {msg && <p className={`au-msg ${msg.type}`} role={msg.type === "error" ? "alert" : "status"}>{msg.text}</p>}
        <button type="submit" disabled={loading} className="btn btn-primary btn-lg">{loading ? "One moment" : "Save password"}</button>
      </form>
    </main>
  );
}
