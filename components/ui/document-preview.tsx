"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useSyncExternalStore,
} from "react";

import { createPortal } from "react-dom";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import Image from "next/image";

import PdfCanvasPreview from "./pdf-canvas-preview";

import {
  checkDocumentAvailability,
  closeDocumentPreview,
  documentFiles,
  getDocumentAvailabilityServerSnapshot,
  getDocumentAvailabilitySnapshot,
  getDocumentPreviewServerSnapshot,
  getDocumentPreviewSnapshot,
  openDocumentPreview,
  subscribeDocumentAvailability,
  subscribeDocumentPreview,
  type DocumentTab,
} from "@/lib/document-preview";
import {
  getPerformanceTier,
  prefersReducedMotion,
} from "@/lib/device-capability";
import { playSound } from "@/lib/sound";

const TABS: DocumentTab[] = ["cv", "portfolio"];
const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const EXIT_EASE: [number, number, number, number] = [0.4, 0, 0.2, 1];

const subscribeNoop = () => () => {};

export default function DocumentPreviewHost() {
  const preview = useSyncExternalStore(
    subscribeDocumentPreview,
    getDocumentPreviewSnapshot,
    getDocumentPreviewServerSnapshot,
  );

  const availability = useSyncExternalStore(
    subscribeDocumentAvailability,
    getDocumentAvailabilitySnapshot,
    getDocumentAvailabilityServerSnapshot,
  );

  // Snapshot beda server/client dipakai supaya portal tidak merusak hydration.
  const mounted = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );

  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const reduceMotion = useReducedMotion();
  const instant =
    Boolean(reduceMotion) ||
    prefersReducedMotion() ||
    (mounted && getPerformanceTier() === "low");

  const { open, tab, returnFocus } = preview;
  const doc = documentFiles[tab];
  const status = availability[tab];
  const isAvailable = status === "available";

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeDocumentPreview();
      return;
    }

    if (event.key !== "Tab") return;

    const panel = panelRef.current;
    if (!panel) return;

    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );

    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const inside = active instanceof Element && panel.contains(active);

    if (event.shiftKey && (active === first || !inside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !inside)) {
      event.preventDefault();
      first.focus();
    }
  }, []);

  useEffect(() => {
    if (!mounted || !open) return undefined;

    const active = document.activeElement;
    previouslyFocusedRef.current =
      active instanceof HTMLElement ? active : null;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusFrame = requestAnimationFrame(() => {
      closeButtonRef.current?.focus();
    });

    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      cancelAnimationFrame(focusFrame);
      document.removeEventListener("keydown", handleKeyDown, true);
      document.body.style.overflow = previousOverflow;

      const target = returnFocus ?? previouslyFocusedRef.current;
      if (target?.isConnected) target.focus();
    };
  }, [handleKeyDown, mounted, open, returnFocus]);

  useEffect(() => {
    if (!mounted || !open) return;

    void checkDocumentAvailability(tab);
  }, [mounted, open, tab]);

  if (!mounted) return null;

  const transition = instant ? { duration: 0 } : { duration: 0.24, ease: EASE };
  const exitTransition = instant
    ? { duration: 0 }
    : { duration: 0.42, ease: EXIT_EASE };

  return createPortal(
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          data-document-preview-root=""
          data-menu-dismiss-ignore=""
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
          initial={instant ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: exitTransition }}
          transition={transition}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) closeDocumentPreview();
          }}
          onWheel={(event) => event.stopPropagation()}
          onTouchMove={(event) => event.stopPropagation()}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            data-document-preview=""
            data-document-tab={tab}
            className="border-border bg-surface text-foreground relative flex h-[min(88svh,52rem)] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border shadow-2xl"
            initial={instant ? false : { opacity: 0, scale: 0.97, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{
              opacity: 0,
              scale: 0.97,
              y: 12,
              transition: exitTransition,
            }}
            transition={transition}
          >
            <div className="border-border flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b px-5 py-4">
              <div className="min-w-0">
                <p className="text-muted hidden text-[length:var(--text-fluid-meta)] tracking-[0.18em] uppercase sm:block">
                  Documents
                </p>
                <h2
                  id={titleId}
                  className="mt-1 text-base font-medium sm:text-lg"
                >
                  CV &amp; portfolio
                </h2>
              </div>

              <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
                <div
                  role="group"
                  aria-label="Document type"
                  className="border-border bg-background inline-flex items-center gap-1 rounded-full border p-1"
                >
                  {TABS.map((key) => {
                    const active = key === tab;

                    return (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playSound("buttonclick");
                          openDocumentPreview(key, returnFocus);
                        }}
                        className={[
                          "cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:px-5 sm:py-2 sm:text-sm",
                          "focus-visible:ring-foreground focus-visible:ring-2 focus-visible:outline-none",
                          active
                            ? "bg-foreground text-background"
                            : "text-muted hover:text-foreground",
                        ].join(" ")}
                      >
                        {documentFiles[key].label}
                      </button>
                    );
                  })}
                </div>

                <button
                  ref={closeButtonRef}
                  type="button"
                  aria-label="Close document preview"
                  onClick={() => {
                    playSound("buttonclick");
                    closeDocumentPreview();
                  }}
                  className="border-border bg-background text-foreground hover:bg-surface-2 focus-visible:ring-foreground inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:ring-2 focus-visible:outline-none"
                >
                  <X
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.75}
                  />
                </button>
              </div>
            </div>

            <div className="bg-background relative min-h-0 flex-1">
              {status === "available" ? (
                <PdfCanvasPreview key={tab} url={doc.url} title={doc.title} />
              ) : status === "checking" ? (
                <div className="text-muted flex h-full items-center justify-center px-6 text-sm">
                  Checking document…
                </div>
              ) : (
                <div className="absolute inset-0 flex items-center justify-center px-6 sm:px-10">
                  <div className="flex items-center gap-2 text-left">
                    <div
                      aria-hidden="true"
                      className="relative h-20 w-20 shrink-0 sm:h-24 sm:w-24 md:h-32 md:w-32 lg:h-40 lg:w-40 xl:h-44 xl:w-44 2xl:h-48 2xl:w-48"
                    >
                      <Image
                        src="/cat.webp"
                        alt=""
                        fill
                        sizes="(max-width: 639px) 80px, (max-width: 767px) 96px, (max-width: 1023px) 128px, (max-width: 1279px) 160px, (max-width: 1535px) 176px, 192px"
                        className="object-contain"
                      />
                    </div>

                    <div className="max-w-md min-w-0">
                      <p className="text-base font-medium md:text-lg lg:text-lg">
                        Document unavailable!
                      </p>
                      <p className="text-muted mt-1 text-[10px] sm:text-sm lg:text-sm">
                        {tab === "cv" ? (
                          <>
                            My Resume isn't available just yet, but feel free to
                            check out my{" "}
                            <a
                              href="/documents/Mujahid-Azzam-Portfolio.pdf"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium underline underline-offset-2 sm:underline-offset-4"
                            >
                              portfolio PDF
                            </a>{" "}
                            or explore the projects on this website!
                          </>
                        ) : (
                          <>
                            My Portfolio isn't available just yet, but feel free
                            to check out my{" "}
                            <a
                              href="/documents/Mujahid-Azzam-Resume.pdf"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-medium underline underline-offset-2 sm:underline-offset-4"
                            >
                              resume
                            </a>{" "}
                            or explore the projects on this website!
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t px-5 py-4">
              {isAvailable ? (
                <>
                  <a
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => playSound("buttonclick")}
                    className="text-muted hover:text-foreground focus-visible:ring-foreground text-sm underline-offset-4 transition-colors hover:underline focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Open in new tab
                  </a>

                  <a
                    data-document-download=""
                    href={doc.url}
                    download={doc.download}
                    onClick={() => playSound("buttonclick")}
                    className="bg-foreground text-background focus-visible:ring-foreground focus-visible:ring-offset-surface inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                  >
                    Download {tab === "cv" ? "CV" : "Portfolio PDF"}
                  </a>
                </>
              ) : (
                <span
                  data-document-download=""
                  aria-disabled="true"
                  className="border-border bg-background text-muted inline-flex h-11 cursor-not-allowed items-center justify-center rounded-full border px-5 text-sm font-medium opacity-60"
                >
                  Document unavailable
                </span>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
