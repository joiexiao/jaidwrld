import { useEffect, useRef } from "react";

const WHEEL_THRESHOLD = 40;
const WHEEL_LOCK_DURATION = 650;
const WHEEL_GESTURE_RESET_MS = 150;
const WHEEL_DIRECTION_RESET_MS = 120;
const TOUCH_THRESHOLD = 35;

type Options = {
  activeIndex: number;
  projectCount: number;
  onActiveIndexChange: (index: number) => void;
  enableWheel?: boolean;
  closing?: boolean;
  onInteract?: () => void;
};

export function useCarouselNavigation({
  activeIndex,
  projectCount,
  onActiveIndexChange,
  enableWheel = true,
  closing = false,
  onInteract,
}: Options) {
  const activeIndexRef = useRef(activeIndex);

  const wheelLockedRef = useRef(false);
  const wheelDeltaRef = useRef(0);
  const wheelTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wheelGestureTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const lastWheelTimeRef = useRef(0);

  const touchStartYRef = useRef(0);
  const touchTriggeredRef = useRef(false);

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    // Jangan izinkan pergantian active card selama collapse.
    if (!enableWheel || closing || projectCount <= 1) {
      return;
    }

    const clearWheelLock = () => {
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
        wheelTimeoutRef.current = null;
      }

      wheelLockedRef.current = false;
    };

    const scheduleWheelReset = () => {
      if (wheelGestureTimeoutRef.current) {
        clearTimeout(wheelGestureTimeoutRef.current);
      }

      wheelGestureTimeoutRef.current = setTimeout(() => {
        wheelDeltaRef.current = 0;
        wheelGestureTimeoutRef.current = null;
      }, WHEEL_GESTURE_RESET_MS);
    };

    const handleWheel = (event: WheelEvent) => {
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX)) {
        return;
      }

      event.preventDefault();

      const now = performance.now();
      const timeSinceLastWheel = now - lastWheelTimeRef.current;

      lastWheelTimeRef.current = now;

      if (wheelLockedRef.current) {
        return;
      }

      if (timeSinceLastWheel > WHEEL_DIRECTION_RESET_MS) {
        wheelDeltaRef.current = 0;
      }

      scheduleWheelReset();
      wheelDeltaRef.current += event.deltaY;

      if (Math.abs(wheelDeltaRef.current) < WHEEL_THRESHOLD) {
        return;
      }

      const direction = wheelDeltaRef.current > 0 ? 1 : -1;

      wheelDeltaRef.current = 0;
      wheelLockedRef.current = true;

      onInteract?.();

      const nextIndex =
        (activeIndexRef.current + direction + projectCount) % projectCount;

      activeIndexRef.current = nextIndex;
      onActiveIndexChange(nextIndex);

      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }

      wheelTimeoutRef.current = setTimeout(() => {
        wheelLockedRef.current = false;
        wheelTimeoutRef.current = null;
      }, WHEEL_LOCK_DURATION);
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        touchTriggeredRef.current = true;
        return;
      }

      touchStartYRef.current = event.touches[0].clientY;
      touchTriggeredRef.current = false;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        return;
      }

      const deltaY = touchStartYRef.current - event.touches[0].clientY;

      if (Math.abs(deltaY) < TOUCH_THRESHOLD) {
        return;
      }

      event.preventDefault();

      if (touchTriggeredRef.current || wheelLockedRef.current) {
        return;
      }

      touchTriggeredRef.current = true;
      wheelLockedRef.current = true;

      onInteract?.();

      const direction = deltaY > 0 ? 1 : -1;

      const nextIndex =
        (activeIndexRef.current + direction + projectCount) % projectCount;

      activeIndexRef.current = nextIndex;
      onActiveIndexChange(nextIndex);

      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }

      wheelTimeoutRef.current = setTimeout(() => {
        wheelLockedRef.current = false;
        wheelTimeoutRef.current = null;
      }, WHEEL_LOCK_DURATION);
    };

    const handleTouchEnd = () => {
      touchTriggeredRef.current = false;
    };

    window.addEventListener("wheel", handleWheel, {
      passive: false,
    });

    window.addEventListener("touchstart", handleTouchStart, {
      passive: true,
    });

    window.addEventListener("touchmove", handleTouchMove, {
      passive: false,
    });

    window.addEventListener("touchend", handleTouchEnd, {
      passive: true,
    });

    window.addEventListener("touchcancel", handleTouchEnd, {
      passive: true,
    });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
      window.removeEventListener("touchcancel", handleTouchEnd);

      clearWheelLock();

      if (wheelGestureTimeoutRef.current) {
        clearTimeout(wheelGestureTimeoutRef.current);
        wheelGestureTimeoutRef.current = null;
      }

      wheelDeltaRef.current = 0;
      touchTriggeredRef.current = false;
    };
  }, [enableWheel, closing, projectCount, onActiveIndexChange, onInteract]);

  useEffect(() => {
    return () => {
      if (wheelTimeoutRef.current) {
        clearTimeout(wheelTimeoutRef.current);
      }

      if (wheelGestureTimeoutRef.current) {
        clearTimeout(wheelGestureTimeoutRef.current);
      }
    };
  }, []);
}