import React from 'react';
import { AbsoluteFill } from 'remotion';
import { MediaLayer } from './MediaLayer';
import type { SlideItem } from '../types';

export const SlideLayer: React.FC<{ slides?: SlideItem[]; frame: number }> = ({ slides = [], frame }) => {
  const active = slides.find((slide) => frame >= slide.startFrame && frame < slide.endFrame);
  if (!active) return null;
  return <AbsoluteFill style={{ background: '#05070b' }}><MediaLayer src={active.src} fit={active.fit || 'contain'} /></AbsoluteFill>;
};
