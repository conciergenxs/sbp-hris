/**
 * Tiny dictionary i18n for the employee app (/app).
 *
 * - Bahasa Indonesia (`id`) is the default; English (`en`) is the toggle in
 *   Akun › Pengaturan. The choice persists in localStorage (`sbp.app.lang`).
 * - Dictionaries live in `src/lib/app/dict/*.ts`, one file per area, and are
 *   picked up automatically (no central list to edit). Each file
 *   `export default defineDict({ id: {...}, en: {...} })`; TypeScript checks
 *   that both languages have the same keys.
 * - Keys are namespaced by area: `home.greeting.morning`, `leave.form.title`.
 * - Values are strings with `{var}` placeholders, or functions for plurals
 *   and anything smarter: `(v) => \`${v.n} day${v.n === 1 ? "" : "s"}\``.
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

export type Lang = "id" | "en";
export type Vars = Record<string, string | number>;
export type Entry = string | ((v: Vars) => string);

export function defineDict<K extends string>(d: { id: Record<K, Entry>; en: Record<K, Entry> }) {
  return d;
}

type DictModule = { default: { id: Record<string, Entry>; en: Record<string, Entry> } };

const modules = import.meta.glob<DictModule>("./dict/*.ts", { eager: true });

const DICTS: Record<Lang, Record<string, Entry>> = { id: {}, en: {} };
for (const m of Object.values(modules)) {
  Object.assign(DICTS.id, m.default.id);
  Object.assign(DICTS.en, m.default.en);
}

const LANG_KEY = "sbp.app.lang";
const warned = new Set<string>();

/** Translate outside React (e.g. in a mock or a toast built in a helper). */
export function translate(lang: Lang, key: string, vars: Vars = {}): string {
  const entry = DICTS[lang][key] ?? DICTS.id[key];
  if (entry === undefined) {
    if (import.meta.env.DEV && !warned.has(key)) {
      warned.add(key);
      console.warn(`[app i18n] missing key "${key}"`);
    }
    return key;
  }
  if (typeof entry === "function") return entry(vars);
  return entry.replace(/\{(\w+)\}/g, (_, k: string) =>
    vars[k] === undefined ? `{${k}}` : String(vars[k]),
  );
}

export function storedLang(): Lang {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === "en" ? "en" : "id";
  } catch {
    return "id";
  }
}

export type TFn = (key: string, vars?: Vars) => string;

interface I18nState {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: TFn;
}

const I18nContext = createContext<I18nState | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() =>
    typeof window === "undefined" ? "id" : storedLang(),
  );
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem(LANG_KEY, l);
    } catch {
      /* ignore */
    }
  }, []);
  const value = useMemo<I18nState>(
    () => ({ lang, setLang, t: (key, vars) => translate(lang, key, vars) }),
    [lang, setLang],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/** `const { t, lang, setLang } = useT();` then `t("home.title")`. */
export function useT(): I18nState {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT must be used inside the /app layout");
  return ctx;
}
