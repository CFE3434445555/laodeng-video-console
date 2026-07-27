import React from 'react';
import { interpolate, spring, useVideoConfig } from 'remotion';
import { responsiveSize, safeArea } from '../layout';
import { defaultTheme } from '../theme';
import type { KeywordItem } from '../types';

export const KeywordLayer: React.FC<{ items?: KeywordItem[]; frame: number }> = ({ items = [], frame }) => {
  const { width, height, fps } = useVideoConfig();
  const item = items.find((entry) => frame >= entry.startFrame && frame < entry.endFrame);
  if (!item) return null;
  const relative = frame - item.startFrame;
  const duration = item.endFrame - item.startFrame;
  const enter = spring({ frame: relative, fps, config: { damping: 14, stiffness: 180 } });
  const exit = interpolate(relative, [Math.max(0, duration - 8), duration], [1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const safe = safeArea(width, height);
  const cinema = item.style === 'cinema';
  const fontSize = responsiveSize(width, height, cinema ? 93 : 74, cinema ? 69 : 56);
  const accent = item.color || defaultTheme.accent;
  const align = item.position || 'center';
  return (
    <div style={{ position: 'absolute', left: align === 'left' ? safe.horizontal : align === 'center' ? '50%' : undefined, right: align === 'right' ? safe.horizontal : undefined, top: safe.top, zIndex: 50, opacity: exit, transform: `${align === 'center' ? 'translateX(-50%) ' : ''}scale(${Math.max(0.2, enter)})`, transformOrigin: align === 'right' ? 'right top' : align === 'center' ? 'center top' : 'left top', pointerEvents: 'none', background: 'rgba(48,48,48,.72)', padding: '14px 28px', borderRadius: 18 }}>
      <div style={{ color: item.color || '#65efb2', fontFamily: defaultTheme.font, fontSize, fontWeight: 900, fontStyle: 'italic', letterSpacing: 2, textShadow: '0 2px 6px rgba(0,0,0,.35)' }}>{item.text}</div>
      {item.textEn && <div style={{ color: '#fff', opacity: 0.72, fontSize: Math.round(fontSize * 0.26), letterSpacing: 3, fontWeight: 700 }}>{item.textEn}</div>}
    </div>
  );
};
