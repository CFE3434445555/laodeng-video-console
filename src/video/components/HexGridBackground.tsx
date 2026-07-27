import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';

export const HexGridBackground: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const r = 42, w = r * Math.sqrt(3), h = r * 3;
  const p = (frame % (fps * 6)) / (fps * 6);
  const points = [[0,-r],[r*.866,-r/2],[r*.866,r/2],[0,r],[-r*.866,r/2],[-r*.866,-r/2]].map(([x,y]) => `${x},${y}`).join(' ');
  return <svg width="100%" height="100%" style={{position:'absolute',inset:0,zIndex:0}}><defs><pattern id="v2-hex" width={w} height={h} patternUnits="userSpaceOnUse" patternTransform={`translate(${w*p},${h*p*.45})`}><polygon points={points} fill="none" stroke="rgba(125,150,185,.32)" strokeWidth="1.2" transform={`translate(${w/2},${r})`}/><polygon points={points} fill="none" stroke="rgba(125,150,185,.32)" strokeWidth="1.2" transform={`translate(0,${r*2.5})`}/><polygon points={points} fill="none" stroke="rgba(125,150,185,.32)" strokeWidth="1.2" transform={`translate(${w},${r*2.5})`}/></pattern></defs><rect width="100%" height="100%" fill="#080b12"/><rect width="100%" height="100%" fill="url(#v2-hex)"/></svg>;
};
