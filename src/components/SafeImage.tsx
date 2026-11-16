import React, { useState } from 'react';

const unavailableImage = '/assets/images/image-unavailable.svg';

type SafeImageProps = React.ImgHTMLAttributes<HTMLImageElement>;

export function SafeImage({ src, alt, className, onLoad, ...attributes }: SafeImageProps) {
  const [loadedSource, setLoadedSource] = useState<string | null>(null);
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const source = typeof src === 'string' ? src.trim() : '';
  const failed = !source || failedSource === source;
  const displayedSource = failed ? unavailableImage : source;
  const loaded = failed || loadedSource === source;

  return (
    <img
      {...attributes}
      src={displayedSource}
      alt={failed ? 'Image unavailable' : alt || ''}
      title={failed ? 'Image unavailable' : attributes.title}
      className={`${className || ''} transition-opacity duration-200 ${loaded ? 'opacity-100' : 'opacity-0'}`}
      style={{
        ...attributes.style,
        backgroundColor: attributes.style?.backgroundColor ?? '#FFF8EE',
      }}
      onLoad={(event) => {
        if (!failed) setLoadedSource(source);
        onLoad?.(event);
      }}
      onError={() => {
        if (!failed) setFailedSource(source);
      }}
    />
  );
}
