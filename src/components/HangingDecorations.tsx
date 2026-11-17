import { SafeImage } from './SafeImage';
import type { CSSProperties } from 'react';
import { useSiteMedia } from './SiteMediaProvider';

export type HangingDecorationPlacement = 'upper-left' | 'upper-right' | 'upper-right-inner';

export interface HangingDecorationProps {
  placement: HangingDecorationPlacement;
  size: string;
  stringLength: string;
}

interface HangingDecorationsProps {
  page: 'home' | 'store' | 'story' | 'visit';
}

export function HangingDecoration({ placement, size, stringLength }: HangingDecorationProps) {
  const media = useSiteMedia('hangingOrnament');
  return (
    <div
      className={`hanging-decoration hanging-decoration--${placement}`}
      style={{
        '--lantern-size': size,
        '--string-length': stringLength,
      } as CSSProperties}
      aria-hidden="true"
    >
      <span className="hanging-decoration__string" />
      <SafeImage
        className="hanging-decoration__lantern"
        src={media.url}
        alt=""
        draggable={false}
        style={{ backgroundColor: 'transparent', objectPosition: media.objectPosition }}
      />
    </div>
  );
}

export function HangingDecorations({ page }: HangingDecorationsProps) {
  return (
    <div className={`hanging-decorations hanging-decorations--${page}`} aria-hidden="true">
      <HangingDecoration
        placement="upper-left"
        size="clamp(24px, 3.3vw, 50px)"
        stringLength="clamp(5px, 2.2vw, 30px)"
      />
      <HangingDecoration
        placement="upper-right"
        size="clamp(23px, 3.1vw, 46px)"
        stringLength="clamp(6px, 2.7vw, 36px)"
      />
      <HangingDecoration
        placement="upper-right-inner"
        size="clamp(21px, 2.8vw, 41px)"
        stringLength="clamp(10px, 3.6vw, 48px)"
      />
    </div>
  );
}
