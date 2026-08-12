import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/utils';

type ScreenOverlayProps = {
  children: ReactNode;
  className?: string;
  /** `fixed` covers the viewport, `absolute` covers the nearest positioned parent. */
  anchor?: 'fixed' | 'absolute';
};

/** Centered full-bleed layer shared by the menu, loading, pause and death screens. */
export function ScreenOverlay({
  children,
  className,
  anchor = 'fixed',
}: ScreenOverlayProps) {
  return (
    <div
      className={cn(
        anchor,
        'inset-0 flex flex-col items-center justify-center',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Chunky drop-shadowed heading used across the game screens. */
export function PixelHeading({
  children,
  className,
  shadow = '4px 4px 0 #000',
  style,
  as: Tag = 'h1',
}: {
  children: ReactNode;
  className?: string;
  shadow?: string;
  style?: CSSProperties;
  as?: 'h1' | 'h2' | 'h3';
}) {
  return (
    <Tag className={className} style={{ textShadow: shadow, ...style }}>
      {children}
    </Tag>
  );
}
