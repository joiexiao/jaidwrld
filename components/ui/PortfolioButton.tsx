"use client";

import {
  forwardRef,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import type { ButtonIcon, IconComponent } from "@/types/icon";
import { AnimatePresence, motion } from "framer-motion";
import { useMagnetic } from "@/hooks/use-magnetic";
import { playSound } from "@/lib/sound";
import { dismissIdleHint, isIdleHintDismissed } from "@/components/ui/idle-hints";

// Durasi label "copied" tampil sebelum balik ke hoverLabel.
const COPIED_LABEL_MS = 1500;

// Spring scale khusus tombol: damping kritikal (~2√180) supaya scale
// settle ±300ms tanpa overshoot, meniru easing cubic-bezier(.075,.82,.165,1)
// pada situs referensi, sementara translate tetap pakai spring magnet normal.
const BUTTON_SCALE_STIFFNESS = 180;
const BUTTON_SCALE_DAMPING = 27;

type PortfolioButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  | "children"
  | "onClick"
  | "onPointerEnter"
  | "onPointerMove"
  | "onPointerLeave"
  | "onPointerDown"
  | "onPointerUp"
  | "onPointerCancel"
> & {
  children?: ReactNode;
  text?: boolean;
  icon?: ButtonIcon;
  /** Posisi ikon relatif terhadap teks. Default "right". */
  iconPosition?: "left" | "right";
  colour?: "light" | "dark";
  magnetStrength?: number;
  maxOffset?: number;
  magnetScale?: number;
  /** Skala saat tombol ditekan (active). Default 0.97. */
  activeScale?: number;

  /** Tampilkan label saat tombol di-hover. Default false. */
  showHoverLabel?: boolean;

  /** Teks label yang muncul di bawah tombol. */
  hoverLabel?: string;

  /** Label yang tampil saat tombol idle; hilang saat hover/pressed. */
  idleLabel?: string;

  /** Paksa sembunyikan idleLabel (mis. menu sedang terbuka). */
  hideIdleLabel?: boolean;

  /** Label pengganti (dengan kotak) setelah tombol diklik, mis. "copied to clipboard". */
  copiedLabel?: string;

  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  sound?: "buttonclick" | "woosh" | "menubutton" | "cardflip" | "detailbutton" | "collapsed" | "none";
  onPointerEnter?: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove?: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerLeave?: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp?: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel?: (event: PointerEvent<HTMLButtonElement>) => void;
};

const PortfolioButton = forwardRef<HTMLButtonElement, PortfolioButtonProps>(
  function PortfolioButton(
    {
      children,
      text = true,
      icon = true,
      iconPosition = "right",
      colour = "light",
      disabled = false,
      type = "button",
      className = "",
      style,
      magnetStrength = 0.12,
      maxOffset = 6,
      magnetScale = 1.037,
      activeScale = 0.97,
      showHoverLabel = false,
      hoverLabel = "",
      idleLabel = "",
      hideIdleLabel = false,
      copiedLabel = "",
      onClick,

  sound = "buttonclick",
      onPointerEnter,
      onPointerMove,
      onPointerLeave,
      onPointerDown,
      onPointerUp,
      onPointerCancel,
      ...props
    },
    forwardedRef,
  ) {
    const isDisabled = disabled;

    const [isHovered, setIsHovered] = useState(false);
    const [isPressed, setIsPressed] = useState(false);
    const [isCopied, setIsCopied] = useState(false);

    // idleLabel bersifat sekali pakai per sesi: hilang setelah interaksi
    // pertama (hover/tekan/klik) dan tidak balik sampai full page refresh.
    const idleLabelKey = idleLabel.trim();
    const [hasInteracted, setHasInteracted] = useState(() =>
      idleLabelKey ? isIdleHintDismissed(idleLabelKey) : false,
    );
    const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const dismissIdleLabel = useCallback(() => {
      setHasInteracted(true);

      if (idleLabelKey) dismissIdleHint(idleLabelKey);
    }, [idleLabelKey]);

    const { ref: magnetRef, handlers: magnetHandlers } =
      useMagnetic<HTMLButtonElement>({
        disabled: isDisabled,
        magnetStrength,
        maxOffset,
        magnetScale,
        activeScale,
        scaleStiffness: BUTTON_SCALE_STIFFNESS,
        scaleDamping: BUTTON_SCALE_DAMPING,
      });

    const isCustomIcon = icon !== true && icon !== false && icon !== "only";

    const CustomIcon = isCustomIcon ? (icon as IconComponent) : null;

    const showDefaultIcon = icon === true || icon === "only";
    const showIcon = icon !== false;
    const isIconOnly = icon === "only" || (!text && icon !== false);
    const showText = text && !isIconOnly;

    // "copied" harus tampil juga saat tap (pointer touch tidak pernah menghasilkan
    // hover), jadi tidak boleh bergantung pada isHovered.
    const hasCopiedLabel = isCopied && Boolean(copiedLabel) && !isDisabled;

    const shouldShowHoverLabel =
      showHoverLabel &&
      !isDisabled &&
      (hasCopiedLabel || (Boolean(hoverLabel) && isHovered));

    const shouldShowIdleLabel =
      Boolean(idleLabel) &&
      !isDisabled &&
      !isHovered &&
      !isPressed &&
      !isCopied &&
      !hideIdleLabel &&
      !hasInteracted;

    const setButtonRef = useCallback(
      (node: HTMLButtonElement | null) => {
        magnetRef(node);

        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef, magnetRef],
    );

    useEffect(() => {
      if (!isDisabled) return;

      setIsHovered(false);
      setIsPressed(false);
    }, [isDisabled]);

    useEffect(() => {
      return () => {
        if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      };
    }, []);

    const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
      if (sound !== "none" && !isDisabled) {
        playSound(sound);
      }
      onClick?.(event);

      dismissIdleLabel();

      if (!copiedLabel) return;

      setIsCopied(true);

      if (copiedTimerRef.current) clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(
        () => setIsCopied(false),
        COPIED_LABEL_MS,
      );
    };

    const handlePointerEnter = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerEnter?.(event);

      if (isDisabled || event.pointerType === "touch") return;

      dismissIdleLabel();
      setIsHovered(true);
      magnetHandlers.onPointerEnter(event);
    };

    const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(event);
      magnetHandlers.onPointerMove(event);
    };

    const handlePointerLeave = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerLeave?.(event);

      setIsHovered(false);
      magnetHandlers.onPointerLeave(event);
    };

    const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);

      if (isDisabled || event.button !== 0) return;

      dismissIdleLabel();
      setIsPressed(true);
      magnetHandlers.onPointerDown(event);
    };

    const handlePointerUp = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerUp?.(event);

      setIsPressed(false);
      magnetHandlers.onPointerUp(event);
    };

    const handlePointerCancel = (event: PointerEvent<HTMLButtonElement>) => {
      onPointerCancel?.(event);

      setIsPressed(false);
      magnetHandlers.onPointerCancel(event);
    };

    const visualState = isDisabled
      ? "disabled"
      : isPressed
        ? "focused"
        : isHovered
          ? "hover"
          : "default";

    const colourClasses =
      colour === "light"
        ? "border-foreground/8 bg-background text-foreground"
        : "border-foreground/8 bg-foreground text-background";

    const baseClasses = [
      "portfolio-button",
      "relative inline-flex h-12 shrink-0 items-center justify-center",
      "gap-3 overflow-hidden",
      "border",
      "text-sm font-regular",
      "select-none",
      "transition-[border-radius,background-color,color,border-color,box-shadow,opacity]",
      "duration-[300ms] ease-[cubic-bezier(0.785,0.135,0.15,0.86)]",
      "focus-visible:outline-none",
      "cursor-pointer rounded-xl px-5",
      colourClasses,
      isPressed
        ? "ring-2 ring-foreground ring-offset-2 ring-offset-background"
        : "",
      isIconOnly ? "aspect-square w-12 p-0" : "",
      isDisabled ? "pointer-events-none cursor-not-allowed opacity-40" : "",
      className,
    ]
      .filter(Boolean)
      .join(" ");

    const buttonStyle: CSSProperties = {
      ...style,
      transformOrigin: "center center",
      willChange: isDisabled ? "auto" : "transform",
    };

    const iconNode = showIcon ? (
      <span className="inline-flex shrink-0 items-center justify-center text-current">
        {CustomIcon ? (
          <CustomIcon
            aria-hidden="true"
            className="block h-5 w-5 shrink-0"
            color="currentColor"
            strokeWidth={1.75}
          />
        ) : showDefaultIcon ? (
          <svg
            aria-hidden="true"
            className="block h-3.5 w-3.5 shrink-0"
            viewBox="0 0 16 16"
            fill="none"
          >
            <path
              d="M4 12L12 4M5 4H12V11"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        ) : null}
      </span>
    ) : null;

    const iconKey = CustomIcon
      ? CustomIcon.displayName || CustomIcon.name || "custom"
      : showDefaultIcon
        ? "arrow"
        : String(icon);

    const labelKey =
      typeof children === "string"
        ? children
        : children == null
          ? ""
          : "custom";

    return (
      <span className="relative inline-flex shrink-0">
        <button
          {...props}
          ref={setButtonRef}
          type={type}
          disabled={isDisabled}
          data-state={visualState}
          className={baseClasses}
          style={buttonStyle}
          onClick={handleClick}
          onPointerEnter={handlePointerEnter}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
        >
          {iconPosition === "left" && showIcon && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`${iconKey}-${colour}`}
                initial={{ opacity: 0, scale: 0.8, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.8, rotate: 6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex shrink-0 items-center justify-center"
              >
                {iconNode}
              </motion.span>
            </AnimatePresence>
          )}

          {showText && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={labelKey}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex items-center"
              >
                {children}
              </motion.span>
            </AnimatePresence>
          )}

          {iconPosition === "right" && showIcon && (
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`${iconKey}-${colour}`}
                initial={{ opacity: 0, scale: 0.8, rotate: -6 }}
                animate={{ opacity: 1, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, scale: 0.8, rotate: 6 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="inline-flex shrink-0 items-center justify-center"
              >
                {iconNode}
              </motion.span>
            </AnimatePresence>
          )}
        </button>

        <AnimatePresence>
          {shouldShowHoverLabel && (
            <motion.span
              key="hover-label"
              initial={{ opacity: 0, y: 6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  duration: 0.22,
                  ease: [0.22, 1, 0.36, 1],
                  delay: 0.08,
                },
              }}
              exit={{
                opacity: 0,
                y: -3,
                transition: {
                  duration: 0.16,
                  ease: [0.22, 1, 0.36, 1],
                },
              }}
              role={isCopied ? "status" : undefined}
              aria-live={isCopied ? "polite" : undefined}
              aria-hidden={isCopied ? undefined : "true"}
              className={`font-regular pointer-events-none absolute left-1/2 z-50 -translate-x-1/2 text-xs whitespace-nowrap ${
                isCopied
                  ? "bottom-full mb-1.5 compose:top-full compose:mt-1.5 compose:bottom-auto compose:mb-0 bg-foreground text-background border-border rounded-md border px-2 py-1 shadow-sm"
                  : "top-full mt-1.5 text-foreground/60"
              }`}
            >
              {isCopied ? copiedLabel : hoverLabel}
            </motion.span>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {shouldShowIdleLabel && (
            <motion.span
              key="idle-label"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{
                opacity: 0,
                y: 6,
                transition: {
                  duration: 0.16,
                  ease: [0.22, 1, 0.36, 1],
                },
              }}
              aria-hidden="true"
              className="font-regular text-foreground/60 pointer-events-none absolute top-full left-1/2 z-50 mt-1.5 -translate-x-1/2 text-xs whitespace-nowrap"
            >
              {idleLabel}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    );
  },
);

PortfolioButton.displayName = "PortfolioButton";

export default PortfolioButton;
