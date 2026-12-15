import { useEffect, useState } from "react";
import { toast } from "sonner";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Download, FileText, Loader2, PartyPopper, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApi, useMutation } from "@/lib/use-api";
import { fmtDate, idr } from "@/lib/format";
import { resolveMockFileUrl } from "@/mocks/files";
import {
  getOffer,
  markOfferOpened,
  uploadSignedOffer,
  type OfferView,
} from "@/lib/api/recruitment-careers";
import { UploadBox, type Uploaded } from "@/components/careers/upload";
import {
  CareersCard,
  CareersError,
  CareersLoading,
  CareersShell,
  Done,
  RoleHero,
} from "@/components/careers/layout";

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
                You sent your signed offer on {fmtDate(d.offer.signedAt)}. Your first day is{" "}
                {fmtDate(d.offer.startDate)} at {d.site}.
              </p>
              <p>
                Next, fill in the employee data form. Most of it is already filled in from your
                application, so it only takes a few minutes.
              </p>
              {d.onboardingToken ? (
                <Button asChild>
                  <Link to="/careers/onboarding/$token" params={{ token: d.onboardingToken }}>
                    Fill in the employee data form <ArrowRight />
                  </Link>
                </Button>
              ) : (
                <p className="flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" /> Sending your employee
                  data form…
                </p>
              )}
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
  const [file, setFile] = useState<Uploaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const send = useMutation(uploadSignedOffer);
  const submit = async () => {
    setError(null);
    if (!file) return setError("Upload a scan or photo of the signed letter.");
    try {
      await send.run(token, { fileName: file.name, bytes: file.size, url: file.url });
      toast.success("Signed offer sent");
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
        sign it, then upload the signed copy below to accept.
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
        <LetterLink path={d.letterPath} label="Download the offer letter" />
      </CareersCard>
      <CareersCard
        title="Sign and send it back"
        description="Sign the letter on paper, then upload a scan or a clear photo of it."
      >
        <ol className="mb-4 space-y-2.5 text-sm">
          {[
            "Download and print the offer letter.",
            "Sign it on the last page.",
            "Upload a scan or a clear photo of every page here.",
          ].map((step, i) => (
            <li key={step} className="flex gap-3">
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-magenta-soft text-xs font-semibold text-primary">
                {i + 1}
              </span>
              <span className="pt-0.5">{step}</span>
            </li>
          ))}
        </ol>
        <UploadBox
          id="signed-offer"
          value={file}
          onChange={setFile}
          accept="image/*,.pdf"
          image
          hint="PDF or photo, up to 10 MB"
        />
        {error ? (
          <p
            role="alert"
            className="mt-3 rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            {error}
          </p>
        ) : null}
        <Button
          size="lg"
          className="mt-4 h-12 w-full text-base"
          disabled={send.pending}
          onClick={submit}
        >
          {send.pending ? <Loader2 className="animate-spin" /> : <Send />} Accept and send signed
          offer
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Please send it within 7 days. Next, you'll fill in the employee data form.
        </p>
      </CareersCard>
    </div>
  );
}
