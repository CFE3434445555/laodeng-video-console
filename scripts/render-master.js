const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { build } = require('./build-render-props');
const { warmupFfmpeg } = require('./remotion-ffmpeg-warmup');

const configPath = process.argv[2];
if (!configPath) process.exit(2);
const result = build(configPath);
warmupFfmpeg();
const outputDir = path.resolve('outputs');
const stateDir = path.resolve('state');
fs.mkdirSync(outputDir, { recursive: true });
fs.mkdirSync(stateDir, { recursive: true });
const label = result.config.output.width >= 3840 ? '4k' : '2k';
const output = path.join(outputDir, `${result.config.projectId}_master_${label}.mp4`);
const cli = path.resolve('node_modules', '@remotion', 'cli', 'remotion-cli.js');
if (!fs.existsSync(cli)) process.exit(1);
const args = [
  'render', 'src/remotion/index.ts', 'V2Hybrid', output,
  `--props=${result.propsPath}`,
  '--concurrency=1',
  '--offthreadvideo-cache-size-in-bytes=268435456',
  '--media-cache-size-in-bytes=134217728',
  '--codec=h264', '--crf=18', '--log=verbose',
];
const log = fs.createWriteStream(path.join(stateDir, `${result.config.projectId}-master.log`), { flags: 'a' });
const child = spawn(process.execPath, [cli, ...args], { cwd: process.cwd(), shell: false, env: process.env });
child.stdout.pipe(process.stdout); child.stdout.pipe(log);
child.stderr.pipe(process.stderr); child.stderr.pipe(log);
child.on('close', (code) => { log.end(); process.exit(code || 0); });
