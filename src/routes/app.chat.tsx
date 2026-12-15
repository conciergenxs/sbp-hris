import { createFileRoute } from "@tanstack/react-router";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowUp, ChevronRight } from "lucide-react";
import { cn } from "@/lib/app/cn";
import { useT, type TFn } from "@/lib/app/i18n";
import { useFmt } from "@/lib/app/format";
import { useMe } from "@/lib/app/session";
import { useApi } from "@/lib/use-api";
import { sabiFacts, type SabiFacts } from "@/lib/api/app-chat";
import { AppLink, haptic, useStatusBar } from "@/components/mobile";
import {
  IllustratedIcon,
  IllustratedTile,
  type IllustratedKey,
} from "@/components/mobile/illustrated-icons";
import { SabiGlyph } from "@/components/mobile/chat/sabi-glyph";
import {
  SABI_TONE,
  SabiBubble,
  SabiGenerating,
  sabiAction,
} from "@/components/mobile/chat/sabi-chat";

/**
 * The Chat tab: ask Sabrina about leave, pay, schedules and the rules, by
 * typing or by picking a starter question. Every answer is a chat bubble
 * (the person's in magenta, Sabrina's in `SABI_TONE`). While Sabrina works it
 * shows what it is checking, then its answer writes itself in. Sabrina answers and points the
 * way: when there is something to do, its bubble carries a button that opens
 * that menu. It never does the thing itself.
 */
export const Route = createFileRoute("/app/chat")({
  component: Chat,
});

type Fmt = ReturnType<typeof useFmt>;

interface Msg {
  id: number;
  from: "me" | "sabi";
  text: string;
  go?: { label: string; to: string };
}

type Reply = Pick<Msg, "text" | "go"> & { status: string };

/** The conversation of each person, kept while the app is open. */
const threads = new Map<string, Msg[]>();
/** Answers already written in, so coming back to the tab doesn't replay them. */
const written = new Set<number>();
let nextId = 1;

const STARTERS: [IllustratedKey, string][] = [
  ["leave", "chat.q.leave"],
  ["payday", "chat.q.cutoff"],
  ["overtime", "chat.q.overtime"],
  ["celebrate", "chat.q.thr"],
];

/** How long Sabrina works on an answer before it starts writing. */
const THINK_MS = 1300;

function Chat() {
  useStatusBar("dark");
  const me = useMe();
  const { t } = useT();
  const f = useFmt();
  const facts = useApi(() => sabiFacts(me.id), [me.id]);
  const [msgs, setMsgs] = useState<Msg[]>(() => threads.get(me.id) ?? []);
  const [working, setWorking] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const pending = useRef<{ timer: number; reply: Msg } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  useEffect(() => {
    threads.set(me.id, msgs);
  }, [me.id, msgs]);

  // Leaving mid-answer: keep the answer for when the person comes back.
  useEffect(
    () => () => {
      const p = pending.current;
      if (!p) return;
      window.clearTimeout(p.timer);
      written.add(p.reply.id);
      threads.set(me.id, [...(threads.get(me.id) ?? []), p.reply]);
    },
    [me.id],
  );

  const started = msgs.length > 0;

  // Follow the conversation as it grows, an answer writing itself in included.
  const thread = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = scroller.current;
    const body = thread.current;
    if (!el || !body) return;
    el.scrollTop = el.scrollHeight;
    const ro = new ResizeObserver(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
    ro.observe(body);
    return () => ro.disconnect();
  }, [started]);

  const ask = (question: string) => {
    const q = question.trim();
    if (!q || !facts.data || pending.current) return;
    haptic();
    setDraft("");
    const { status, ...rest } = answer(q, facts.data, t, f);
    const reply: Msg = { id: nextId++, from: "sabi", ...rest };
    setMsgs((m) => [...m, { id: nextId++, from: "me", text: q }]);
    setWorking(status);
    pending.current = {
      reply,
      timer: window.setTimeout(() => {
        pending.current = null;
        setWorking(null);
        setMsgs((m) => [...m, reply]);
      }, THINK_MS),
    };
  };

  return (
    <div className="absolute inset-0 flex flex-col overflow-hidden bg-app-canvas text-app-ink">
      <Glow className={started ? "top-[-150px] opacity-70" : "top-[calc(var(--app-sat)+40px)]"} />
      <div className="relative shrink-0" style={{ paddingTop: "var(--app-sat)" }}>
        {started && (
          <div className="flex h-14 items-center gap-2.5 px-5">
            <SabiGlyph size={34} />
            <h1 className="text-[18px] font-bold tracking-[-0.01em]">Sabrina</h1>
          </div>
        )}
      </div>

      <div
        ref={scroller}
        className={cn(
          "app-no-scrollbar relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain",
          started && "[mask-image:linear-gradient(to_bottom,transparent,black_20px)]",
        )}
      >
        {started ? (
          <div ref={thread} className="flex flex-col gap-5 px-5 pt-3 pb-3">
            {msgs.map((m) =>
              m.from === "me" ? <Mine key={m.id}>{m.text}</Mine> : <Sabrina key={m.id} msg={m} />,
            )}
            {working && <SabiGenerating label={working} />}
          </div>
        ) : (
          <Welcome onPick={ask} />
        )}
      </div>

      <form
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          ask(draft);
        }}
        className="relative shrink-0 pt-2"
        // clear of the tab bar and the raised Ajukan button above it
        style={{ paddingBottom: "calc(var(--app-sab) + 106px)" }}
      >
        {started && (
          <div className="app-no-scrollbar mb-2.5 flex gap-2 overflow-x-auto px-4 pb-1">
            {STARTERS.map(([art, key]) => (
              <button
                key={key}
                type="button"
                onClick={() => ask(t(key))}
                className="app-press flex h-10 shrink-0 items-center gap-2 rounded-full bg-white pr-3.5 pl-2.5 text-[14px] font-semibold whitespace-nowrap text-app-ink shadow-app-card outline-none"
              >
                <IllustratedIcon name={art} size={22} />
                {t(key)}
              </button>
            ))}
          </div>
        )}
        <div className="mx-4 flex h-14 items-center gap-2 rounded-full bg-white pr-2 pl-5 shadow-app-raised ring-1 ring-app-line focus-within:ring-2 focus-within:ring-app-magenta/40">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={t("chat.placeholder")}
            enterKeyHint="send"
            className="min-w-0 flex-1 bg-transparent text-[16px] text-app-ink outline-none placeholder:text-app-ink-3"
          />
          <button
            type="submit"
            aria-label={t("chat.send")}
            disabled={!draft.trim() || !!working}
            className={cn(
              "app-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors outline-none",
              draft.trim() && !working
                ? "bg-app-magenta text-white"
                : "bg-app-sunken text-app-ink-3",
            )}
          >
            <ArrowUp size={20} strokeWidth={2.6} />
          </button>
        </div>
      </form>
    </div>
  );
}

// ── Answers ───────────────────────────────────────────────────────────────

/**
 * Sabrina's answer to a question, from the person's own data. When the answer
 * leads to something to do, it carries a button to that menu.
 */
function answer(question: string, d: SabiFacts, t: TFn, f: Fmt): Reply {
  return { status: t(statusOf(question)), ...reply(question, d, t, f) };
}

const CUTOFF = ["cut-off", "cut off", "cutoff", "tutup buku", "periode gaji", "pay period"];
const THR = ["thr", "hari raya", "holiday allowance"];

/** What Sabrina says it is doing while it works on the answer. */
function statusOf(question: string) {
  const q = question.toLowerCase();
  const has = (...words: string[]) => words.some((w) => q.includes(w));
  if (has("telat", "terlambat", "late", "aturan", "peraturan", "rule")) return "chat.gen.rule";
  if (has("cuti", "leave")) return "chat.gen.leave";
  if (has(...CUTOFF)) return "chat.gen.cutoff";
  if (has(...THR)) return "chat.gen.thr";
  if (has("gaji", "gajian", "slip", "payday", "salary", "paid")) return "chat.gen.payday";
  if (
    has(
      "jadwal",
      "shift",
      "minggu depan",
      "jam berapa",
      "masuk jam",
      "pulang jam",
      "hari ini",
      "schedule",
      "today",
    )
  )
    return "chat.gen.schedule";
  return "chat.gen.default";
}

function reply(question: string, d: SabiFacts, t: TFn, f: Fmt): Pick<Msg, "text" | "go"> {
  const q = question.toLowerCase();
  const has = (...words: string[]) => words.some((w) => q.includes(w));
  const go = (label: string, to: string) => ({ label: t(label), to });

  if (has("terima kasih", "makasih", "thanks", "thank you")) return { text: t("chat.a.thanks") };
  if (has("telat", "terlambat", "late"))
    return {
      text:
        d.lateCut != null
          ? t("chat.a.lateCut", { grace: d.graceIn, cut: d.lateCut })
          : t("chat.a.late", { grace: d.graceIn }),
    };
  if (has("cuti", "leave")) {
    if (d.leaveLeft <= 0) return { text: t("chat.a.leaveNone") };
    const plan = has("mau", "ambil", "tanggal", "want", "take") || /\d/.test(q);
    return {
      text: plan
        ? t("chat.a.leavePlan", { n: d.leaveLeft })
        : t("chat.a.leave", { n: d.leaveLeft }),
      go: go("chat.go.leave", "/app/cuti/baru"),
    };
  }
  if (has(...CUTOFF))
    return {
      text: t("chat.a.cutoff", {
        date: f.dayMonth(d.cutoff.to),
        range: f.range(d.cutoff.from, d.cutoff.to),
        month: f.month(d.cutoff.month).split(" ")[0],
      }),
    };
  if (has(...THR)) {
    const n = d.serviceMonths;
    const mine =
      n >= 12 ? t("chat.a.thrFull") : n >= 1 ? t("chat.a.thrPart", { n }) : t("chat.a.thrNone");
    return { text: `${t("chat.a.thr")} ${mine}` };
  }
  if (has("slip"))
    return { text: t("chat.a.payslip"), go: go("chat.go.payslip", "/app/slip-gaji") };
  if (has("gaji", "gajian", "payday", "salary", "paid"))
    return {
      text:
        d.payday.daysUntil === 0
          ? t("chat.a.paydayToday")
          : t("chat.a.payday", {
              date: f.weekdayDate(d.payday.date),
              when: t("home.paydayIn", { n: d.payday.daysUntil }),
            }),
      go: go("chat.go.payslip", "/app/slip-gaji"),
    };
  if (has("lembur", "overtime"))
    return { text: t("chat.a.overtime"), go: go("chat.go.overtime", "/app/lembur") };
  if (has("reimburse", "klaim", "claim"))
    return { text: t("chat.a.reimburse"), go: go("chat.go.reimburse", "/app/reimburse/baru") };
  if (has("jadwal", "shift", "minggu depan", "schedule", "next week")) {
    const list = d.nextWeek
      .map((r) => {
        const days =
          r.from === r.to ? f.weekday(r.from) : `${f.weekday(r.from)}–${f.weekday(r.to)}`;
        return r.off
          ? t("chat.run.off", { days })
          : t("chat.run.work", { days, start: r.start, end: r.end });
      })
      .join(", ");
    return { text: t("chat.a.schedule", { list }), go: go("chat.go.calendar", "/app/kalender") };
  }
  if (has("jam berapa", "masuk jam", "pulang jam", "hari ini", "today", "what time"))
    return {
      text: d.todayShift.off
        ? t("chat.a.todayOff")
        : t("chat.a.today", { start: d.todayShift.start, end: d.todayShift.end }),
    };
  if (has("absen", "clock", "kehadiran", "attendance"))
    return { text: t("chat.a.attendance"), go: go("chat.go.attendance", "/app/kehadiran") };
  if (/^(halo|hai|hi|hello|hey|pagi|siang|sore|malam)\b/.test(q))
    return { text: t("chat.a.hello") };
  return { text: t("chat.a.unknown") };
}

/** An answer as words, `**bold**` marked, so it can be written in word by word. */
function words(text: string) {
  return text
    .split("**")
    .flatMap((part, i) => part.split(/(?<=\s)/).map((w) => ({ w, bold: i % 2 === 1 })))
    .filter((x) => x.w);
}

// ── Pieces ────────────────────────────────────────────────────────────────

/** The warm light behind Sabrina: amber into pink, very soft. */
function Glow({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-1/2 h-[300px] w-[340px] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgb(255_197_61/0.32),rgb(240_112_150/0.18)_55%,transparent)] blur-2xl",
        className,
      )}
    />
  );
}

/** Before the first question: Sabrina says hello, with questions to start from. */
function Welcome({ onPick }: { onPick: (q: string) => void }) {
  const { t } = useT();
  return (
    <div className="flex min-h-full flex-col px-5 pb-1">
      <div className="flex flex-col items-center px-6 pt-12 text-center">
        <SabiGlyph size={100} />
        <h1 className="mt-5 text-[28px] leading-[34px] font-[750] tracking-[-0.03em] text-balance">
          {t("chat.title")}
        </h1>
        <p className="mt-2 text-[16px] leading-6 text-balance text-app-ink-2">{t("chat.sub")}</p>
      </div>
      <div className="mt-auto overflow-hidden rounded-[24px] bg-white pt-0 shadow-app-card">
        {STARTERS.map(([art, key], i) => (
          <button
            key={key}
            type="button"
            onClick={() => onPick(t(key))}
            className="app-press relative flex h-[62px] w-full items-center gap-3.5 px-4 text-left outline-none active:bg-app-sunken"
          >
            {i > 0 && <span className="absolute inset-x-4 top-0 h-px bg-app-line/80" />}
            <IllustratedTile name={art} size={40} />
            <span className="flex-1 text-[16px] font-medium">{t(key)}</span>
            <ChevronRight size={18} className="text-app-ink-3" />
          </button>
        ))}
      </div>
    </div>
  );
}

/** The person's message: magenta. */
function Mine({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end pl-14">
      <p className="animate-app-fade rounded-[22px] rounded-br-[8px] bg-app-magenta px-4 py-2.5 text-[16px] leading-[23px] break-words text-white">
        {children}
      </p>
    </div>
  );
}

/** How fast an answer writes itself in. */
const WORD_MS = 45;

/**
 * Sabrina's answer: its bubble, written in word by word the first time, then
 * the button to the menu (in the bubble's colour) when there is one.
 */
function Sabrina({ msg }: { msg: Msg }) {
  const parts = words(msg.text);
  const [shown, setShown] = useState(() => (written.has(msg.id) ? parts.length : 0));
  const done = shown >= parts.length;
  useEffect(() => {
    if (done) {
      written.add(msg.id);
      return;
    }
    const id = window.setTimeout(() => setShown((n) => n + 1), WORD_MS);
    return () => window.clearTimeout(id);
  }, [shown, done, msg.id]);

  return (
    <div className="flex flex-col items-start gap-2 pr-10">
      <SabiBubble tone={SABI_TONE}>
        {parts.slice(0, Math.max(shown, 1)).map((x, i) =>
          x.bold ? (
            <b key={i} className="font-bold">
              {x.w}
            </b>
          ) : (
            <span key={i}>{x.w}</span>
          ),
        )}
      </SabiBubble>
      {msg.go && done && (
        <AppLink
          to={msg.go.to}
          onClick={() => haptic()}
          className={cn(sabiAction(SABI_TONE), "animate-app-fade")}
        >
          {msg.go.label}
          <ChevronRight size={17} strokeWidth={2.4} />
        </AppLink>
      )}
    </div>
  );
}
