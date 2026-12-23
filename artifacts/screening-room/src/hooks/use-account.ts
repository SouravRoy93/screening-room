// The three things a member can do to their own account, in one place so the
// menu and the page footer behave the same.
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { forgetDays } from "@/lib/day-store";
import { cleanName, preferredName } from "@/lib/profile";

export function useAccount() {
  const { user, supabase: sb } = useAuth();
  const { toast } = useToast();
  const name = preferredName(user);

  async function saveName(draft: string) {
    const n = cleanName(draft);
    if (!n || n === name) return;
    const { error } = await sb.auth.updateUser({ data: { first_name: n } });
    if (error) toast({ title: "Couldn't save your name", description: error.message, variant: "destructive" });
    else toast({ title: "Name saved" });
  }

  async function deleteAccount() {
    const { error } = await sb.rpc("delete_my_account");
    if (error) { toast({ title: "Couldn't delete account", description: error.message, variant: "destructive" }); return; }
    if (user) forgetDays(user.id);
    await sb.auth.signOut();
  }

  return { user, name, saveName, deleteAccount, signOut: () => sb.auth.signOut() };
}
