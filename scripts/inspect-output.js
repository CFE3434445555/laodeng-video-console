const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const file = path.resolve(process.argv[2] || '');
if (!fs.existsSync(file)) {
  console.error(`输出文件不存在: ${file}`);
  process.exit(1);
}
const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
const result = spawnSync(ffmpeg, ['-hide_banner', '-i', file, '-vf', 'blackdetect=d=0.4:pix_th=0.02', '-an', '-f', 'null', 'NUL'], { encoding: 'utf8' });
const text = `${result.stdout || ''}\n${result.stderr || ''}`;
const duration = text.match(/Duration:\s*([^,]+)/)?.[1] || '未知';
const video = text.match(/Video:.*?(\d{3,5}x\d{3,5}).*?(\d+(?:\.\d+)?) fps/) || [];
const black = [...text.matchAll(/black_start:([\d.]+).*?black_end:([\d.]+)/g)].map((m) => `${m[1]}-${m[2]}s`);
console.log(`文件: ${file}`);
console.log(`时长: ${duration}`);
console.log(`画面: ${video[1] || '未知'} @ ${video[2] || '未知'}fps`);
console.log(`连续黑帧: ${black.length ? black.join(', ') : '未发现'}`);
