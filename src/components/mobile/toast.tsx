import { Toaster, toast, type ExternalToast } from "sonner";
import { CircleAlert, CircleCheck, Info } from "lucide-react";

/**
 * App toasts: a dark pill at the top of the phone screen. Always name what
 * happened ("Cuti diajukan", "Pengajuan disetujui"). Use `appToast`, never
 * sonner's `toast` directly (that one goes to the dashboard's toaster).
 */
const APP = "app";

export function AppToaster() {
  return (
    <Toaster
      id={APP}
      position="top-center"
      offset={{ top: "calc(var(--app-sat) + 6px)" }}
      mobileOffset={{ top: "calc(var(--app-sat) + 6px)", left: 16, right: 16 }}
      gap={8}
      visibleToasts={2}
      duration={2800}
      style={{ position: "absolute" }}
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "sbp-app flex w-full items-center gap-3 rounded-[22px] bg-app-plum-night/95 px-4 py-3.5 text-white shadow-[0_18px_40px_-16px_rgb(0_0_0/0.55)] backdrop-blur-xl",
          title: "text-[15px] leading-5 font-semibold",
          description: "text-[13px] leading-[18px] text-white/70",
          icon: "shrink-0",
          actionButton:
            "ml-auto shrink-0 rounded-full bg-white/15 px-3 py-1.5 text-[13px] font-semibold text-white",
        },
      }}
      icons={{
        success: <CircleCheck size={22} className="text-[#5fe0a8]" />,
        error: <CircleAlert size={22} className="text-[#ff8f86]" />,
        info: <Info size={22} className="text-[#f3b719]" />,
      }}
    />
  );
}

type Opts = Omit<ExternalToast, "toasterId">;

export const appToast = {
  success: (message: string, opts?: Opts) => toast.success(message, { ...opts, toasterId: APP }),
  error: (message: string, opts?: Opts) => toast.error(message, { ...opts, toasterId: APP }),
  info: (message: string, opts?: Opts) => toast.info(message, { ...opts, toasterId: APP }),
  message: (message: string, opts?: Opts) => toast(message, { ...opts, toasterId: APP }),
};
