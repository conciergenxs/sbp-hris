/**
 * The onboarding to-do list for a new hire, built from what is already known
 * so nothing reads out of place. Recruitment hires and people added by hand
 * share it; only where the data came from differs.
 *
 * - Steps already done are on the list and ticked off (the signed offer or
 *   agreement, the data form, the documents on file, the ESS invitation).
 * - What's left follows from the data: BPJS reads "move" when there is a
 *   number and "register" when there isn't, with who is covered; documents
 *   still missing become one HR task.
 * - Assets and orientation come from the site's template; probation goals
 *   only when there is a probation.
 * - No attendance enrolment: they sign in to the app and clock in with a selfie.
 */
import { newId } from "@/mocks/runtime";
import { addDays, parseYmd, ymd } from "@/mocks/dates";
import type { Employee } from "@/mocks/data/employees";
import type { ChecklistTask } from "@/mocks/employees/store";

export interface HireTaskInput {
  source: "recruitment" | "manual";
  /** Files on record: the offer letter or agreement, KTP, KK, NPWP, diploma. */
  documents: { name: string; at: string }[];
  /** Recruitment only: when the employee data form came in. */
  formSubmittedAt?: string | null;
  /** When the ESS invitation went out, or null if it hasn't yet. */
  invitedAt: string | null;
  married: boolean;
  children: number;
  bpjsKetenagakerjaan: string;
  bpjsKesehatan: string;
}

const list = (xs: string[]) =>
  xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : (xs[0] ?? "");

/** The HR task to send the invitation, ticked off when HR sends it later. */
export const ESS_INVITE_TASK = "Email the ESS invitation to";

export function hireTasks(
  e: Employee,
  template: ChecklistTask[],
  input: HireTaskInput,
): ChecklistTask[] {
  const now = new Date().toISOString();
  const hrId = template.find((t) => t.category === "BPJS")?.assigneeId ?? e.id;
  const join = e.joinDate;
  const plus = (n: number) => ymd(addDays(parseYmd(join), n));
  const doc = (re: RegExp) => input.documents.find((d) => re.test(d.name));
  const task = (
    title: string,
    category: string,
    assigneeId: string,
    doneAt: string | null,
    dueDate = join,
  ): ChecklistTask => ({
    id: newId("tsk"),
    title,
    category,
    assigneeId,
    dueDate,
    status: doneAt ? "Done" : "To do",
    doneAt,
  });

  const kids = Math.min(3, input.children);
  const covered = list([
    e.firstName,
    ...(input.married ? ["spouse"] : []),
    ...(kids ? [`${kids} ${kids === 1 ? "child" : "children"}`] : []),
  ]);
  const ktp = doc(/\bKTP\b/);
  const kk = doc(/\bKK\b/);
  const npwp = doc(/NPWP/);
  const diploma = doc(/diploma|ijazah/i);
  const out: ChecklistTask[] = [];

  if (input.source === "recruitment") {
    const offer = doc(/offer/i);
    const at = ktp?.at ?? input.formSubmittedAt ?? now;
    out.push(
      task("Sign the offer letter", "Documents", e.id, offer?.at ?? now),
      task("Fill in the employee data form", "Documents", e.id, input.formSubmittedAt ?? now),
      task(npwp ? "Upload KTP, KK and NPWP" : "Upload KTP and KK", "Documents", e.id, at),
      diploma
        ? task("Upload the diploma (ijazah)", "Documents", e.id, diploma.at)
        : task("Collect a copy of the diploma (ijazah)", "Documents", hrId, null, plus(3)),
    );
  } else {
    // Added by hand: HR typed the data in, so there is no form; files HR
    // uploaded are ticked off and the rest is one task to collect.
    const contract = e.status === "Permanent" || e.status === "Probation" ? "PKWTT" : "PKWT";
    const agreement = doc(/agreement|PKWT/i);
    out.push(
      task(
        `Upload the signed employment agreement (${contract})`,
        "Documents",
        hrId,
        agreement?.at ?? null,
      ),
    );
    // ID copies: what's on file is ticked off, what's missing is left for HR.
    const ids: [string, { at: string } | undefined][] = [
      ["KTP", ktp],
      ["KK", kk],
    ];
    if (e.npwp || npwp) ids.push(["NPWP", npwp]);
    const have = ids.filter(([, d]) => d);
    const missing = ids.filter(([, d]) => !d);
    if (have.length)
      out.push(
        task(
          `Collect copies of ${list(have.map(([n]) => n))}`,
          "Documents",
          hrId,
          have.map(([, d]) => d!.at).sort()[0]!,
        ),
      );
    if (missing.length)
      out.push(
        task(
          `Collect copies of ${list(missing.map(([n]) => n))}`,
          "Documents",
          hrId,
          null,
          plus(3),
        ),
      );
    out.push(
      task(
        "Collect a copy of the diploma (ijazah)",
        "Documents",
        hrId,
        diploma?.at ?? null,
        plus(3),
      ),
    );
  }

  out.push(
    task(
      input.bpjsKetenagakerjaan
        ? `Move BPJS Ketenagakerjaan ${input.bpjsKetenagakerjaan} to the company`
        : "Register BPJS Ketenagakerjaan (no number yet)",
      "BPJS",
      hrId,
      null,
      plus(7),
    ),
    task(
      input.bpjsKesehatan
        ? `Move BPJS Kesehatan ${input.bpjsKesehatan} to the company, for ${covered}`
        : `Register BPJS Kesehatan for ${covered}`,
      "BPJS",
      hrId,
      null,
      plus(7),
    ),
    // The account exists from the moment the profile does; they only set a password.
    input.invitedAt
      ? task(
          `Create the ESS account and email the invitation to ${e.personalEmail ?? e.email}`,
          "Accounts",
          hrId,
          input.invitedAt,
        )
      : task(`${ESS_INVITE_TASK} ${e.personalEmail ?? e.email}`, "Accounts", hrId, null, plus(-1)),
    task("Set a password and sign in to the ESS app", "Accounts", e.id, null),
  );

  for (const t of template) {
    if (t.category !== "Assets" && t.category !== "Orientation") continue;
    if (t.title === "Set probation goals" && e.status !== "Probation") continue;
    out.push(t);
  }
  return out;
}
