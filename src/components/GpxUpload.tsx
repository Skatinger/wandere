"use client";

import { useCallback, useRef, useState } from "react";
import { parseGpx, type ParsedRoute } from "@/lib/gpx";

interface Props {
  onParsed: (route: ParsedRoute, sourceFilename: string, rawXml: string) => void;
}

/**
 * Drag-and-drop + file-picker GPX upload. Parses fully client-side; nothing
 * leaves the browser yet (Supabase wiring comes in the next iteration).
 */
export default function GpxUpload({ onParsed }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [pasteBusy, setPasteBusy] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const handleXml = useCallback(
    (xml: string, sourceFilename: string): boolean => {
      const trimmed = xml.trim();
      if (!trimmed) {
        setError("Zwischenablage ist leer.");
        return false;
      }
      if (!trimmed.includes("<gpx")) {
        setError("Zwischenablage enthält keine GPX-Daten.");
        return false;
      }
      const route = parseGpx(trimmed);
      onParsed(route, sourceFilename, trimmed);
      return true;
    },
    [onParsed],
  );

  const handleFile = useCallback(
    async (file: File) => {
      setError(null);
      if (!file.name.toLowerCase().endsWith(".gpx")) {
        setError("Bitte eine .gpx-Datei wählen.");
        return;
      }
      try {
        const xml = await file.text();
        handleXml(xml, file.name);
      } catch (err) {
        console.error(err);
        setError(err instanceof Error ? err.message : "Konnte GPX nicht parsen.");
      }
    },
    [handleXml],
  );

  const handlePasteFromClipboard = useCallback(async () => {
    setError(null);
    setPasteBusy(true);
    try {
      if (!("clipboard" in navigator) || typeof navigator.clipboard.readText !== "function") {
        setError("Zwischenablage wird auf diesem Gerät/Browser nicht unterstützt.");
        return;
      }
      let xml = await navigator.clipboard.readText();
      if (!xml && "read" in navigator.clipboard && typeof navigator.clipboard.read === "function") {
        const items = await navigator.clipboard.read();
        for (const item of items) {
          const type = item.types.find((t) =>
            ["text/plain", "text/xml", "application/xml", "application/gpx+xml"].includes(t),
          );
          if (!type) continue;
          const blob = await item.getType(type);
          xml = await blob.text();
          if (xml) break;
        }
      }
      const ok = handleXml(xml, "clipboard.gpx");
      if (!ok) {
        setError(
          "Zwischenablage ist leer. Auf iPhone bitte unten in das Feld tippen, manuell einfügen und dann importieren.",
        );
      }
    } catch (err) {
      console.error(err);
      setError(
        err instanceof Error
          ? err.message
          : "Konnte Zwischenablage nicht lesen. Erlaube Zugriff und versuche es erneut.",
      );
    } finally {
      setPasteBusy(false);
    }
  }, [handleXml]);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file) handleFile(file);
      }}
      onClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (target?.closest("[data-interactive='true']")) return;
        inputRef.current?.click();
      }}
      className={[
        "cursor-pointer rounded-lg border-2 border-dashed p-6 text-center transition-colors",
        dragActive
          ? "border-terrain-500 bg-terrain-50"
          : "border-gray-300 bg-white hover:border-terrain-500",
      ].join(" ")}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".gpx,application/gpx+xml,application/xml,text/xml"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) handleFile(file);
          // Reset so the same file can be re-selected after a clear.
          e.target.value = "";
        }}
      />
      <p className="text-sm font-medium text-gray-700">
        GPX hier ablegen oder klicken
      </p>
      <p className="mt-1 text-xs text-gray-500">
        Aus der Swisstopo-App: Route → Teilen → Wandere
      </p>
      <button
        type="button"
        data-interactive="true"
        onClick={() => void handlePasteFromClipboard()}
        disabled={pasteBusy}
        className="mt-3 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-terrain-500 hover:text-terrain-700 disabled:opacity-60"
      >
        {pasteBusy ? "Lese Zwischenablage…" : "Aus Zwischenablage einfügen"}
      </button>
      <div data-interactive="true" className="mt-2 rounded-md border border-gray-200 bg-white p-2 text-left">
        <p className="text-[11px] text-gray-500">
          iPhone-Fallback: hier hineintippen, „Einfügen“, dann importieren.
        </p>
        <textarea
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          rows={3}
          placeholder="<gpx ...>"
          className="mt-1 w-full rounded border border-gray-300 p-2 text-xs focus:border-terrain-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => {
            setError(null);
            if (handleXml(pasteText, "clipboard.gpx")) setPasteText("");
          }}
          className="mt-2 rounded-md border border-terrain-700 px-2 py-1 text-xs font-medium text-terrain-700 hover:bg-terrain-50"
        >
          Eingefügten Text importieren
        </button>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
