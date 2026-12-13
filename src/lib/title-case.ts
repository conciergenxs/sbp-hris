import { Children, Fragment, cloneElement, isValidElement, type ReactNode } from "react";

/**
 * Labels (titles, buttons, tabs, column headers, badges, field labels) are Title Case.
 * Helper text, paragraphs and descriptions stay sentence case, so they never pass through here.
 */

// Short words that stay lowercase inside a label (never as its first or last word).
const MINOR = new Set([
  "a",
  "an",
  "the",
  "and",
  "but",
  "or",
  "nor",
  "for",
  "so",
  "of",
  "on",
  "in",
  "to",
  "at",
  "by",
  "as",
  "per",
  "via",
  "vs",
  "vs.",
  "from",
  "with",
  "into",
]);

// Units after a number stay as written ("1.2 km", "3x").
const UNITS = new Set(["km", "m", "cm", "kg", "kb", "mb", "gb", "x", "h", "min"]);

function capFirst(word: string): string {
  const i = word.search(/[a-z]/i);
  if (i < 0) return word;
  return word.slice(0, i) + word[i].toUpperCase() + word.slice(i + 1);
}

function capWord(word: string): string {
  // Leave anything already carrying a capital (BPJS, iPhone, PT), addresses, links and file names.
  if (/@|:[\w/]|\.\w/.test(word)) return word;
  return word
    .split("/")
    .map((part) => (/[A-Z]/.test(part) ? part : capFirst(part)))
    .join("/");
}

export function titleCase(text: string): string {
  const parts = text.split(/(\s+)/);
  const words = parts.filter((p) => p !== "" && !/^\s+$/.test(p));
  if (words.length === 0) return text;
  const first = /^\s/.test(text) ? -1 : 0;
  const last = /\s$/.test(text) ? -1 : words.length - 1;
  let n = -1;
  let prev = "";
  return parts
    .map((p) => {
      if (p === "" || /^\s+$/.test(p)) return p;
      n += 1;
      const lower = p.toLowerCase();
      const afterNumber = /\d$/.test(prev);
      const afterColon = /[:—–]$/.test(prev);
      prev = p;
      if (afterNumber && UNITS.has(lower)) return p;
      if (n !== first && n !== last && !afterColon && MINOR.has(p)) return p;
      return capWord(p);
    })
    .join("");
}

/** Title-cases the text inside a label, including text in plain wrappers like <span>. */
export function titleNode(node: ReactNode): ReactNode {
  if (typeof node === "string") return titleCase(node);
  if (Array.isArray(node)) return Children.toArray(node).map(titleNode);
  if (isValidElement<{ children?: ReactNode }>(node)) {
    const isWrapper = node.type === Fragment || typeof node.type === "string";
    if (isWrapper && node.props.children !== undefined) {
      return cloneElement(node, undefined, titleNode(node.props.children));
    }
  }
  return node;
}

/** For `asChild` primitives: title-case the text of the single child (e.g. a <Link>). */
export function titleChild(node: ReactNode): ReactNode {
  if (isValidElement<{ children?: ReactNode }>(node) && node.props.children !== undefined) {
    return cloneElement(node, undefined, titleNode(node.props.children));
  }
  return titleNode(node);
}
