import React from 'react';
import { interpolate, useVideoConfig } from 'remotion';
import { responsiveSize, safeArea } from '../layout';
import { MediaLayer } from './MediaLayer';

export const AvatarOverlay: React.FC<{ src: string; relativeFrame: number; duration: number }> = ({ src, relativeFrame, duration }) => {
  const { width, height } = useVideoConfig();
  const safe = safeArea(width, height);
  const size = responsiveSize(width, height, 150, 190);
  const opacity = interpolate(relativeFrame, [0, 10, Math.max(10, duration - 10), duration], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'absolute', left: safe.horizontal, bottom: safe.bottom, width: size, height: size, borderRadius: '50%', overflow: 'hidden', border: '3px solid rgba(32,215,255,.75)', boxShadow: '0 8px 28px rgba(0,0,0,.6)', opacity, zIndex: 45 }}>
      <MediaLayer src={src} muted fit="cover" position="center 35%" />
    </div>
  );
};
