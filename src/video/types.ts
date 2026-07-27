export type VideoMode = 'talking-head' | 'ppt' | 'hybrid';
export type FitMode = 'cover' | 'contain';
export type KeywordStyle = 'cyber' | 'cinema';

export interface TimedItem {
  startFrame: number;
  endFrame: number;
}

export interface SubtitleItem extends TimedItem {
  text: string;
  textEn?: string;
}

export interface KeywordItem extends TimedItem {
  text: string;
  textEn?: string;
  style?: KeywordStyle;
  color?: string;
  position?: 'left' | 'center' | 'right';
}

export type InfoMotionTemplate = 'title-cards' | 'data-panel';

export interface InfoMotionCard {
  label?: string;
  text: string;
  color?: 'red' | 'green' | 'amber';
  icon?: 'fire' | 'sparkle' | 'trend';
}

export interface InfoMotionStackItem {
  text: string;
  textEn?: string;
  color?: 'red' | 'green' | 'amber';
  startFrame?: number;
  endFrame?: number;
  startSec?: number;
  durationSec?: number;
}

export interface InfoMotionSegment extends TimedItem {
  template: InfoMotionTemplate;
  tagEn?: string;
  tagZh?: string;
  title?: string;
  emphasis?: string;
  keywordEn?: string;
  support?: string;
  emphasisColor?: 'red' | 'green' | 'amber';
  cards?: InfoMotionCard[];
  stackItems?: InfoMotionStackItem[];
}

export interface SlideItem extends TimedItem {
  src: string;
  fit?: FitMode;
}

export interface BrollItem extends TimedItem {
  src: string;
  layout: 'fullscreen' | 'split' | 'blur' | 'side-card';
  side?: 'left' | 'right';
}

export interface TemplateProps {
  mainVideo?: string;
  previewVideoProxy?: string;
  audio?: string;
  showAvatar?: boolean;
  slides?: SlideItem[];
  broll?: BrollItem[];
  subtitles?: SubtitleItem[];
  keywords?: KeywordItem[];
  infoMotionSegments?: InfoMotionSegment[];
  brand?: { name?: string; accent?: string };
}
