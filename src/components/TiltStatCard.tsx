import React, { useRef } from 'react';

export type StatCardTone = 'primary' | 'success' | 'info' | 'warning' | 'danger';

interface TiltStatCardProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ size?: number; className?: string; 'aria-hidden'?: boolean }>;
  tone: StatCardTone;
  index?: number;
  compact?: boolean;
  valueToneClass?: string;
}

const ICON_WELL_CLASSES: Record<StatCardTone, string> = {
  primary: 'bg-primary-container/90 text-primary border border-primary/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
  success: 'bg-success-container/95 text-success border border-success/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
  info: 'bg-primary-container/90 text-brand-blue border border-brand-blue/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
  warning: 'bg-warning-container/95 text-warning border border-warning/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
  danger: 'bg-error-container/95 text-error border border-error/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]',
};

const TILT_TONE_CLASS: Record<StatCardTone, string> = {
  primary: 'tilt-card-primary',
  success: 'tilt-card-success',
  info: 'tilt-card-info',
  warning: 'tilt-card-warning',
  danger: 'tilt-card-danger',
};

const MAX_TILT_DEG = 4.5;

export function TiltStatCard({
  label,
  value,
  icon: Icon,
  tone,
  index = 0,
  compact = false,
  valueToneClass,
}: TiltStatCardProps) {
  const cardRef = useRef<HTMLElement | null>(null);
  const frameRef = useRef<number | null>(null);

  const resetTilt = () => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--gx', '50%');
    el.style.setProperty('--gy', '0%');
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (typeof window !== 'undefined') {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    }
    const el = cardRef.current;
    if (!el) return;

    const clientX = e.clientX;
    const clientY = e.clientY;

    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
    }

    frameRef.current = requestAnimationFrame(() => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const relX = (clientX - rect.left) / rect.width;
      const relY = (clientY - rect.top) / rect.height;
      const clampedX = Math.max(0, Math.min(1, relX));
      const clampedY = Math.max(0, Math.min(1, relY));

      const rotateY = (clampedX - 0.5) * (MAX_TILT_DEG * 2);
      const rotateX = (0.5 - clampedY) * (MAX_TILT_DEG * 2);

      el.style.setProperty('--rx', `${rotateX.toFixed(2)}deg`);
      el.style.setProperty('--ry', `${rotateY.toFixed(2)}deg`);
      el.style.setProperty('--gx', `${(clampedX * 100).toFixed(1)}%`);
      el.style.setProperty('--gy', `${(clampedY * 100).toFixed(1)}%`);
    });
  };

  return (
    <div
      className="tilt-perspective animate-stagger h-full"
      style={{ '--stagger-index': index } as React.CSSProperties}
    >
      <article
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={resetTilt}
        onPointerCancel={resetTilt}
        className={`tilt-card ${TILT_TONE_CLASS[tone]} h-full rounded-md ${
          compact ? 'p-gutter-md' : 'p-gutter-md lg:p-gutter-lg'
        } flex flex-col justify-between gap-gutter-sm select-none cursor-default`}
      >
        <div className="tilt-card-content flex flex-col justify-between gap-gutter-sm h-full">
          <header className="flex items-center justify-between gap-gutter-xs">
            <h2 className="font-label text-label-md text-on-surface-variant">{label}</h2>
            <span
              className={`${
                compact ? 'w-8 h-8' : 'w-9 h-9'
              } rounded-sm inline-flex items-center justify-center shrink-0 transition-transform duration-200 ${ICON_WELL_CLASSES[tone]}`}
              aria-hidden="true"
            >
              <Icon size={compact ? 16 : 18} aria-hidden={true} />
            </span>
          </header>
          <p
            className={`font-display ${
              compact ? 'text-display-md-mobile' : 'text-display-md-mobile lg:text-display-md'
            } tabular-nums leading-none ${valueToneClass ?? 'text-on-surface'}`}
          >
            {value}
          </p>
        </div>
      </article>
    </div>
  );
}
