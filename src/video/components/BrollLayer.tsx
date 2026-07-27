import React from 'react';
import { AbsoluteFill, Easing, interpolate, useVideoConfig } from 'remotion';
import { MediaLayer } from './MediaLayer';
import { HexGridBackground } from './HexGridBackground';
import type { BrollItem } from '../types';

const ease = Easing.bezier(.22, .8, .24, 1);
const anim = (frame: number, start: number, end: number) => interpolate(frame, [start, end], [0, 1], { easing: ease, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });

export const BrollLayer: React.FC<{ items?: BrollItem[]; frame: number; mainVideo?: string }> = ({ items = [], frame, mainVideo }) => {
  const { width, height } = useVideoConfig();
  const active = items.find((item) => frame >= item.startFrame && frame < item.endFrame);
  if (!active) return null;
  const rel = frame - active.startFrame;
  const personIn = anim(rel, 0, 20);
  const brollIn = anim(rel, 7, 25);
  const border = '2px solid rgba(32,215,255,.62)';
  const glow = '0 0 18px rgba(32,215,255,.42),0 0 48px rgba(32,215,255,.18),0 14px 42px rgba(0,0,0,.72),inset 0 0 18px rgba(32,215,255,.08)';

  if (active.layout === 'fullscreen') return <AbsoluteFill style={{zIndex:30}}>
    <div style={{position:'absolute',inset:0,opacity:brollIn,transform:`scale(${1.04-.04*brollIn})`}}><MediaLayer src={active.src} muted fit="cover" /></div>
    {mainVideo && <div style={{position:'absolute',left:width*.03,bottom:height*.06,width:width*.096,height:width*.096,borderRadius:'50%',overflow:'hidden',border,boxShadow:glow,opacity:personIn,transform:`scale(${.65+.35*personIn})`,background:'#000'}}><div style={{position:'absolute',inset:0}}><MediaLayer src={mainVideo} muted fit="cover" position="center 30%" /></div></div>}
  </AbsoluteFill>;

  if (active.layout === 'blur') return <AbsoluteFill style={{zIndex:30,pointerEvents:'none'}}>
    <div style={{position:'absolute',right:width*.02,top:'8%',width:'48%',height:'84%',borderRadius:12,overflow:'hidden',opacity:.88*brollIn,transform:`perspective(900px) rotateY(${-3*brollIn}deg) translateX(${(1-brollIn)*110}%)`,transformOrigin:'right center',WebkitMaskImage:'linear-gradient(to right,transparent 0%,#000 35%,#000 100%)',maskImage:'linear-gradient(to right,transparent 0%,#000 35%,#000 100%)'}}>
      <MediaLayer src={active.src} muted fit="cover" />
      <div style={{position:'absolute',left:0,right:0,top:0,height:1,background:'linear-gradient(90deg,transparent,rgba(32,215,255,.35),transparent)'}}/>
    </div>
  </AbsoluteFill>;

  if (active.layout === 'split') {
    const left = interpolate(personIn,[0,1],[0,width*.02]);
    const top = interpolate(personIn,[0,1],[0,height*.27]);
    const personW = interpolate(personIn,[0,1],[width,width*.24]);
    const personH = interpolate(personIn,[0,1],[height,height*.48]);
    return <AbsoluteFill style={{zIndex:30}}><HexGridBackground/>
      {mainVideo && <div style={{position:'absolute',left,top,width:personW,height:personH,overflow:'hidden',borderRadius:16*personIn,border:personIn>.1?border:'none',boxShadow:personIn>.1?glow:'none',zIndex:2}}><MediaLayer src={mainVideo} muted fit="cover" position="center 30%" /></div>}
      <div style={{position:'absolute',right:width*.015,top:height*.045,width:'72%',height:'91%',overflow:'hidden',borderRadius:16,border,boxShadow:glow,opacity:brollIn,transform:`perspective(1000px) rotateY(${-3*brollIn}deg) translateX(${(1-brollIn)*115}%)`,transformOrigin:'right center',zIndex:2}}><MediaLayer src={active.src} muted fit="contain" /></div>
    </AbsoluteFill>;
  }

  const side = active.side === 'left' ? 'left' : 'right';
  const fly = side === 'left' ? -1 : 1;
  return <AbsoluteFill style={{zIndex:30,pointerEvents:'none'}}><div style={{position:'absolute',[side]:width*.035,top:'50%',width:'36%',aspectRatio:'16 / 9',overflow:'hidden',borderRadius:16,border,boxShadow:glow,opacity:brollIn,transform:`translate(${fly*(1-brollIn)*115}%,-50%) perspective(900px) rotateY(${-fly*4*brollIn}deg)`,transformOrigin:`${side} center`,background:'#000'}}><MediaLayer src={active.src} muted fit="cover" /><div style={{position:'absolute',inset:0,boxShadow:'inset 0 0 22px rgba(32,215,255,.16)',borderRadius:14}}/></div></AbsoluteFill>;
};
