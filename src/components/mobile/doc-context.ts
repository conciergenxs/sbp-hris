/** Opening documents from any money and profile screen (see doc-viewer.tsx). */
import { createContext, useContext, useEffect } from "react";
import { resolveMockFileUrl } from "@/mocks/files";
import { useAppViewport } from "@/components/mobile/device";

export interface DocToOpen {
  path: string;
  title: string;
  /** Shown under the title, e.g. "PDF, 240 KB". */
  meta?: string;
  /** File name for the download. */
  fileName?: string;
}

/** Opens a document in the viewer. `useDocViewer()(doc)`. */
export const DocCtx = createContext<(doc: DocToOpen) => void>(() => {});

export function useDocViewer() {
  return useContext(DocCtx);
}

/** Saves a mock file to the device. */
export async function downloadDoc(path: string, fileName: string) {
  const url = await resolveMockFileUrl(path);
  const a = document.createElement("a");
  a.href = url;
  a.download =
    fileName.endsWith(".pdf") || /\.\w{3,4}$/.test(fileName) ? fileName : `${fileName}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Light status bar while mounted, then back to what the screen had. */
export function useLightStatusBar() {
  const { statusBar, setStatusBar } = useAppViewport();
  useEffect(() => {
    const before = statusBar;
    setStatusBar("light");
    return () => setStatusBar(before);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
