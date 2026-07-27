import React from 'react';
import { Composition } from 'remotion';
import { HybridTemplate } from '../video/templates';
import type { TemplateProps } from '../video/types';

type RuntimeProps = TemplateProps & {
  durationInFrames?: number;
  output?: { width?: number; height?: number; fps?: number };
};

const metadata = ({ props }: { props: RuntimeProps }) => ({
  durationInFrames: props.durationInFrames || 150,
  fps: props.output?.fps || 30,
  width: props.output?.width || 1920,
  height: props.output?.height || 1080,
});

const defaults: RuntimeProps = {
  durationInFrames: 150,
  output: { width: 1920, height: 1080, fps: 30 },
  subtitles: [],
  slides: [],
  broll: [],
  keywords: [],
};

export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="V2Hybrid" component={HybridTemplate} calculateMetadata={metadata} defaultProps={defaults} />
  </>
);
