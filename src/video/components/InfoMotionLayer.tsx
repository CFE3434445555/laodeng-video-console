import React from 'react';
import {interpolate, spring, useVideoConfig} from 'remotion';
import type {InfoMotionCard, InfoMotionSegment, InfoMotionStackItem} from '../types';

const colors = {red: '#ff4b37', green: '#43e18d', amber: '#f4b744'} as const;
const cnFont = "'Microsoft YaHei','PingFang SC',Arial,sans-serif";

const Icon: React.FC<{kind?: InfoMotionCard['icon']; color: string}> = ({kind = 'sparkle', color}) => {
  const common = {fill: 'none', stroke: color, strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
  return <svg width="23" height="23" viewBox="0 0 32 32">
    {kind === 'fire' && <path {...common} d="M18.6 3.7c.8 5-2.5 6.2-3.5 9.1-1.2-1.1-1.7-2.5-1.5-4.3-3.9 3.2-5.5 7.2-4.2 11.4 1.1 3.6 4.2 6.1 7.7 6.1 4.2 0 7.6-3.3 7.6-7.5 0-3.4-2.1-6.1-6.1-8.7z"/>}
    {kind === 'trend' && <><path {...common} d="M5 24l8-8 5 5 9-11"/><path {...common} d="M20 10h7v7"/></>}
    {kind === 'sparkle' && <path {...common} d="M16 3.5l2.2 8.3 8.3 2.2-8.3 2.2-2.2 8.3-2.2-8.3-8.3-2.2 8.3-2.2z"/>}
  </svg>;
};

const DataPanel: React.FC<{item: InfoMotionSegment; relative: number; fps: number}> = ({item, relative, fps}) => {
  const entries = (item.stackItems || []).slice(0, 7);
  const fallbackGap = Math.max(18, Math.floor((item.endFrame - item.startFrame) / Math.max(1, entries.length)));
  const motion = (entry: InfoMotionStackItem | undefined, index: number, config = {damping: 18, stiffness: 180, mass: .7}) => {
    const shownAt = entry?.startFrame ?? index * fallbackGap;
    const progress = spring({frame: relative - shownAt, fps, config});
    return {shown: relative >= shownAt, progress};
  };
  const layer = (entry: InfoMotionStackItem | undefined, index: number, content: (show: ReturnType<typeof motion>) => React.ReactNode) => entry?.text ? content(motion(entry, index)) : null;
  const slide = (show: ReturnType<typeof motion>, distance = 44) => ({opacity: show.shown ? 1 : 0, transform: `translateX(${show.shown ? (1 - show.progress) * -distance : -distance}px)`});
  return <div style={{position: 'absolute', inset: 0, zIndex: 48, pointerEvents: 'none'}}>
    <div style={{position: 'absolute', left: 74, top: 58, width: 900}}>
      <div style={{display: 'inline-flex', alignItems: 'center', gap: 11, padding: '10px 16px', borderRadius: 12, background: 'rgba(10,12,17,.74)', border: '1px solid rgba(67,225,141,.62)', boxShadow: '0 0 18px rgba(67,225,141,.16)'}}><Icon kind="sparkle" color={colors.green}/><div><div style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", letterSpacing: 4, fontWeight: 900, fontSize: 21, color: colors.green}}>{item.tagEn || 'KEYWORD SECTION'}</div><div style={{fontFamily: cnFont, fontSize: 25, fontWeight: 900, color: '#fff'}}>{item.tagZh || '本段重点'}</div></div></div>
      {layer(entries[0], 0, (show) => <div style={{...slide(show, 30), marginTop: 29, fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontWeight: 900, letterSpacing: 4, fontSize: 23, color: '#25b8ef', textShadow: '0 2px 10px rgba(0,0,0,.55)'}}>{entries[0].textEn}<span style={{fontFamily: cnFont, letterSpacing: 0, fontSize: 31, color: '#f3f5f6', marginLeft: 13}}>{entries[0].text}</span></div>)}
      {layer(entries[1], 1, (show) => <div style={{...slide(show), display: 'inline-flex', marginTop: 22, padding: '12px 20px', borderRadius: 9, background: 'rgba(214,218,221,.78)', color: '#16181d', fontFamily: cnFont, fontSize: 34, fontWeight: 900, boxShadow: '0 7px 18px rgba(0,0,0,.28)'}}>{entries[1].text}<span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontSize: 17, letterSpacing: 3, marginLeft: 13, alignSelf: 'center', color: '#34373c'}}>{entries[1].textEn}</span></div>)}
      {layer(entries[2], 2, (show) => <div style={{...slide(show, 54), marginTop: 39, fontFamily: cnFont, fontWeight: 900, fontSize: 92, lineHeight: 1.05, letterSpacing: -4, color: '#fff', textShadow: '0 4px 0 rgba(0,0,0,.3),0 13px 26px rgba(0,0,0,.38)'}}>{entries[2].text}</div>)}
      {layer(entries[3], 3, (show) => <div style={{...slide(show, 58), marginTop: 7, fontFamily: cnFont, fontWeight: 900, fontSize: 126, lineHeight: .94, letterSpacing: -6, color: colors[entries[3].color || 'red'], transform: `${slide(show, 58).transform} scale(${.86 + .14 * show.progress})`, transformOrigin: 'left center', textShadow: `0 3px 0 rgba(0,0,0,.35),0 12px 27px ${colors[entries[3].color || 'red']}a0`}}>{entries[3].text}<span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontSize: 25, letterSpacing: 5, marginLeft: 18, verticalAlign: 'middle', color: '#fff'}}>{entries[3].textEn}</span></div>)}
      {layer(entries[4], 4, (show) => <div style={{...slide(show, 36), display: 'inline-flex', marginTop: 30, padding: '12px 18px', borderRadius: 9, background: 'rgba(12,13,18,.72)', border: `1px solid ${colors[entries[4].color || 'red']}88`, color: '#fff', fontFamily: cnFont, fontWeight: 800, fontSize: 35, boxShadow: '0 5px 18px rgba(0,0,0,.3)'}}>{entries[4].text}<span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontSize: 17, letterSpacing: 3, marginLeft: 13, color: colors[entries[4].color || 'red']}}>{entries[4].textEn}</span></div>)}
      {layer(entries[5], 5, (show) => <div style={{...slide(show, 26), marginTop: 22, paddingLeft: 17, borderLeft: '5px solid rgba(255,255,255,.72)', fontFamily: cnFont, fontWeight: 800, fontSize: 31, color: 'rgba(255,255,255,.9)', textShadow: '0 3px 10px rgba(0,0,0,.5)'}}>{entries[5].text}<span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontSize: 16, letterSpacing: 3, marginLeft: 14, color: 'rgba(255,255,255,.72)'}}>{entries[5].textEn}</span></div>)}
      {layer(entries[6], 6, (show) => <div style={{...slide(show, 20), display: 'inline-flex', marginTop: 17, padding: '8px 14px', borderRadius: 8, border: `1px solid ${colors[entries[6].color || 'green']}99`, background: 'rgba(9,12,16,.7)', fontFamily: cnFont, fontWeight: 800, fontSize: 26, color: colors[entries[6].color || 'green'], textShadow: '0 2px 8px rgba(0,0,0,.5)'}}>{entries[6].text}<span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontSize: 14, letterSpacing: 3, marginLeft: 11, color: 'rgba(255,255,255,.82)'}}>{entries[6].textEn}</span></div>)}
    </div>
  </div>;
};

export const InfoMotionLayer: React.FC<{items?: InfoMotionSegment[]; frame: number}> = ({items = [], frame}) => {
  const {fps} = useVideoConfig();
  const item = items.find((entry) => frame >= entry.startFrame && frame < entry.endFrame);
  if (!item) return null;
  const relative = frame - item.startFrame;
  const enter = interpolate(relative, [0, 8], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const titleIn = spring({frame: relative, fps, config: {damping: 18, stiffness: 170, mass: .75}});
  const pop = spring({frame: relative - 10, fps, config: {damping: 13, stiffness: 220, mass: .65}});
  const pulseA = interpolate(relative, [22, 30, 40], [0, 1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pulseB = interpolate(relative, [43, 51, 62], [0, .65, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const accent = colors[item.emphasisColor || 'red'];
  const cards = item.cards || [];
  if (item.template === 'data-panel') return <DataPanel item={item} relative={relative} fps={fps} />;
  if (item.template !== 'title-cards') return null;
  return <div style={{position: 'absolute', inset: 0, zIndex: 48, pointerEvents: 'none', opacity: enter}}>
    <div style={{position: 'absolute', left: 74, top: 60, width: 800}}>
      <div style={{display: 'inline-flex', alignItems: 'center', gap: 12, padding: '12px 18px', background: 'rgba(11,12,16,.72)', border: `2px solid ${accent}88`, borderRadius: 14, boxShadow: `0 0 20px ${accent}30`}}>
        <div style={{width: 38, height: 38, borderRadius: 9, display: 'grid', placeItems: 'center', background: `${accent}1c`, border: `1px solid ${accent}88`}}><Icon kind="fire" color={accent}/></div>
        <div><div style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", letterSpacing: 4, fontWeight: 800, fontSize: 23, color: accent}}>{item.tagEn || 'KEY MESSAGE'}</div><div style={{fontFamily: cnFont, fontSize: 27, fontWeight: 800, color: '#fff'}}>{item.tagZh || '核心判断'}</div></div>
      </div>
      <div style={{marginTop: 40, color: '#fff', fontFamily: cnFont, fontWeight: 900, fontSize: 80, lineHeight: 1.08, letterSpacing: -3, opacity: titleIn, transform: `translateX(${(1 - titleIn) * -54}px)`, textShadow: '0 4px 0 rgba(0,0,0,.3),0 12px 24px rgba(0,0,0,.38)'}}>{item.title}</div>
      <div style={{fontFamily: cnFont, fontWeight: 900, color: accent, fontSize: 108, lineHeight: 1, letterSpacing: -4, marginTop: 6, opacity: interpolate(relative, [4, 11], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), transform: `translateX(${Math.max(0, 11 - relative) * -4}px) scale(${.84 + .16 * pop + .05 * pulseA + .03 * pulseB})`, transformOrigin: 'left bottom', textShadow: `0 3px 0 rgba(0,0,0,.3),0 10px 24px ${accent}a0`}}>{item.emphasis}</div>
      {item.keywordEn && <div style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontWeight: 800, color: '#fff', opacity: .9, fontSize: 22, letterSpacing: 4, marginTop: 15, textShadow: '0 2px 8px rgba(0,0,0,.45)'}}>{item.keywordEn}</div>}
      {item.support && <div style={{fontFamily: cnFont, fontWeight: 900, color: '#fff', fontSize: 52, lineHeight: 1.1, textShadow: '0 4px 0 rgba(0,0,0,.3)'}}>{item.support}</div>}
    </div>
    <div style={{position: 'absolute', left: 74, bottom: 210, display: 'flex', gap: 16, width: 1260}}>
      {cards.slice(0, 3).map((card, index) => {
        const p = interpolate(relative, [18 + index * 5, 26 + index * 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        const color = colors[card.color || 'green'];
        return <div key={`${card.label}-${index}`} style={{flex: 1, minHeight: 132, opacity: p, transform: `translateX(${46 * (1 - p)}px)`, padding: '17px 21px', borderRadius: 14, background: 'rgba(10,12,16,.78)', border: `2px solid ${color}98`, boxShadow: `0 0 20px ${color}25`}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 9, color}}><Icon kind={card.icon} color={color}/><span style={{fontFamily: "'Arial Narrow','Roboto Condensed',sans-serif", fontWeight: 800, fontSize: 18, letterSpacing: 3}}>{card.label || 'INFO'}</span></div>
          <div style={{fontFamily: cnFont, fontWeight: 900, fontSize: 40, color: '#fff', marginTop: 6, textShadow: '0 3px 0 rgba(0,0,0,.3)'}}>{card.text}</div>
        </div>;
      })}
    </div>
  </div>;
};
