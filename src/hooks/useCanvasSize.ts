import { useEffect, useRef, useState } from 'react';

export interface CanvasSize {
  width: number;
  height: number;
  dpr: number;
}

/**
 * Observes a wrapper container's CSS pixel dimensions and tracks devicePixelRatio
 * so HTML5 Canvas drawings stay razor-sharp on Retina / 2K / mobile screens.
 */
export function useCanvasSize<T extends HTMLElement = HTMLDivElement>() {
  const containerRef = useRef<T | null>(null);
  const [size, setSize] = useState<CanvasSize>({
    width: 640,
    height: 360,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
  });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) {
      return;
    }

    const measure = () => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(240, Math.round(rect.width));
      const height = Math.max(220, Math.round(rect.height));
      const dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1));

      setSize((prev) =>
        prev.width === width && prev.height === height && prev.dpr === dpr
          ? prev
          : { width, height, dpr },
      );
    };

    measure();

    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener('resize', measure);

    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  return { containerRef, ...size };
}
