import React from 'react';
import { useVideoConfig } from 'remotion';
import { defaultTheme } from '../theme';
import { responsiveSize, safeArea } from '../layout';
import type { SubtitleItem } from '../types';

export const SubtitleLayer: React.FC<{ items?: SubtitleItem[]; frame: number }> = ({ items = [], frame }) => {
  const { width, height } = useVideoConfig();
  const current = items.find((item) => frame >= item.startFrame && frame < item.endFrame);
  if (!current) return null;

  const safe = safeArea(width, height);
  // 字幕视觉尺寸保持与旧版黑字一致；白字描边不应缩小字号。
  const fontSize = responsiveSize(width, height, 82, 68);

  return (
    <div style={{ position: 'absolute', left: safe.horizontal, right: safe.horizontal, bottom: safe.bottom, zIndex: 60, textAlign: 'center', pointerEvents: 'none' }}>
      <div style={{ display: 'inline-block', maxWidth: '94%', padding: '10px 22px', borderRadius: 12, background: 'rgba(78,78,78,.68)' }}>
        <div style={{ color: '#fff', fontFamily: "'得意黑','Smiley Sans','Microsoft YaHei',sans-serif", fontSize, lineHeight: 1.3, fontWeight: 900, WebkitTextStroke: `${Math.max(2, Math.round(fontSize * .065))}px #050505`, paintOrder: 'stroke fill', textShadow: '0 3px 7px rgba(0,0,0,.62)' }}>
          {current.text}
        </div>
        {current.textEn && <div style={{ marginTop: 4, color: defaultTheme.muted, fontSize: Math.round(fontSize * 0.46), fontWeight: 600 }}>{current.textEn}</div>}
      </div>
    </div>
  );
};
