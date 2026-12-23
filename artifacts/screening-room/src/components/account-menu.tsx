import { useState } from "react";
import { useLocation } from "wouter";
import { ChevronsUpDown } from "lucide-react";
import { useAccount } from "@/hooks/use-account";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

export function AccountMenu() {
  const [, nav] = useLocation();
  const { user, name, saveName, signOut } = useAccount();
  const [naming, setNaming] = useState(false);
  const [draft, setDraft] = useState("");
  const label = name || "Your account";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger className="acct" aria-label={`Account: ${label}`}>
          <span className="acct-initial" aria-hidden>{label[0].toUpperCase()}</span>
          <span className="acct-name">{label}</span>
          <ChevronsUpDown size={14} strokeWidth={1.5} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          {user?.email && <div className="acct-email">{user.email}</div>}
          <DropdownMenuItem onSelect={() => { setDraft(name || ""); setNaming(true); }}>Change your name</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => nav("/privacy")}>Privacy and terms</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void signOut()}>Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={naming} onOpenChange={setNaming}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>What should we call you?</DialogTitle>
            <DialogDescription>Shown in the app, and on your public profile if you turn that on.</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); setNaming(false); void saveName(draft); }}>
            <label className="fld">
              <span>First name</span>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={30} autoComplete="given-name" autoFocus />
            </label>
            <div className="dlg-foot">
              <button type="button" className="btn" onClick={() => setNaming(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary">Save</button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteAccount() {
  const { deleteAccount } = useAccount();
  return (
    <AlertDialog>
      <AlertDialogTrigger className="lnk">Delete account</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently removes your account, everything you've tracked and your day plans. It can't be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep my account</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive text-destructive-foreground" onClick={() => void deleteAccount()}>
            Delete account
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
