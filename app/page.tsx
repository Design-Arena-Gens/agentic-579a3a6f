"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { AnimatePresence, motion } from "framer-motion";
import { marked } from "marked";
import DOMPurify from "isomorphic-dompurify";

interface PreviewImage {
  file: File;
  url: string;
  id: string;
}

type AnalysisState =
  | { status: "idle" }
  | { status: "loading"; message: string }
  | { status: "success"; output: string }
  | { status: "error"; error: string };

const DEFAULT_PROMPT = `Du är en professionell bildanalytiker. Analysera varje bild och ge:
- En sammanfattande beskrivning på svenska
- Lista viktiga detaljer du observerar
- Identifiera potentiella problem eller risker
- Föreslå nästa steg eller åtgärder
Svara i ett strukturerat markdown-format.`;

function generateId() {
  return Math.random().toString(36).slice(2, 9);
}

export default function HomePage() {
  const [images, setImages] = useState<PreviewImage[]>([]);
  const [prompt, setPrompt] = useState(DEFAULT_PROMPT);
  const [analysis, setAnalysis] = useState<AnalysisState>({ status: "idle" });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalSize = useMemo(
    () => images.reduce((acc, item) => acc + item.file.size, 0),
    [images]
  );

  const humanReadableSize = useMemo(() => {
    if (!totalSize) {
      return "0 KB";
    }
    const units = ["B", "KB", "MB", "GB"];
    let size = totalSize;
    let unitIndex = 0;

    while (size >= 1024 && unitIndex < units.length - 1) {
      size /= 1024;
      unitIndex += 1;
    }

    return `${size.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
  }, [totalSize]);

  const onFilesAdded = useCallback((files: FileList | null) => {
    if (!files || files.length === 0) {
      return;
    }

    const validImages: PreviewImage[] = Array.from(files)
      .filter((file) => file.type.startsWith("image/"))
      .map((file) => ({
        file,
        url: URL.createObjectURL(file),
        id: `${file.name}-${file.lastModified}-${generateId()}`
      }));

    if (validImages.length === 0) {
      setAnalysis({
        status: "error",
        error: "Endast bildfiler stöds. Försök igen med en giltig bild."
      });
      return;
    }

    setImages((prev) => [...prev, ...validImages]);
    setAnalysis({ status: "idle" });
  }, []);

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLLabelElement>) => {
      event.preventDefault();
      if (analysis.status === "loading") {
        return;
      }
      onFilesAdded(event.dataTransfer.files);
    },
    [analysis.status, onFilesAdded]
  );

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      onFilesAdded(event.target.files);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    },
    [onFilesAdded]
  );

  const removeImage = useCallback((id: string) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const reset = useCallback(() => {
    images.forEach((item) => URL.revokeObjectURL(item.url));
    setImages([]);
    setAnalysis({ status: "idle" });
  }, [images]);

  const handleAnalyze = useCallback(async () => {
    if (images.length === 0) {
      setAnalysis({
        status: "error",
        error: "Lägg till minst en bild innan du kör analysen."
      });
      return;
    }

    try {
      setAnalysis({ status: "loading", message: "Analyserar bilderna..." });
      const formData = new FormData();
      formData.append("prompt", prompt);
      images.forEach((image, index) => {
        formData.append(`image-${index}`, image.file, image.file.name);
      });

      const response = await fetch("/api/analyze", {
        method: "POST",
        body: formData
      });

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(payload?.error ?? "Okänt fel vid analysen");
      }

      const { result } = (await response.json()) as { result: string };
      setAnalysis({ status: "success", output: result });
    } catch (error) {
      console.error(error);
      setAnalysis({
        status: "error",
        error: error instanceof Error ? error.message : "Något gick fel"
      });
    }
  }, [images, prompt]);

  return (
    <main className="flex flex-1 flex-col gap-10 px-6 pb-20 pt-16">
      <section className="mx-auto w-full max-w-4xl space-y-8">
        <header className="space-y-4 text-center">
          <motion.h1
            className="text-4xl font-semibold tracking-tight sm:text-5xl"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
          >
            Vision Prompt Studio
          </motion.h1>
          <motion.p
            className="text-base text-slate-300 sm:text-lg"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
          >
            Fota eller ladda upp bilder, applicera en fördefinierad prompt och få
            analysen tillbaka på sekunder.
          </motion.p>
        </header>

        <div className="space-y-6">
          <label
            htmlFor="file-input"
            className={clsx(
              "flex min-h-[240px] cursor-pointer flex-col items-center justify-center gap-4 rounded-3xl border border-dashed border-slate-700 bg-slate-900/50 p-8 text-center transition",
              analysis.status === "loading"
                ? "pointer-events-none opacity-60"
                : "hover:border-indigo-500/70 hover:bg-slate-900"
            )}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
          >
            <svg
              width="52"
              height="52"
              viewBox="0 0 24 24"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              className="text-indigo-400"
            >
              <path
                d="M12 16L12 4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
              <path
                d="M6 10L12 4L18 10"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M4 16V18C4 19.1046 4.89543 20 6 20H18C19.1046 20 20 19.1046 20 18V16"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <div>
              <p className="text-lg font-medium text-slate-100">
                Släpp bilder här eller klicka för att välja
              </p>
              <p className="text-sm text-slate-400">
                Stöder kameraupptagning, PNG, JPG, HEIC och andra bildformat.
              </p>
            </div>
            <input
              ref={fileInputRef}
              id="file-input"
              name="images"
              type="file"
              accept="image/*"
              capture="environment"
              multiple
              className="hidden"
              onChange={handleFileChange}
            />
            {images.length > 0 && (
              <p className="text-xs text-slate-500">
                {images.length} bild(er) valda · {humanReadableSize}
              </p>
            )}
          </label>

          <AnimatePresence mode="popLayout">
            {images.length > 0 && (
              <motion.ul
                className="grid grid-cols-2 gap-4 md:grid-cols-3"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {images.map((image) => (
                  <motion.li
                    key={image.id}
                    layout
                    className="group relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70"
                  >
                    <img
                      src={image.url}
                      alt={image.file.name}
                      className="h-48 w-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-slate-950/90 to-transparent px-3 py-2 text-xs">
                      <span className="truncate text-slate-200">
                        {image.file.name || "kamera"}
                      </span>
                      <button
                        type="button"
                        className="rounded-full bg-slate-800/80 px-3 py-1 text-[10px] uppercase tracking-wide text-rose-300 opacity-0 transition group-hover:opacity-100"
                        onClick={() => removeImage(image.id)}
                      >
                        Ta bort
                      </button>
                    </div>
                  </motion.li>
                ))}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-100">Fördefinierad prompt</h2>
            <button
              type="button"
              onClick={() => setPrompt(DEFAULT_PROMPT)}
              className="text-sm text-indigo-400 hover:text-indigo-300"
            >
              Återställ
            </button>
          </div>
          <textarea
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={8}
            className="w-full rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm text-slate-200 shadow-inner outline-none focus:border-indigo-500/70 focus:ring-2 focus:ring-indigo-500/30"
            placeholder="Beskriv hur AI:n ska analysera bilderna..."
          />
        </section>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-slate-400">
            {analysis.status === "loading"
              ? analysis.message
              : images.length > 0
                ? `${images.length} bild(er) redo för analys`
                : "Inga bilder har valts ännu"}
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-full border border-slate-700 px-5 py-2 text-sm text-slate-300 transition hover:border-slate-500 hover:text-slate-100"
              disabled={analysis.status === "loading" || images.length === 0}
            >
              Rensa
            </button>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analysis.status === "loading"}
              className={clsx(
                "rounded-full bg-indigo-500 px-6 py-2 text-sm font-medium text-white shadow-lg shadow-indigo-500/30 transition",
                analysis.status === "loading"
                  ? "opacity-70"
                  : "hover:bg-indigo-400"
              )}
            >
              {analysis.status === "loading" ? "Analyserar..." : "Kör analys"}
            </button>
          </div>
        </div>

        <AnimatePresence mode="popLayout">
          {analysis.status === "success" && (
            <motion.section
              key="result"
              className="rounded-3xl border border-slate-800/70 bg-slate-900/60 p-6 shadow-2xl shadow-indigo-500/10"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.35 }}
            >
              <h2 className="text-lg font-semibold text-slate-100">AI-analys</h2>
              <article className="prose prose-invert mt-4 max-w-none">
                <MarkdownRenderer markdown={analysis.output} />
              </article>
            </motion.section>
          )}
          {analysis.status === "error" && (
            <motion.div
              key="error"
              className="rounded-3xl border border-rose-900/50 bg-rose-950/40 p-4 text-sm text-rose-200"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
            >
              {analysis.error}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </main>
  );
}

function MarkdownRenderer({ markdown }: { markdown: string }) {
  const [html, setHtml] = useState<string>(""); 

  useEffect(() => {
    let cancelled = false;

    const render = async () => {
      const rawHtml = await marked.parse(markdown);
      if (cancelled) {
        return;
      }
      const sanitized = DOMPurify.sanitize(rawHtml);
      if (!cancelled) {
        setHtml(sanitized);
      }
    };

    render();

    return () => {
      cancelled = true;
    };
  }, [markdown]);

  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
