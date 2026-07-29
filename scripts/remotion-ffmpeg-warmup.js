/*
 * Persistent workaround for a Windows/Node child-process stdio issue observed
 * during long Remotion renders. It replaces the old workaround of editing
 * node_modules: every render first proves that the available ffmpeg binaries
 * can start, then falls back to cmd.exe if direct child spawning is flaky.
 */
const { execFileSync, execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

function candidates() {
  const list = [];
  if (process.env.FFMPEG_PATH) list.push(process.env.FFMPEG_PATH);
  list.push('ffmpeg');
  const renderer = path.resolve('node_modules', '@remotion', 'renderer', 'dist');
  if (fs.existsSync(renderer)) {
    for (const entry of fs.readdirSync(renderer, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('compositor-')) {
        const exe = path.join(renderer, entry.name, 'ffmpeg.exe');
        if (fs.existsSync(exe)) list.push(exe);
      }
    }
  }
  return [...new Set(list)];
}

function warmOne(command) {
  try {
    execFileSync(command, ['-version'], { stdio: 'ignore', windowsHide: true, timeout: 15000 });
    return { command, mode: 'direct' };
  } catch (directError) {
    try {
      // cmd fallback keeps the workaround in project code, not node_modules.
      execSync(`"${command}" -version`, { stdio: 'ignore', windowsHide: true, timeout: 15000 });
      return { command, mode: 'cmd-fallback' };
    } catch (shellError) {
      return { command, mode: 'failed', error: `${directError.message} | ${shellError.message}` };
    }
  }
}

function warmupFfmpeg() {
  const results = candidates().map(warmOne);
  const usable = results.filter((item) => item.mode !== 'failed');
  console.log(`[FFmpeg warmup] ${JSON.stringify(results)}`);
  if (!usable.length) throw new Error('FFmpeg warmup failed. Run npm run doctor and configure FFMPEG_PATH / FFPROBE_PATH.');
  return results;
}

module.exports = { warmupFfmpeg };
