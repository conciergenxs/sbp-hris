/**
 * Sabrina's side of the chat, shared by the app and the design board: its
 * answer bubble, the button under it (in the bubble's own colour) and the
 * "generating" line shown while it works on an answer.
 */
import type { ReactNode } from "react";
import { cn } from "@/lib/app/cn";
import { SabiGlyph } from "@/components/mobile/chat/sabi-glyph";

export type SabiTone = "white" | "blush" | "plum" | "peach";

export const SABI_TONES: Record<SabiTone, { name: string; bubble: string; action: string }> = {
  white: {
    name: "Putih",
    bubble: "bg-white text-app-ink shadow-app-card",
    action: "bg-white text-app-magenta shadow-app-card",
  },
  blush: {
    name: "Pink muda",
    bubble: "bg-app-magenta-tint text-app-ink",
    action: "bg-app-magenta-tint text-app-magenta",
  },
  plum: {
    name: "Plum",
    bubble: "bg-app-plum-deep text-white",
    action: "bg-app-plum-deep text-white",
  },
  peach: {
    name: "Peach lembut",
    bubble: "bg-[linear-gradient(135deg,#FFF1DA,#FDE4EE)] text-app-ink",
    action: "bg-[linear-gradient(135deg,#FFF1DA,#FDE4EE)] text-app-magenta",
  },
};

/** The tone the app uses. */
export const SABI_TONE: SabiTone = "white";

export function SabiBubble({ tone, children }: { tone: SabiTone; children: ReactNode }) {
  return (
    <p
      className={cn(
        "rounded-[22px] rounded-bl-[8px] px-4 py-2.5 text-[16px] leading-[23px] break-words",
        SABI_TONES[tone].bubble,
      )}
    >
      {children}
    </p>
  );
}

/** Classes for the button under an answer, matching the bubble. */
export function sabiAction(tone: SabiTone) {
  return cn(
    "app-press flex h-10 items-center gap-1 rounded-full pr-3 pl-4 text-[15px] font-bold outline-none",
    SABI_TONES[tone].action,
  );
}

/**
 * Sabrina working on an answer: its mark breathing and a line of what it is
 * doing, with a light sweeping across it.
 */
export function SabiGenerating({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-2.5" role="status">
      <style>{`
        .sabi-gen-mark { animation: sabi-gen-mark 1.6s ease-in-out infinite; }
        @keyframes sabi-gen-mark {
          0%, 100% { transform: scale(.88) rotate(-8deg); }
          50% { transform: scale(1.06) rotate(8deg); }
        }
        .sabi-gen-text {
          background: linear-gradient(90deg, #a093a0 0%, #a093a0 38%, #c4007a 50%, #a093a0 62%, #a093a0 100%);
          background-size: 250% 100%;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: sabi-gen-text 1.8s linear infinite;
        }
        @keyframes sabi-gen-text { from { background-position: 100% 0; } to { background-position: -50% 0; } }
      `}</style>
      <span className="sabi-gen-mark flex">
        <SabiGlyph size={28} />
      </span>
      <span className="sabi-gen-text text-[15px] font-semibold">{label}</span>
    </div>
  );
}
