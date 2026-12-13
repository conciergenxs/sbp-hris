import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import {
  Camera,
  Check,
  Clock3,
  LocateFixed,
  MapPin,
  NotebookPen,
  ShieldCheck,
  Timer,
  X,
} from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useAppNow } from "@/lib/app/clock";
import { useMe } from "@/lib/app/session";
import { photoOf } from "@/lib/api/app";
import {
  clockPrecheck,
  locateMe,
  type ClockOutOvertime,
  type Precheck,
} from "@/lib/api/app-attendance";
import { previewOvertime } from "@/lib/api/app-requests";
import type { GeoFix } from "@/mocks/time/geo";
import {
  AttachField,
  BottomSheet,
  IconButton,
  PillButton,
  TextAreaField,
  haptic,
  useGoBack,
  useStatusBar,
  type Attachment,
} from "@/components/mobile";
import { ClockInIcon, ClockOutIcon } from "@/components/mobile/attendance-block";
import { ClockErrorSheet, type FlowError } from "@/components/mobile/attendance/error-sheet";
import { startFlow, updateFlow } from "@/components/mobile/attendance/flow";
import { usePunchSubmit } from "@/components/mobile/attendance/submit";
import { SiteMap } from "@/components/geo/site-map";
import { Note } from "@/components/mobile/requests";
import "@/components/mobile/attendance/attendance.css";

/**
 * T2 Location (Talenta's Live Attendance): a map with the site's attendance
 * circle and where the phone is, a note and an optional selfie, then the
 * clock-in button. The punch is sent straight from here to the result. Outside
 * the circle the punch still goes through, with a note, and HR reviews it.
 *
 * The demo has no GPS at the site, so the phone is placed just inside it a
 * moment after the screen opens. `?luar=1` places it a couple of kilometres
 * away instead, to show the outside-the-area path.
 */
export const Route = createFileRoute("/app/kehadiran/lokasi")({
  // `out=1`: "Clock out anyway" from the home screen, before any clock-in.
  validateSearch: (s: Record<string, unknown>): { out?: boolean; luar?: boolean } => {
    const yes = (v: unknown) => v === true || v === "1" || v === 1;
    return {
      ...(yes(s.out) ? { out: true } : {}),
      ...(yes(s.luar) ? { luar: true } : {}),
    };
  },
  component: Lokasi,
});

function Lokasi() {
  useStatusBar("dark");
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const now = useAppNow();
  const { out: forceOut = false, luar = false } = Route.useSearch();
  const navigate = useNavigate();
  const goBack = useGoBack("/app/kehadiran");

  const [pre, setPre] = useState<Precheck | null>(null);
  const [early, setEarly] = useState(false);
  const [error, setError] = useState<{ code: FlowError; vars: Record<string, string> } | null>(
    null,
  );
  const [fix, setFix] = useState<GeoFix | null>(null);
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    let live = true;
    void clockPrecheck(me.id, forceOut).then((p) => {
      if (!live) return;
      setPre(p);
      if (!p.ok) setError({ code: p.error, vars: p.vars });
      // Already confirmed on the home screen: no second "leaving early" sheet.
      else if (p.kind === "out" && p.earlyMinutes > 0 && !forceOut) setEarly(true);
    });
    return () => {
      live = false;
    };
  }, [me.id, forceOut]);

  const locate = useCallback(() => {
    setLocating(true);
    void locateMe(me.id, luar)
      .then((g) => {
        setFix(g);
        haptic(g.inside ? "success" : "error");
      })
      .catch(() => setError({ code: "noLocation", vars: {} }))
      .finally(() => setLocating(false));
  }, [me.id, luar]);

  useEffect(() => {
    if (pre?.ok) locate();
  }, [pre, locate]);

  // The note sheet either just saves, or (sliding outside the area without
  // one) saves and sends.
  const [noteSheet, setNoteSheet] = useState<null | "edit" | "send">(null);
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const submit = usePunchSubmit();
  const selfieRequired = pre?.ok ? pre.selfieRequired : false;

  // Past the shift end: ask once whether this clock-out also claims overtime.
  const [plainOut, setPlainOut] = useState(false);
  const [otAsk, setOtAsk] = useState<null | "send" | "selfie">(null);
  const askOvertime = (then: "send" | "selfie") => {
    if (pre?.ok && pre.overtimeFrom && !plainOut) {
      haptic();
      setOtAsk(then);
      return true;
    }
    return false;
  };

  const openNote = (mode: "edit" | "send") => {
    setDraft(note);
    setNoteSheet(mode);
  };

  /** To the camera: required by Mobile set up, or the employee chose to add one. */
  const toSelfie = (overtime: ClockOutOvertime | null = null) => {
    if (!pre?.ok || !fix) return false;
    haptic();
    startFlow(pre.kind, pre.site, fix);
    updateFlow({ note, overtime });
    navigate({ to: "/app/kehadiran/selfie", replace: true });
  };

  /** Without a selfie (optional, as in Talenta): straight to the result. */
  const sendNow = (withNote = note, overtime: ClockOutOvertime | null = null) => {
    if (!pre?.ok || !fix) return false;
    if (!fix.inside && !withNote.trim()) {
      openNote("send");
      return false;
    }
    startFlow(pre.kind, pre.site, fix);
    updateFlow({ note: withNote, overtime });
    void submit.send();
  };

  const site = pre?.ok ? pre.site : null;
  const kind = pre?.ok ? pre.kind : "in";
  const ready = !!fix && !locating && !!pre?.ok && !early;
  const outside = !!fix && !fix.inside && !locating;
  const noteNeeded = outside && !note.trim();

  // Against the shift: late on the way in, early on the way out.
  let timing: { tone: "ok" | "warn"; text: string } | null = null;
  if (pre?.ok) {
    if (pre.kind === "in") {
      const [h, m] = pre.card.shift.start.split(":").map(Number);
      const late = now.getHours() * 60 + now.getMinutes() - (h! * 60 + m!);
      timing =
        late > pre.graceIn
          ? { tone: "warn", text: t("loc.lateBy", { dur: f.duration(late) }) }
          : { tone: "ok", text: t("loc.onTime") };
    } else {
      timing =
        pre.earlyMinutes > 0
          ? { tone: "warn", text: t("loc.earlyBy", { dur: f.duration(pre.earlyMinutes) }) }
          : { tone: "ok", text: t("loc.onSchedule") };
    }
  }

  return (
    <div className="absolute inset-0 overflow-hidden bg-[#ecebe6]">
      {site && (
        <SiteMap
          className="absolute inset-0"
          site={site}
          siteLabel={site.name}
          fit
          zoom={18}
          insetTop={110}
          insetBottom={420}
          padding={32}
          label={t("screen.kehadiran.lokasi")}
          pins={
            fix
              ? [
                  {
                    id: "me",
                    kind: "me",
                    lat: fix.lat,
                    lng: fix.lng,
                    accuracy: fix.accuracy,
                    photo: photoOf(me),
                  },
                ]
              : []
          }
        />
      )}
      {/* Keeps the status bar and buttons readable over the tiles. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[calc(var(--app-sat)+110px)] bg-gradient-to-b from-white/90 via-white/50 to-transparent"
      />

      {/* Top bar */}
      <div className="absolute inset-x-0 top-0 z-20 pt-[var(--app-sat)]">
        <div className="flex h-[60px] items-center gap-2 px-4">
          <IconButton icon={X} label={t("common.cancel")} onClick={goBack} />
          <div className="min-w-0 flex-1 text-center">
            <h1 className="truncate text-[17px] leading-[22px] font-bold tracking-[-0.015em] text-app-ink">
              {t(kind === "out" ? "loc.titleOut" : "loc.titleIn")}
            </h1>
            <p className="truncate text-[13px] leading-[18px] text-app-ink-2">
              {f.weekdayDate(now)}
            </p>
          </div>
          <IconButton
            icon={LocateFixed}
            label={t("loc.refresh")}
            disabled={!site || locating}
            onClick={() => {
              haptic();
              locate();
            }}
          />
        </div>
      </div>

      {/* Bottom panel */}
      <div className="absolute inset-x-2 bottom-2 z-20 animate-app-rise rounded-[34px] bg-app-surface p-5 pb-[calc(max(var(--app-sab)_-_8px,0px)_+_16px)] shadow-[0_-10px_40px_-18px_rgb(42_13_39/0.45)]">
        {/* The clock, ticking. */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-baseline text-[44px] leading-[48px] font-[750] tracking-[-0.045em] text-app-ink tabular-nums">
              {f.time(now)}
              <span className="ml-1 text-[20px] font-semibold tracking-[-0.02em] text-app-ink-3">
                {String(now.getSeconds()).padStart(2, "0")}
              </span>
            </p>
            {pre?.ok && (
              <p className="mt-0.5 text-[14px] text-app-ink-2 tabular-nums">
                {t("loc.shift", { start: pre.card.shift.start, end: pre.card.shift.end })}
              </p>
            )}
          </div>
          {timing && (
            <span
              className={cn(
                "mt-1.5 flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold",
                timing.tone === "ok"
                  ? "bg-[#e2f4ec] text-[#12805c]"
                  : "bg-[#fef4d6] text-[#a35f00]",
              )}
            >
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  timing.tone === "ok" ? "bg-[#12a06e]" : "bg-app-amber",
                )}
              />
              {timing.text}
            </span>
          )}
        </div>

        {/* Where I am against the site. */}
        <div className="mt-4 flex items-center gap-3.5 rounded-[22px] bg-app-sunken p-3.5">
          <span className="relative flex h-11 w-11 shrink-0 items-center justify-center">
            {fix && !locating && (
              <span
                aria-hidden
                className={cn(
                  "att-ping absolute h-3 w-3 rounded-full",
                  fix.inside ? "bg-[#12a06e]" : "bg-app-amber",
                )}
              />
            )}
            <span
              className={cn(
                "relative flex h-11 w-11 items-center justify-center rounded-[14px]",
                !fix || locating
                  ? "bg-app-surface text-app-ink-3"
                  : fix.inside
                    ? "bg-[#e2f4ec] text-[#12805c]"
                    : "bg-[#fef4d6] text-[#a35f00]",
              )}
            >
              <MapPin size={21} strokeWidth={2.2} className={cn(locating && "animate-pulse")} />
            </span>
          </span>
          <div className="min-w-0 flex-1">
            {!fix || locating ? (
              <>
                <p className="text-[15px] leading-5 font-semibold text-app-ink">
                  {t("loc.locating")}
                </p>
                <span className="mt-2 block h-3 w-40 animate-pulse rounded-full bg-app-line" />
              </>
            ) : (
              <>
                <p
                  className={cn(
                    "text-[13px] leading-[18px] font-semibold",
                    fix.inside ? "text-[#12805c]" : "text-[#a35f00]",
                  )}
                >
                  {t(fix.inside ? "loc.inside" : "loc.outside")}
                </p>
                <p className="mt-0.5 truncate text-[16px] leading-[22px] font-bold text-app-ink">
                  {fix.inside ? site?.name : fix.address}
                </p>
                <p className="mt-0.5 truncate text-[13px] leading-[18px] text-app-ink-2 tabular-nums">
                  {t("loc.distance", { d: f.distance(fix.distance), site: site?.name ?? "" })}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Note and selfie: real buttons, not links. */}
        <div className={cn("mt-2.5 grid gap-2.5", !selfieRequired && "grid-cols-2")}>
          <ActionTile
            icon={NotebookPen}
            title={t("loc.note")}
            sub={note.trim() ? note.trim() : noteNeeded ? t("loc.noteNeeded") : t("loc.optional")}
            state={note.trim() ? "done" : noteNeeded ? "needed" : "idle"}
            disabled={!pre?.ok || submit.sending}
            onClick={() => openNote("edit")}
          />
          {!selfieRequired && (
            <ActionTile
              icon={Camera}
              title={t("loc.selfie")}
              sub={t("loc.optional")}
              state="idle"
              disabled={!ready || submit.sending}
              onClick={() => askOvertime("selfie") || toSelfie()}
            />
          )}
        </div>

        <PillButton
          block
          className="mt-4"
          disabled={!ready}
          loading={submit.sending}
          icon={selfieRequired ? Camera : kind === "in" ? ClockInIcon : ClockOutIcon}
          onClick={() =>
            askOvertime(selfieRequired ? "selfie" : "send") ||
            (selfieRequired ? toSelfie() : sendNow())
          }
        >
          {!ready
            ? t("loc.waiting")
            : selfieRequired
              ? t("loc.next")
              : t(kind === "in" ? "loc.clockInNow" : "loc.clockOutNow")}
        </PillButton>
      </div>

      <BottomSheet
        open={noteSheet !== null}
        onOpenChange={(o) => !o && setNoteSheet(null)}
        title={t("selfie.noteTitle")}
        description={outside ? t("loc.outsideLine") : undefined}
        footer={
          <PillButton
            block
            disabled={outside && !draft.trim()}
            onClick={() => {
              const mode = noteSheet;
              setNote(draft);
              setNoteSheet(null);
              if (mode === "send") sendNow(draft);
            }}
          >
            {noteSheet === "send"
              ? t(kind === "in" ? "loc.clockInNow" : "loc.clockOutNow")
              : t("selfie.noteSave")}
          </PillButton>
        }
      >
        <TextAreaField
          value={draft}
          onChange={(e) => setDraft(e.target.value.slice(0, 200))}
          placeholder={t("selfie.notePlaceholder")}
          maxLength={200}
        />
      </BottomSheet>

      {pre?.ok && pre.overtimeFrom && (
        <OvertimeSheet
          open={otAsk !== null}
          date={pre.card.date}
          from={pre.overtimeFrom}
          now={now}
          onOpenChange={(o) => !o && setOtAsk(null)}
          selfieNext={otAsk === "selfie"}
          sending={submit.sending}
          onPlain={() => {
            const then = otAsk;
            setOtAsk(null);
            setPlainOut(true);
            if (then === "selfie") toSelfie();
            else sendNow();
          }}
          onClaim={(overtime) => {
            const then = otAsk;
            // Outside the area a note is required: the overtime reason says why.
            const withNote = note.trim() ? note : overtime.reason;
            if (then === "selfie") {
              setOtAsk(null);
              setNote(withNote);
              toSelfie(overtime);
            } else sendNow(withNote, overtime);
          }}
        />
      )}

      {pre?.ok && pre.kind === "out" && (
        <BottomSheet
          open={early}
          onOpenChange={(o) => !o && goBack()}
          icon={Clock3}
          tone="amber"
          title={t("loc.earlyTitle", { dur: f.duration(pre.earlyMinutes) })}
          description={t("loc.earlyLine", { end: pre.card.shift.end })}
          footer={
            <div className="flex flex-col gap-2">
              <PillButton
                block
                onClick={() => {
                  haptic();
                  setEarly(false);
                }}
              >
                {t("loc.earlyYes")}
              </PillButton>
              <PillButton block variant="secondary" onClick={goBack}>
                {t("common.cancel")}
              </PillButton>
            </div>
          }
        />
      )}

      <ClockErrorSheet
        error={error?.code ?? null}
        vars={error?.vars}
        onRetry={() => {
          setError(null);
          locate();
        }}
        onClose={() => {
          const code = error?.code;
          setError(null);
          if (code !== "noLocation") goBack();
        }}
      />
      {/* Sending failed: try again from here, or leave. */}
      <ClockErrorSheet
        error={submit.error}
        onRetry={() => {
          submit.clearError();
        }}
        onClose={() => {
          submit.clearError();
          navigate({ to: "/app/kehadiran", replace: true });
        }}
      />
    </div>
  );
}

/**
 * Past the shift end, on the clock-out: claim the extra time as overtime or
 * just clock out. Claiming stays in this sheet: the time and the estimate
 * are known, the employee adds the reason (and an attachment), and the
 * clock-out and the claim go together.
 */
function OvertimeSheet({
  open,
  date,
  from,
  now,
  selfieNext,
  sending,
  onOpenChange,
  onPlain,
  onClaim,
}: {
  open: boolean;
  date: string;
  from: string;
  now: Date;
  selfieNext: boolean;
  sending: boolean;
  onOpenChange: (o: boolean) => void;
  onPlain: () => void;
  onClaim: (overtime: ClockOutOvertime) => void;
}) {
  const { t } = useT();
  const f = useFmt();
  const me = useMe();
  const [step, setStep] = useState<"ask" | "claim">("ask");
  const [reason, setReason] = useState("");
  const [files, setFiles] = useState<Attachment[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setStep("ask");
      setError(null);
    }
  }
  const to = f.time(now);
  const p = previewOvertime(me.id, date, from, to, 0);
  const minutes = p?.minutes ?? 0;
  const pay = f.money(p?.calc.total ?? 0);

  const claim = () => {
    if (!reason.trim()) {
      setError(t("req.err.reason"));
      return;
    }
    onClaim({
      startTime: from,
      breakMinutes: 0,
      reason: reason.trim(),
      attachmentName: files[0]?.name ?? null,
    });
  };

  if (step === "claim")
    return (
      <BottomSheet
        open={open}
        onOpenChange={onOpenChange}
        title={t("clockOt.claimTitle", { dur: f.duration(minutes) })}
        description={`${from} – ${to} · ${t("clockOt.est", { pay })}`}
        footer={
          <div className="flex flex-col gap-2.5">
            <PillButton
              block
              icon={selfieNext ? Camera : ClockOutIcon}
              loading={sending}
              onClick={claim}
            >
              {selfieNext ? t("loc.next") : t("clockOt.submit")}
            </PillButton>
            <PillButton block variant="outline" onClick={() => setStep("ask")}>
              {t("common.back")}
            </PillButton>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <TextAreaField
            label={t("req.reason")}
            placeholder={t("clockOt.reasonPh")}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value.slice(0, 200));
              if (error) setError(null);
            }}
            maxLength={200}
            error={error}
          />
          <AttachField
            label={t("req.attachment")}
            optional
            value={files}
            onChange={setFiles}
            max={1}
          />
        </div>
      </BottomSheet>
    );

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      art="overtime"
      title={t("clockOt.title", { dur: f.duration(minutes) })}
      description={t("clockOt.line")}
      footer={
        <div className="flex flex-col gap-2.5">
          <PillButton block icon={Timer} onClick={() => setStep("claim")}>
            {t("clockOt.with")}
          </PillButton>
          <PillButton block variant="outline" onClick={onPlain}>
            {t("clockOt.without")}
          </PillButton>
        </div>
      }
    >
      <div className="mt-1 grid grid-cols-2 rounded-[20px] bg-app-sunken py-3.5">
        <div className="px-4">
          <p className="text-[13px] text-app-ink-2">{t("clockOt.time")}</p>
          <p className="mt-0.5 text-[17px] font-bold text-app-ink tabular-nums">
            {from} – {to}
          </p>
        </div>
        <div className="border-l border-app-line px-4">
          <p className="text-[13px] text-app-ink-2">{t("clockOt.pay")}</p>
          <p className="mt-0.5 text-[17px] font-bold text-app-ink tabular-nums">{pay}</p>
        </div>
      </div>
      <Note icon={ShieldCheck} tone="info" className="mt-3">
        {t("clockOt.approval")}
      </Note>
    </BottomSheet>
  );
}

function ActionTile({
  icon: Icon,
  title,
  sub,
  state,
  disabled,
  onClick,
}: {
  icon: typeof Camera;
  title: string;
  sub: string;
  state: "idle" | "done" | "needed";
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "app-press flex min-h-[64px] min-w-0 items-center gap-3 rounded-[18px] px-3 py-2.5 text-left outline-none disabled:opacity-50",
        state === "needed" ? "bg-[#fef4d6] ring-1 ring-app-amber/60 ring-inset" : "bg-app-sunken",
      )}
    >
      <span
        className={cn(
          "relative flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px]",
          state === "needed" ? "bg-white text-[#a35f00]" : "bg-app-surface text-app-magenta",
        )}
      >
        <Icon size={19} strokeWidth={2.2} />
        {state === "done" && (
          <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#12a06e] text-white ring-2 ring-app-sunken">
            <Check size={10} strokeWidth={3.4} />
          </span>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] leading-5 font-semibold text-app-ink">
          {title}
        </span>
        <span
          className={cn(
            "block truncate text-[13px] leading-[18px]",
            state === "needed" ? "font-medium text-[#a35f00]" : "text-app-ink-2",
          )}
        >
          {sub}
        </span>
      </span>
    </button>
  );
}
