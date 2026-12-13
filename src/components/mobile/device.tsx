/**
 * The app viewport. On a laptop or projector the app runs inside a phone
 * frame (390×844 screen, Dynamic Island, live status bar), scaled to fit
 * the window. On a real phone (≤ 500px wide) it fills the screen and uses
 * the device's safe areas instead of a fake status bar.
 *
 * Everything that floats (sheets, toasts, the success screen) portals into
 * the screen element from `useAppViewport().container`, so it stays inside
 * the phone on desktop.
 */
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@/lib/app/cn";
import { useAppNow } from "@/lib/app/clock";

export type StatusBarTone = "dark" | "light";

interface Viewport {
  /** The phone screen element; portal floating UI here. */
  container: HTMLElement | null;
  /** True on a real phone (full-screen, no frame). */
  isPhone: boolean;
  statusBar: StatusBarTone;
  setStatusBar: (t: StatusBarTone) => void;
}

const ViewportContext = createContext<Viewport>({
  container: null,
  isPhone: false,
  statusBar: "dark",
  setStatusBar: () => {},
});

export function useAppViewport() {
  return useContext(ViewportContext);
}

/** Sets the status bar text colour while the calling screen is mounted. */
export function useStatusBar(tone: StatusBarTone) {
  const { setStatusBar } = useAppViewport();
  useLayoutEffect(() => {
    setStatusBar(tone);
  }, [tone, setStatusBar]);
}

const PHONE_QUERY = "(max-width: 500px)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(PHONE_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

export function useIsPhone() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

const SCREEN_W = 390;
const SCREEN_H = 844;
const BEZEL = 12;

function useFrameScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => {
      const h = (window.innerHeight - 32) / (SCREEN_H + BEZEL * 2);
      const w = (window.innerWidth - 32) / (SCREEN_W + BEZEL * 2);
      setScale(Math.min(1, h, w));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
}

/** `aside`: presenter tools beside the phone (laptop only). */
export function DeviceFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  const isPhone = useIsPhone();
  const scale = useFrameScale();
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [statusBar, setStatusBar] = useState<StatusBarTone>("dark");

  const screenVars = (
    isPhone
      ? {
          "--app-sat": "env(safe-area-inset-top, 0px)",
          "--app-sab": "env(safe-area-inset-bottom, 0px)",
        }
      : { "--app-sat": "50px", "--app-sab": "26px" }
  ) as CSSProperties;

  const screen = (
    <div
      ref={setContainer}
      // A size container: kit parts that must fit short phones (the PIN pad)
      // scale with cqh, the screen's own height, full screen or in the frame.
      style={{ ...screenVars, containerType: "size" }}
      className={cn(
        "sbp-app relative isolate overflow-hidden bg-app-canvas",
        // A transform makes this the containing block for fixed children.
        "[transform:translateZ(0)]",
        isPhone ? "h-dvh w-full" : "h-full w-full rounded-[46px]",
      )}
    >
      <ViewportContext.Provider value={{ container, isPhone, statusBar, setStatusBar }}>
        {children}
        {!isPhone && <StatusBar tone={statusBar} />}
        {!isPhone && <HomeIndicator tone={statusBar} />}
      </ViewportContext.Provider>
    </div>
  );

  if (isPhone) return screen;

  return (
    <div className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-[#140611]">
      <Backdrop />
      {aside}
      <div
        className="relative shrink-0"
        style={{
          width: SCREEN_W + BEZEL * 2,
          height: SCREEN_H + BEZEL * 2,
          transform: `scale(${scale})`,
        }}
      >
        {/* Body: titanium edge, black bezel, soft floor shadow. */}
        <div
          aria-hidden
          className="absolute inset-0 rounded-[58px] bg-[linear-gradient(145deg,#5a4a57_0%,#2b2129_35%,#1a1318_60%,#4b3d48_100%)] shadow-[0_60px_120px_-30px_rgba(0,0,0,0.75),0_30px_60px_-30px_rgba(196,0,122,0.25)]"
        />
        <div aria-hidden className="absolute inset-[3px] rounded-[55px] bg-black" />
        {/* Side buttons */}
        <span
          aria-hidden
          className="absolute top-[178px] -left-[3px] h-[34px] w-[4px] rounded-l bg-[#3b2f39]"
        />
        <span
          aria-hidden
          className="absolute top-[232px] -left-[3px] h-[62px] w-[4px] rounded-l bg-[#3b2f39]"
        />
        <span
          aria-hidden
          className="absolute top-[306px] -left-[3px] h-[62px] w-[4px] rounded-l bg-[#3b2f39]"
        />
        <span
          aria-hidden
          className="absolute top-[260px] -right-[3px] h-[96px] w-[4px] rounded-r bg-[#3b2f39]"
        />
        <div className="absolute" style={{ inset: BEZEL }}>
          {screen}
          {/* Dynamic Island */}
          <div
            aria-hidden
            className="pointer-events-none absolute top-[11px] left-1/2 z-[100] h-[35px] w-[122px] -translate-x-1/2 rounded-full bg-black"
          >
            <span className="absolute top-1/2 right-[14px] h-[11px] w-[11px] -translate-y-1/2 rounded-full bg-[radial-gradient(circle_at_35%_35%,#2c3550,#0b0d14_70%)]" />
          </div>
        </div>
      </div>
    </div>
  );
}

function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -top-1/3 left-1/2 h-[90vh] w-[90vh] -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(101,39,97,0.55)_0%,transparent_65%)]" />
      <div className="absolute -right-[10%] -bottom-1/3 h-[70vh] w-[70vh] rounded-full bg-[radial-gradient(circle,rgba(196,0,122,0.22)_0%,transparent_65%)]" />
      <div className="absolute -bottom-1/4 -left-[10%] h-[60vh] w-[60vh] rounded-full bg-[radial-gradient(circle,rgba(243,183,25,0.10)_0%,transparent_65%)]" />
      <div className="absolute bottom-6 left-8 flex items-center gap-3 text-white/55">
        <img src="/brand/sbp-mark.png" alt="" className="h-8 w-8 opacity-90" />
        <div className="leading-tight">
          <p className="text-[14px] font-semibold text-white/80">SBP People</p>
          <p className="text-[13px]">Aplikasi karyawan SBP Group</p>
        </div>
      </div>
    </div>
  );
}

let press = 0;

function StatusBar({ tone }: { tone: StatusBarTone }) {
  // Every second: the presenter's scene switcher can move the clock at once.
  const now = useAppNow(1_000);
  const color = tone === "light" ? "#ffffff" : "#1e1220";
  const time = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-x-0 top-0 z-[90] flex h-[50px] items-center justify-between px-[34px] pt-[6px] transition-colors duration-300"
      style={{ color }}
    >
      {/* Presenter tool: a long press opens the demo time. */}
      <span
        className="pointer-events-auto w-[72px] cursor-default text-center text-[16px] font-semibold tracking-[-0.01em] tabular-nums select-none"
        onPointerDown={() => {
          window.clearTimeout(press);
          press = window.setTimeout(() => window.dispatchEvent(new Event("sbp:demo-time")), 650);
        }}
        onPointerUp={() => window.clearTimeout(press)}
        onPointerLeave={() => window.clearTimeout(press)}
        onContextMenu={(e) => e.preventDefault()}
      >
        {time}
      </span>
      <span className="flex items-center gap-[6px]">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor">
          <rect x="0" y="8" width="3" height="4" rx="1" />
          <rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" />
          <rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="currentColor">
          <path d="M8 2.4c2.3 0 4.4.9 6 2.4l1.2-1.3C13.3 1.6 10.8.6 8 .6S2.7 1.6.8 3.5L2 4.8c1.6-1.5 3.7-2.4 6-2.4Z" />
          <path d="M8 5.9c1.4 0 2.6.5 3.6 1.4l1.2-1.3C11.5 4.8 9.8 4.1 8 4.1s-3.5.7-4.8 1.9l1.2 1.3c1-.9 2.2-1.4 3.6-1.4Z" />
          <path d="M8 9.3c.6 0 1.1.2 1.5.6L8 11.5 6.5 9.9c.4-.4.9-.6 1.5-.6Z" />
        </svg>
        <span className="relative ml-[1px] flex h-[13px] w-[26px] items-center rounded-[4px] border border-current/40 p-[1.5px]">
          <span className="h-full w-[78%] rounded-[2px] bg-current" />
          <span className="absolute top-1/2 -right-[3.5px] h-[4px] w-[1.5px] -translate-y-1/2 rounded-r bg-current/50" />
        </span>
      </span>
    </div>
  );
}

function HomeIndicator({ tone }: { tone: StatusBarTone }) {
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-[8px] left-1/2 z-[95] h-[5px] w-[134px] -translate-x-1/2 rounded-full transition-colors duration-300",
        tone === "light" ? "bg-white/80" : "bg-app-ink/85",
      )}
    />
  );
}
