import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { BrollLayer, KeywordLayer, MediaLayer, SubtitleLayer } from '../../components';
import type { TemplateProps } from '../../types';

export const TalkingHeadTemplate: React.FC<TemplateProps> = ({ mainVideo, broll, subtitles, keywords }) => {
  const frame = useCurrentFrame();
  if (!mainVideo) return <AbsoluteFill style={{ background: '#000' }} />;
  return <AbsoluteFill style={{ background: '#000' }}>
    <MediaLayer src={mainVideo} muted={false} fit="cover" position="center 35%" />
    <BrollLayer items={broll} frame={frame} mainVideo={mainVideo} />
    <KeywordLayer items={keywords} frame={frame} />
    <SubtitleLayer items={subtitles} frame={frame} />
  </AbsoluteFill>;
};
