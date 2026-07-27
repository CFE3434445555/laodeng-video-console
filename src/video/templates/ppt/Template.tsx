import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { AvatarOverlay, KeywordLayer, MediaLayer, SlideLayer, SubtitleLayer } from '../../components';
import type { TemplateProps } from '../../types';

export const PptTemplate: React.FC<TemplateProps> = ({ mainVideo, slides, subtitles, keywords }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ background: '#05070b' }}>
    {mainVideo && <MediaLayer src={mainVideo} muted={false} style={{ width: 0, height: 0, position: 'absolute' }} />}
    <SlideLayer slides={slides} frame={frame} />
    {mainVideo && <AvatarOverlay src={mainVideo} relativeFrame={frame} duration={Number.MAX_SAFE_INTEGER} />}
    <KeywordLayer items={keywords} frame={frame} />
    <SubtitleLayer items={subtitles} frame={frame} />
  </AbsoluteFill>;
};
