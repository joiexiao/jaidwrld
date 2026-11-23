"use client";

import { useEffect, useRef, useState } from "react";

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";

const MAX_DPR = 2;
const ROOT_MARGIN = "600px 0px";

type LoadingTask = {
  promise: Promise<PDFDocumentProxy>;
  destroy: () => Promise<void>;
};

let workerConfigured = false;

function configureWorker(GlobalWorkerOptions: { workerSrc: string }) {
  if (workerConfigured) return;
  GlobalWorkerOptions.workerSrc = new URL(
    "pdfjs-dist/build/pdf.worker.min.mjs",
    import.meta.url,
  ).toString();
  workerConfigured = true;
}

type PdfPageProps = {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  rootRef: React.RefObject<HTMLDivElement | null>;
};

function PdfPage({ pdf, pageNumber, rootRef }: PdfPageProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { root: rootRef.current, rootMargin: ROOT_MARGIN },
    );

    observer.observe(wrapper);
    return () => observer.disconnect();
  }, [rootRef]);

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return undefined;

    const measure = () => {
      const styles = getComputedStyle(wrapper);
      const padding =
        parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      setWidth(Math.max(0, wrapper.clientWidth - padding));
    };
    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(wrapper);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || width <= 0) return undefined;

    let cancelled = false;

    const render = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const base = page.getViewport({ scale: 1 });
        const scale = width / base.width;
        const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
        const viewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(base.width * scale)}px`;
        canvas.style.height = `${Math.floor(base.height * scale)}px`;

        const task = page.render({ canvas, viewport });
        renderTaskRef.current = task;
        await task.promise;
      } catch (error) {
        if (
          !cancelled &&
          !(error instanceof Error && error.name === "RenderingCancelledException")
        ) {
          console.error("Failed to render PDF page", error);
        }
      }
    };

    void render();

    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
      renderTaskRef.current = null;
    };
  }, [pdf, pageNumber, visible, width]);

  return (
    <div ref={wrapperRef} className="flex w-full justify-center px-3 py-3">
      <canvas ref={canvasRef} className="block h-auto max-w-full" />
    </div>
  );
}

type PdfCanvasPreviewProps = {
  url: string;
  title: string;
};

export default function PdfCanvasPreview({
  url,
  title,
}: PdfCanvasPreviewProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let loadingTask: LoadingTask | null = null;

    const load = async () => {
      try {
        const { getDocument, GlobalWorkerOptions } = await import("pdfjs-dist");
        configureWorker(GlobalWorkerOptions);
        if (cancelled) return;

        loadingTask = getDocument({ url });
        const document = await loadingTask.promise;
        if (cancelled) return;

        setPdf(document);
        setPageCount(document.numPages);
        setFailed(false);
      } catch {
        if (!cancelled) setFailed(true);
      }
    };

    void load();

    return () => {
      cancelled = true;
      if (loadingTask) void loadingTask.destroy();
    };
  }, [url]);

  return (
    <div
      ref={scrollRef}
      aria-label={`${title} preview`}
      className="absolute inset-0 overflow-y-auto"
    >
      {failed ? (
        <div className="flex h-full items-center justify-center px-6 text-sm text-muted">
          Failed to load document preview.
        </div>
      ) : pdf ? (
        Array.from({ length: pageCount }, (_, index) => index + 1).map(
          (pageNumber) => (
            <PdfPage
              key={`${url}-${pageNumber}`}
              pdf={pdf}
              pageNumber={pageNumber}
              rootRef={scrollRef}
            />
          ),
        )
      ) : (
        <div className="flex h-full items-center justify-center px-6 text-sm text-muted">
          Loading document…
        </div>
      )}
    </div>
  );
}
