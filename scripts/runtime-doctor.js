const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
function loadEnv() {
  const file = path.join(root, '.env');
  if (!fs.existsSync(file)) return;
  fs.readFileSync(file, 'utf8').split(/\r?\n/).forEach((raw) => {
    const line = raw.trim(); const at = line.indexOf('=');
    if (!line || line.startsWith('#') || at < 1) return;
    const key = line.slice(0, at).trim();
    if (!process.env[key]) process.env[key] = line.slice(at + 1).trim().replace(/^['"]|['"]$/g, '');
  });
}
loadEnv();
function quoteForCmd(value) {
  return `"${String(value).replace(/%/g, '%%').replace(/"/g, '""')}"`;
}

function runOnce(command, args) {
  return new Promise((resolve) => {
    let output = '', error = '';
    let child;
    try {
      child = spawn(command, args, { windowsHide: true, shell: false, env: process.env });
    } catch (e) {
      resolve({ ok: false, command, code: null, error: `${e.code || 'ERROR'}: ${e.message}`, output: '' });
      return;
    }
    child.stdout.on('data', (data) => { output += data; });
    child.stderr.on('data', (data) => { output += data; });
    child.on('error', (e) => { error = `${e.code || 'ERROR'}: ${e.message}`; });
    child.on('close', (code) => resolve({ ok: code === 0 && !error, command, code, error, output: output.trim().slice(0, 300) }));
  });
}

async function run(command, args) {
  const direct = await runOnce(command, args);
  if (direct.ok || process.platform !== 'win32') return direct;
  // A Windows Node process may intermittently fail to inherit stdio for a child
  // process even while the same binary works in a terminal. Try cmd.exe once.
  const shell = await runOnce('cmd.exe', ['/d', '/s', '/c', [quoteForCmd(command), ...args.map(quoteForCmd)].join(' ')]);
  if (shell.ok) return { ...shell, command, fallback: 'cmd.exe' };
  return { ...direct, fallbackError: shell.error || `exit ${shell.code}` };
}
async function inspectRuntime() {
  const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg';
  const sibling = process.env.FFMPEG_PATH && path.join(path.dirname(process.env.FFMPEG_PATH), 'ffprobe.exe');
  const ffprobe = process.env.FFPROBE_PATH || (sibling && fs.existsSync(sibling) ? sibling : 'ffprobe');
  const python = process.env.LAODENG_ASR_PYTHON || '';
  const launcher = process.env.LAODENG_ASR_LAUNCHER || '';
  const checks = {
    node: await run(process.execPath, ['--version']),
    ffmpeg: await run(ffmpeg, ['-version']),
    ffprobe: await run(ffprobe, ['-version']),
    asrPython: python ? await run(python, ['--version']) : { ok: false, error: 'ASR Python not configured' },
    asrLauncher: launcher && fs.existsSync(launcher) ? { ok: true, command: launcher } : { ok: false, error: 'ASR launcher not configured' },
  };
  return {
    ok: checks.node.ok && checks.ffmpeg.ok && checks.ffprobe.ok,
    checks,
    hints: [
      !checks.ffmpeg.ok && 'Install FFmpeg or set FFMPEG_PATH in .env.',
      !checks.ffprobe.ok && 'Install the full FFmpeg package (including ffprobe.exe) or set FFPROBE_PATH in .env.',
      (!checks.asrPython.ok || !checks.asrLauncher.ok) && 'ASR is optional until FunClip is configured; importing an existing SRT still works.',
    ].filter(Boolean),
  };
}
if (require.main === module) inspectRuntime().then((result) => { console.log(JSON.stringify(result, null, 2)); process.exit(result.ok ? 0 : 2); });
module.exports = { inspectRuntime };
