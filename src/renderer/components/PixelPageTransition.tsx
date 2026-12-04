import React, {
  useEffect,
  useRef,
  type AnimationEvent,
  type CSSProperties,
} from 'react';

export const PIXEL_COVER_DURATION_MS = 75;
export const PIXEL_REVEAL_DURATION_MS = 110;

export type PixelTransitionDirection = 'forward' | 'backward';
export type PixelTransitionPhase = 'covering' | 'revealing';

interface PixelPageTransitionProps {
  direction: PixelTransitionDirection;
  phase: PixelTransitionPhase;
  runId: number;
  onComplete: (phase: PixelTransitionPhase, runId: number) => void;
}

export function PixelPageTransition({
  direction,
  phase,
  runId,
  onComplete,
}: PixelPageTransitionProps) {
  const completeRef = useRef(onComplete);
  const didCompleteRef = useRef(false);
  const duration = phase === 'covering'
    ? PIXEL_COVER_DURATION_MS
    : PIXEL_REVEAL_DURATION_MS;

  useEffect(() => {
    completeRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    didCompleteRef.current = false;
    const fallback = window.setTimeout(() => {
      if (didCompleteRef.current) return;
      didCompleteRef.current = true;
      completeRef.current(phase, runId);
    }, duration + 100);
    return () => window.clearTimeout(fallback);
  }, [duration, phase, runId]);

  function finish(event: AnimationEvent<HTMLDivElement>) {
    const expectedAnimation = phase === 'covering'
      ? 'pixel-transition-clock-cover'
      : 'pixel-transition-clock-reveal';
    if (
      event.currentTarget !== event.target ||
      event.animationName !== expectedAnimation ||
      didCompleteRef.current
    ) {
      return;
    }
    didCompleteRef.current = true;
    completeRef.current(phase, runId);
  }

  return (
    <div
      className={`pixel-page-transition phase-${phase} direction-${direction}`}
      data-phase={phase}
      data-run-id={runId}
      aria-hidden="true"
      style={{ '--pixel-phase-duration': `${duration}ms` } as CSSProperties}
      onAnimationEnd={finish}
    />
  );
}
