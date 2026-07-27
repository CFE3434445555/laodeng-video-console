const fs = require('fs');
const path = require('path');

const required = [
  'src/video/types.ts',
  'src/video/layout.ts',
  'src/video/components/MediaLayer.tsx',
  'src/video/components/SubtitleLayer.tsx',
  'src/video/components/KeywordLayer.tsx',
  'src/video/components/AvatarOverlay.tsx',
  'src/video/components/SlideLayer.tsx',
  'src/video/components/BrollLayer.tsx',
  'src/video/templates/talking-head/Template.tsx',
  'src/video/templates/ppt/Template.tsx',
  'src/video/templates/hybrid/Template.tsx'
];

const missing = required.filter((file) => !fs.existsSync(path.resolve(file)));
if (missing.length) {
  console.error('组件库缺少文件:');
  missing.forEach((file) => console.error(`- ${file}`));
  process.exit(1);
}

const forbidden = ['chapter'];
const sources = required.map((file) => fs.readFileSync(path.resolve(file), 'utf8')).join('\n');
const hits = forbidden.filter((word) => sources.includes(word));
if (hits.length) {
  console.error(`发现已废弃内容: ${hits.join(', ')}`);
  process.exit(1);
}

console.log(`组件库静态检查通过: ${required.length} 个核心文件`);
