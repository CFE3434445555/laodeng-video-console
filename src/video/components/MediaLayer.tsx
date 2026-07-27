import React from 'react';
import { Img, OffthreadVideo, staticFile } from 'remotion';
import type { FitMode } from '../types';

const imagePattern = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;
const absolutePattern = /^[A-Za-z]:[\\/]/;

export const resolveMedia = (src: string) =>
  absolutePattern.test(src) || src.startsWith('/') ? src : staticFile(src);

export const MediaLayer: React.FC<{
  src: string;
  muted?: boolean;
  fit?: FitMode;
  position?: string;
  style?: React.CSSProperties;
}> = ({ src, muted = true, fit = 'cover', position = 'center', style }) => {
  const common = { width: '100%', height: '100%', objectFit: fit, objectPosition: position, ...style } as React.CSSProperties;
  const resolved = resolveMedia(src);
  return imagePattern.test(src)
    ? <Img src={resolved} style={common} />
    : <OffthreadVideo src={resolved} muted={muted} style={common} />;
};
