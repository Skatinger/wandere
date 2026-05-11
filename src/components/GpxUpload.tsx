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
  const [error, setError] = useState<string | null>(null);

  const handleXml = useCallback(
    (xml: string, sourceFilename: string) => {
      const trimmed = xml.trim();
      if (!trimmed) {
        setError("Zwischenablage ist leer.");
        return;
      }
      if (!trimmed.includes("<gpx")) {
        setError("Zwischenablage enthält keine GPX-Daten.");
        return;
      }
      const route = parseGpx(trimmed);
      onParsed(route, sourceFilename, trimmed);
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
      const xml = await navigator.clipboard.readText();
      handleXml(xml, "clipboard.gpx");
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
      onClick={() => inputRef.current?.click()}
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
        onClick={() => void handlePasteFromClipboard()}
        disabled={pasteBusy}
        className="mt-3 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-700 hover:border-terrain-500 hover:text-terrain-700 disabled:opacity-60"
      >
        {pasteBusy ? "Lese Zwischenablage…" : "Aus Zwischenablage einfügen"}
      </button>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
    </div>
  );
}
