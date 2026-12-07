import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ArrowRight, Download, FileText, Loader2, PartyPopper, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate, idr } from "@/lib/format";
import { resolveMockFileUrl } from "@/mocks/files";
import {
  getOffer,
  markOfferOpened,
  signOfferLetter,
  type OfferView,
} from "@/lib/api/recruitment-careers";
import {
  CareersCard,
  CareersError,
  CareersLoading,
  CareersShell,
  Done,
  FieldLabel,
  RoleHero,
} from "@/components/careers/layout";
import { SignaturePad } from "@/components/careers/signature-pad";

export const Route = createFileRoute("/careers/offer/$token")({
  head: () => ({ meta: [{ title: "Your offer, SBP Careers" }] }),
  component: Page,
});

function Page() {
  const { token } = Route.useParams();
  const data = useApi(() => getOffer(token), [token]);
  useEffect(() => {
    void markOfferOpened(token);
  }, [token]);
  const d = data.data;
  return (
    <CareersShell ctx={d ? { candidateId: d.candidateId, recruitmentId: d.recruitmentId } : null}>
      {data.error ? (
        <CareersError message={data.error.message} />
      ) : !d ? (
        <CareersLoading />
      ) : (
        <>
          <RoleHero
            eyebrow="Your offer from SBP Group"
            role={d.role}
            company={d.company}
            site={d.site}
          />
          {d.status === "signed" ? (
            <Done icon={<PartyPopper />} title={`Welcome to SBP Group, ${d.firstName}`}>
              <p>
                You signed your offer on {fmtDate(d.offer.signedAt)}. Your first day is{" "}
                {fmtDate(d.offer.startDate)} at {d.site}.
              </p>
              <p>
                Next, fill in the onboarding form so HR can set up your employee profile, payroll
                and BPJS.
              </p>
              {d.onboardingToken ? (
                <Button asChild>
                  <Link to="/careers/onboarding/$token" params={{ token: d.onboardingToken }}>
                    Fill in the onboarding form <ArrowRight />
                  </Link>
                </Button>
              ) : (
                <p className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Sending your onboarding
                  form…
                </p>
              )}
              <LetterLink path={d.letterPath} label="Download your signed offer letter" />
            </Done>
          ) : d.status === "closed" ? (
            <CareersError message="This offer is no longer open. Contact SBP Group HR if you have questions." />
          ) : (
            <OfferBody d={d} token={token} />
          )}
        </>
      )}
    </CareersShell>
  );
}

function useLetterUrl(path: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setUrl(null);
    void resolveMockFileUrl(path).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [path]);
  return url;
}

function LetterLink({ path, label }: { path: string; label: string }) {
  const url = useLetterUrl(path);
  return (
    <a
      href={url ?? undefined}
      download="SBP_offer_letter.pdf"
      className="inline-flex items-center justify-center gap-1.5 text-sm font-medium text-primary hover:underline"
    >
      <Download className="h-4 w-4" /> {label}
    </a>
  );
}

function OfferBody({ d, token }: { d: OfferView; token: string }) {
  const o = d.offer;
  const url = useLetterUrl(d.letterPath);
  const [name, setName] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sign = useMutation(signOfferLetter);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!agree) return setError("Tick the box to confirm you accept the offer.");
    try {
      await sign.run(token, { name, imageUrl: signature });
      toast.success("Offer signed");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const terms: [string, string][] = [
    ["Basic salary", `${idr(o.salary)} a month`],
    [
      "Employment",
      `${o.employmentType}${o.contractMonths ? `, ${o.contractMonths} months` : ""}${o.probationMonths ? `, ${o.probationMonths}-month probation` : ""}`,
    ],
    ["Start date", fmtDate(o.startDate)],
    ["Work location", d.siteAddress || d.site],
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground/85">
        Congratulations, {d.firstName}. We're happy to offer you the {d.role} role. Read the letter,
        then sign below to accept it.
      </p>
      <CareersCard title="Main terms">
        <dl className="divide-y text-sm">
          {terms.map(([k, v]) => (
            <div
              key={k}
              className="flex flex-col gap-0.5 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:justify-between sm:gap-4"
            >
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium sm:text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </CareersCard>
      <CareersCard title="Offer letter">
        {url ? (
          <iframe
            title="Offer letter"
            src={url}
            className="hidden h-[520px] w-full rounded-xl border bg-muted sm:block"
          />
        ) : (
          <div className="hidden h-40 items-center justify-center text-sm text-muted-foreground sm:flex">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading the letter
          </div>
        )}
        <a
          href={url ?? undefined}
          target="_blank"
          rel="noreferrer"
          className="mt-3 flex items-center gap-3 rounded-xl border bg-muted/30 p-3 text-sm hover:border-primary/40"
        >
          <FileText className="h-8 w-8 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Offer letter, {d.role}</span>
            <span className="block text-xs text-muted-foreground">PDF from {d.company}</span>
          </span>
          <span className="text-xs font-medium text-primary">Open</span>
        </a>
      </CareersCard>
      <form onSubmit={submit} noValidate>
        <CareersCard
          title="Sign and accept"
          description="Your electronic signature is as binding as a handwritten one."
        >
          <div className="space-y-4">
            <div>
              <FieldLabel htmlFor="sign-name" required help={`Type it exactly as: ${d.name}`}>
                Full name
              </FieldLabel>
              <Input
                id="sign-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                className="h-11"
              />
            </div>
            <div>
              <FieldLabel required>Signature</FieldLabel>
              <SignaturePad onChange={setSignature} />
            </div>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
                checked={agree}
                onChange={(e) => setAgree(e.target.checked)}
              />
              <span>
                I have read the offer letter and accept the position of {d.role} at {d.company}.
              </span>
            </label>
            {error ? (
              <p
                role="alert"
                className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger"
              >
                {error}
              </p>
            ) : null}
            <Button
              type="submit"
              size="lg"
              className="h-12 w-full text-base"
              disabled={sign.pending}
            >
              {sign.pending ? <Loader2 className="animate-spin" /> : <PenLine />} Accept and sign
              offer
            </Button>
          </div>
        </CareersCard>
      </form>
    </div>
  );
}
