const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { build } = require('./build-render-props');
const { warmupFfmpeg } = require('./remotion-ffmpeg-warmup');

const configPath = process.argv[2];
if (!configPath) process.exit(2);

const result = build(configPath);
warmupFfmpeg();
const preview = result.config.preview || {};
const fps = result.config.output.fps;
const start = Math.round((preview.startSec || 0) * fps);
const frames = Math.max(1, Math.round((preview.durationSec || 5) * fps));
const end = start + frames - 1;
let propsPath = result.propsPath;
if (result.props.slides.length > 1 || result.props.previewVideoProxy) {
  const previewProps = {
    ...result.props,
    // 预览代理由服务端基于当前内容哈希素材即时生成，绝不会复用旧片段。
    mainVideo: result.props.previewVideoProxy || result.props.mainVideo,
    slides: result.props.slides.map((slide, index, list) => ({
      ...slide,
      startFrame: start + Math.round(index * frames / list.length),
      endFrame: start + Math.round((index + 1) * frames / list.length),
    })),
  };
  propsPath = path.join(path.dirname(result.propsPath), 'render-props-preview.json');
  fs.writeFileSync(propsPath, JSON.stringify(previewProps, null, 2));
}
const outputDir = path.resolve('outputs');
const stateDir = path.resolve('state');
fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(stateDir, { recursive: true });
const durationLabel = String(preview.durationSec || 5).replace('.', 'p');
const output = path.join(outputDir, `${result.config.projectId}_preview_${durationLabel}s.mp4`);
const marker = `${output}.cache-key`;
const previewKey = `${result.key}:slides-preview-v2`;
if (fs.existsSync(output) && fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === previewKey) {
  console.log(`缓存命中: ${output}`);
  process.exit(0);
}

const cli = path.resolve('node_modules', '@remotion', 'cli', 'remotion-cli.js');
if (!fs.existsSync(cli)) {
  console.error('缺少 node_modules。可链接或安装D盘现有Remotion依赖后再运行。');
  process.exit(1);
}

const args = [
  'render', 'src/remotion/index.ts', 'V2Hybrid', output,
  `--props=${propsPath}`,
  `--frames=${start}-${end}`,
  `--concurrency=${preview.concurrency || 1}`,
  `--scale=${(preview.width || 1920) / result.config.output.width}`,
  '--codec=h264', '--crf=20', '--log=verbose'
];
const logPath = path.join(stateDir, `${result.config.projectId}.log`);
const log = fs.createWriteStream(logPath, { flags: 'a' });
const child = spawn(process.execPath, [cli, ...args], { cwd: process.cwd(), shell: false, env: process.env });
fs.writeFileSync(path.join(stateDir, 'active-render.json'), JSON.stringify({ pid: child.pid, output, startedAt: new Date().toISOString() }, null, 2));
child.stdout.pipe(process.stdout); child.stdout.pipe(log);
child.stderr.pipe(process.stderr); child.stderr.pipe(log);
const timeout = setTimeout(() => child.kill(), (preview.timeoutSec || 600) * 1000);
child.on('close', (code) => {
  clearTimeout(timeout); log.end();
  try { fs.unlinkSync(path.join(stateDir, 'active-render.json')); } catch {}
  if (code === 0 && fs.existsSync(output)) {
    fs.writeFileSync(marker, previewKey);
    console.log(`预览完成: ${output}`);
  }
  // Remotion 偶尔会在系统中断时以 0 退出但未产生成片，必须向服务端返回失败。
  process.exit(code === 0 && fs.existsSync(output) && fs.statSync(output).size > 1024 ? 0 : 1);
});
