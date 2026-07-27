import React from 'react';
import { AbsoluteFill, Audio, useCurrentFrame } from 'remotion';
import { BrollLayer, InfoMotionLayer, KeywordLayer, MediaLayer, SlideLayer, SubtitleLayer } from '../../components';
import { resolveMedia } from '../../components/MediaLayer';
import type { TemplateProps } from '../../types';

export const HybridTemplate: React.FC<TemplateProps> = ({ mainVideo, audio, showAvatar = true, slides, broll, subtitles, keywords, infoMotionSegments }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ background: '#05070b' }}>
    {mainVideo && <MediaLayer src={mainVideo} muted={Boolean(audio)} fit="cover" position="center 35%" />}
    {audio && <Audio src={resolveMedia(audio)} />}
    <SlideLayer slides={slides} frame={frame} />
    <BrollLayer items={broll} frame={frame} mainVideo={showAvatar ? mainVideo : undefined} />
    <InfoMotionLayer items={infoMotionSegments} frame={frame} />
    <KeywordLayer items={keywords} frame={frame} />
    <SubtitleLayer items={subtitles} frame={frame} />
  </AbsoluteFill>;
};
