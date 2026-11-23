/**
 * document-preview.ts — state singleton untuk modal preview CV & portfolio.
 *
 * Dipakai oleh opsi menu statis di `content/contact.ts` dan di-consume oleh
 * `DocumentPreviewHost`. Pola ini mengikuti `lanyard-motion.ts`: satu host,
 * listener ringan, tanpa context provider di tiap halaman.
 */

export type DocumentTab = "cv" | "portfolio";

export const documentFiles = {
  cv: {
    label: "CV",
    title: "Curriculum Vitae",
    url: "/documents/cv.pdf",
    download: "Mujahid-Azzam-CV.pdf",
  },
  portfolio: {
    label: "Portfolio",
    title: "Portfolio",
    url: "/documents/Mujahid-Azzam-Portfolio.pdf",
    download: "Mujahid-Azzam-Portfolio.pdf",
  },
} as const;

export type DocumentPreviewState = {
  open: boolean;
  tab: DocumentTab;
  returnFocus: HTMLElement | null;
};

type Listener = (state: DocumentPreviewState) => void;

const SERVER_STATE: DocumentPreviewState = {
  open: false,
  tab: "cv",
  returnFocus: null,
};

let state: DocumentPreviewState = SERVER_STATE;
const listeners = new Set<Listener>();

const emit = (next: DocumentPreviewState) => {
  state = next;
  listeners.forEach((listener) => listener(state));
};

export function getDocumentPreviewSnapshot(): DocumentPreviewState {
  return state;
}

export function getDocumentPreviewServerSnapshot(): DocumentPreviewState {
  return SERVER_STATE;
}

/**
 * `returnFocus` diisi MenuButton dari trigger menu supaya fokus bisa balik
 * setelah modal tutup, walaupun opsi menu sudah unmount.
 */
export function openDocumentPreview(
  tab: DocumentTab = "cv",
  returnFocus: HTMLElement | null = null,
): void {
  emit({
    open: true,
    tab,
    returnFocus: returnFocus ?? state.returnFocus,
  });
}

export function closeDocumentPreview(): void {
  emit({ ...state, open: false });
}

export function subscribeDocumentPreview(listener: Listener): () => void {
  listeners.add(listener);
  listener(state);

  return () => {
    listeners.delete(listener);
  };
}

export type DocumentAvailability = "checking" | "available" | "missing";

export type DocumentAvailabilityState = Record<
  DocumentTab,
  DocumentAvailability
>;

type AvailabilityListener = (state: DocumentAvailabilityState) => void;

const SERVER_AVAILABILITY: DocumentAvailabilityState = {
  cv: "checking",
  portfolio: "checking",
};

let availability: DocumentAvailabilityState = SERVER_AVAILABILITY;
const availabilityListeners = new Set<AvailabilityListener>();
const pendingChecks = new Map<DocumentTab, Promise<void>>();

const setAvailability = (
  tab: DocumentTab,
  next: DocumentAvailability,
): void => {
  if (availability[tab] === next) return;

  availability = { ...availability, [tab]: next };
  availabilityListeners.forEach((listener) => listener(availability));
};

export function getDocumentAvailabilitySnapshot(): DocumentAvailabilityState {
  return availability;
}

export function getDocumentAvailabilityServerSnapshot(): DocumentAvailabilityState {
  return SERVER_AVAILABILITY;
}

export function subscribeDocumentAvailability(
  listener: AvailabilityListener,
): () => void {
  availabilityListeners.add(listener);
  listener(availability);

  return () => {
    availabilityListeners.delete(listener);
  };
}

/**
 * HEAD check murah untuk membedakan file benar-benar ada vs iframe 404.
 * Cache only "available": status "missing" sengaja dicek ulang saat modal
 * dibuka lagi, jadi file yang baru ditaruh tidak perlu hard refresh.
 */
export function checkDocumentAvailability(tab: DocumentTab): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (availability[tab] === "available") return Promise.resolve();

  const pending = pendingChecks.get(tab);
  if (pending) return pending;

  setAvailability(tab, "checking");

  const check = fetch(documentFiles[tab].url, {
    method: "HEAD",
    cache: "no-store",
  })
    .then((response) => {
      setAvailability(tab, response.ok ? "available" : "missing");
    })
    .catch(() => {
      setAvailability(tab, "missing");
    })
    .finally(() => {
      pendingChecks.delete(tab);
    });

  pendingChecks.set(tab, check);
  return check;
}
