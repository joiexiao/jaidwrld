import type { Project } from "@/types/project";

export type ProjectCarouselProps = {
  /** Index project aktif (controlled oleh parent). */
  activeIndex: number;
  /** Callback saat navigasi wheel mengubah project aktif. */
  onActiveIndexChange: (index: number) => void;
  /** Fase menutup fan sebelum navigasi. */
  closing?: boolean;
  /** Morph collapse dari project: radius card mulai dari expanded. */
  morphClose?: boolean;
  /** Callback saat card aktif diklik. */
  onOpen?: () => void;
  /** Dipanggil setelah animasi collapse selesai. */
  onCollapseComplete?: () => void;
  /** Prefetch route detail saat pointer masuk card. */
  onPrefetch?: () => void;
  /** Dipanggil saat user mulai berinteraksi dengan carousel (hover/scroll/klik). */
  onInteract?: () => void;
  /** Paksa fan terbuka untuk animasi intro. */
  previewFan?: boolean;
  /** False = video ditahan (mis. selama intro Home). */
  playbackEnabled?: boolean;
  enableLayoutId?: boolean;
  enableWheel?: boolean;
  className?: string;
  projects: Project[];
  interactive?: boolean;
};

export type ProjectCardProps = {
  project: Project;
  className?: string;
  magnetStrength?: number;
  maxOffset?: number;
  magnetScale?: number;
  tilt?: number;
  expanded?: boolean;
  closing?: boolean;
  morphClose?: boolean;
  enableLayoutId?: boolean;
  onActivate?: () => void;
  onCollapseComplete?: () => void;
  onPrefetch?: () => void;
  previewFan?: boolean;
  /** False = video ditahan (mis. selama intro Home). */
  playbackEnabled?: boolean;
  showMeta?: boolean;
  /** Tampilkan back/fan card di belakang front card. */
  showBackCards?: boolean;
  /** Override lebar card (CSS length). Dipakai untuk ghost card About. */
  cardWidth?: string;
};
