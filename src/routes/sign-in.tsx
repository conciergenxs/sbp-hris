import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/session";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { resetSync } from "@/lib/sync";

export const Route = createFileRoute("/sign-in")({
  component: SignIn,
});

const LAST_EMAIL_KEY = "sbp.lastEmail";

function SignIn() {
  const { session, ready, signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("rina.kartika@sbpgroup.id");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const last = localStorage.getItem(LAST_EMAIL_KEY);
      if (last) setEmail(last);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (ready && session) navigate({ to: "/", replace: true });
  }, [ready, session, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await signIn(email, password);
      try {
        if (remember) localStorage.setItem(LAST_EMAIL_KEY, email);
      } catch {
        /* ignore */
      }
      // Signing in starts a fresh demo in every open tab.
      if (resetSync()) window.location.replace("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-card lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-sidebar lg:block">
        <div
          aria-hidden
          className="absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full opacity-60 blur-3xl"
          style={{ background: "radial-gradient(circle, #ec008b 0%, transparent 65%)" }}
        />
        <div
          aria-hidden
          className="absolute -bottom-48 right-[-8rem] h-[30rem] w-[30rem] rounded-full opacity-50 blur-3xl"
          style={{ background: "radial-gradient(circle, #f3b719 0%, transparent 65%)" }}
        />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-3">
            <img src="/brand/sbp-mark.png" alt="" className="h-10 w-10" />
            <span className="text-lg font-bold tracking-[-0.01em]">SBP People</span>
          </div>
          <div className="max-w-md">
            <img
              src="/brand/sbp-mark.png"
              alt=""
              className="mb-10 h-40 w-40 drop-shadow-[0_20px_40px_rgba(236,0,139,0.35)]"
            />
            <h1 className="text-[2.6rem] font-bold leading-[1.08] tracking-[-0.03em]">
              Every Gamechanger, one place.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-sidebar-muted">
              People data, attendance, payroll and hiring for every company in SBP Group, from
              Asemka to Laksana.
            </p>
          </div>
          <p className="text-xs text-sidebar-muted">
            © {new Date().getFullYear()} PT Sumber Bintang Perkasa
          </p>
        </div>
      </aside>

      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <img src="/brand/sbp-mark.png" alt="" className="h-9 w-9" />
            <span className="text-lg font-bold">SBP People</span>
          </div>
          <h2 className="text-2xl font-bold tracking-[-0.02em]">Sign In</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">Use your SBP Group work email.</p>

          <form onSubmit={submit} className="mt-8 space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="email">Work email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-11"
                required
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <button
                  type="button"
                  className="cursor-pointer text-xs font-medium text-primary hover:underline"
                  onClick={() =>
                    toast.success("Reset link sent", {
                      description: `Check ${email || "your inbox"} for a link to set a new password.`,
                    })
                  }
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={show ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer rounded p-1.5 text-muted-foreground hover:text-foreground"
                  aria-label={show ? "Hide password" : "Show password"}
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-muted-foreground">
              <Checkbox checked={remember} onCheckedChange={(v) => setRemember(Boolean(v))} />
              Remember My Email on This Device
            </label>
            {error ? (
              <p className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>
            ) : null}
            <Button type="submit" className="h-11 w-full text-[1.0625rem]" disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : null}
              Sign in
            </Button>
          </form>

          <p className="mt-10 text-xs leading-relaxed text-muted-foreground">
            Having trouble signing in? Contact Human Capital at the Head Office, or email{" "}
            <span className="font-medium text-foreground">hc@sbpgroup.id</span>.
          </p>
        </div>
      </main>
    </div>
  );
}
