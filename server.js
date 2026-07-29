const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn, execFileSync, execSync } = require('child_process');
const { loadProjectConfig, validateProjectConfig } = require('./src/core/project-config');
const { inspectRuntime } = require('./scripts/runtime-doctor');

const PORT = Number(process.env.PORT || 5683);
const ROOT = __dirname;
function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;
  fs.readFileSync(filePath, 'utf8').split(/\r?\n/).forEach((line) => {
    const text = line.trim();
    if (!text || text.startsWith('#')) return;
    const index = text.indexOf('=');
    if (index < 1) return;
    const key = text.slice(0, index).trim();
    const value = text.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
    if (!process.env[key]) process.env[key] = value;
  });
}
loadDotEnv(path.join(ROOT, '.env'));
const PUBLIC = path.join(ROOT, 'public');
const RUNTIME_DIR = path.resolve(process.env.LAODENG_RUNTIME_DIR || path.join(ROOT, '.runtime'));
const TEMP_DIR = path.resolve(process.env.LAODENG_TEMP_DIR || path.join(RUNTIME_DIR, 'tmp'));
const FFMPEG_BIN = process.env.FFMPEG_PATH || 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_PATH || 'ffprobe';
const jobs = new Map();
const ASR_PYTHON = process.env.LAODENG_ASR_PYTHON || '';
const ASR_LAUNCHER = process.env.LAODENG_ASR_LAUNCHER || '';
const MODELSCOPE_CACHE = process.env.MODELSCOPE_CACHE || path.join(RUNTIME_DIR, 'modelscope-cache');
let asrQueue = Promise.resolve();

function pickFolder() {
  return new Promise((resolve, reject) => {
    const script = "Add-Type -AssemblyName System.Windows.Forms; $d=New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description='选择PPT图片文件夹'; if($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK){[Console]::OutputEncoding=[Text.Encoding]::UTF8; Write-Output $d.SelectedPath}";
    const child = spawn('powershell.exe', ['-NoProfile', '-STA', '-Command', script], { windowsHide: false });
    let output = '', error = '';
    child.stdout.on('data', (data) => { output += data.toString(); });
    child.stderr.on('data', (data) => { error += data.toString(); });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(output.trim()) : reject(new Error(error || `目录选择器退出码 ${code}`)));
  });
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 1024 * 1024) reject(new Error('请求内容过大'));
    });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); } catch { reject(new Error('JSON格式错误')); }
    });
    req.on('error', reject);
  });
}

function readBinary(req, limit = 40 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('单张图片不能超过40MB'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function safeName(value) {
  return path.basename(value).replace(/[^A-Za-z0-9._-]/g, '_');
}

function runAsr(mediaPath, outputDir) {
  const task = () => new Promise((resolve, reject) => {
    if (!ASR_PYTHON || !ASR_LAUNCHER || !fs.existsSync(ASR_PYTHON) || !fs.existsSync(ASR_LAUNCHER)) {
      reject(new Error('语音识别尚未配置。请在 .env 中填写 LAODENG_ASR_PYTHON 和 LAODENG_ASR_LAUNCHER，或先导入已有 SRT 字幕。'));
      return;
    }
    fs.mkdirSync(outputDir, { recursive: true });
    const child = spawn(ASR_PYTHON, [ASR_LAUNCHER, mediaPath, '--output_dir', outputDir], {
      windowsHide: true,
      shell: false,
      env: {
        ...process.env,
        MODELSCOPE_CACHE,
        PYTHONIOENCODING: 'utf-8',
        PYTHONUTF8: '1',
        TMP: TEMP_DIR,
        TEMP: TEMP_DIR,
      },
    });
    let logs = '';
    const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-12000); };
    child.stdout.on('data', collect);
    child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(logs) : reject(new Error(`语音识别失败（退出码 ${code}）\n${logs}`)));
  });
  const queued = asrQueue.then(task, task);
  asrQueue = queued.catch(() => {});
  return queued;
}

function sourceSignature(file) {
  const stat = fs.statSync(file);
  return { path: path.resolve(file).toLowerCase(), size: stat.size, mtimeMs: Math.round(stat.mtimeMs) };
}

function sameSource(metaPath, file) {
  try {
    const cached = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    const current = sourceSignature(file);
    return cached.path === current.path && cached.size === current.size && cached.mtimeMs === current.mtimeMs;
  } catch { return false; }
}

function quoteForCmd(value) {
  // Keep the fallback shell command safe for ordinary Windows paths with spaces.
  return `"${String(value).replace(/%/g, '%%').replace(/"/g, '""')}"`;
}

function parseDuration(output) {
  const duration = Number(String(output || '').trim());
  if (!Number.isFinite(duration) || duration <= 0) throw new Error(`ffprobe returned an invalid duration: ${String(output || '').trim()}`);
  return duration;
}

function probeDurationFallback(mediaPath) {
  const args = ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mediaPath];
  const options = { encoding: 'utf8', windowsHide: true, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] };
  const failures = [];

  // Some Windows Node builds lose inherited stdio handles after long-running jobs.
  // These two fallbacks intentionally mirror the stable paths used by the installer.
  try {
    return parseDuration(execFileSync(FFPROBE_BIN, args, options));
  } catch (error) {
    failures.push(`execFileSync: ${error.message}`);
  }
  const commandLine = [quoteForCmd(FFPROBE_BIN), ...args.map(quoteForCmd)].join(' ');
  try {
    return parseDuration(execSync(commandLine, options));
  } catch (error) {
    failures.push(`execSync: ${error.message}`);
  }
  throw new Error(failures.join('\n'));
}

function probeDuration(mediaPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(FFPROBE_BIN, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mediaPath], {
      windowsHide: true,
      env: process.env,
    });
    let output = '', errors = '', spawnError = '';
    child.stdout.on('data', (chunk) => { output += chunk.toString(); });
    child.stderr.on('data', (chunk) => { errors += chunk.toString(); });
    child.on('error', (error) => { spawnError = `${error.code || 'ERROR'}: ${error.message}`; });
    child.on('close', (code) => {
      if (code === 0 && !spawnError) {
        try { return resolve(parseDuration(output)); } catch (error) { errors = `${errors}\n${error.message}`; }
      }
      try {
        return resolve(probeDurationFallback(mediaPath));
      } catch (fallbackError) {
        return reject(new Error(`ffprobe failed for ${mediaPath}\ncommand: ${FFPROBE_BIN}\nexit: ${code}\n${spawnError || errors || 'ffprobe returned no output'}\n--- Windows fallbacks ---\n${fallbackError.message}`));
      }
    });
  });
}

function runRoughCut(mediaPath, deletions, outputPath, duration) {
  return new Promise((resolve, reject) => {
    const merged = deletions
      .map((item) => ({ start: Math.max(0, Number(item.start) || 0), end: Math.min(duration, Number(item.end) || 0) }))
      .filter((item) => item.end > item.start)
      .sort((a, b) => a.start - b.start)
      .reduce((list, item) => {
        const last = list[list.length - 1];
        if (last && item.start <= last.end) last.end = Math.max(last.end, item.end);
        else list.push({ ...item });
        return list;
      }, []);
    const keep = [];
    let cursor = 0;
    for (const item of merged) {
      if (item.start > cursor) keep.push({ start: cursor, end: item.start });
      cursor = Math.max(cursor, item.end);
    }
    if (cursor < duration) keep.push({ start: cursor, end: duration });
    if (!keep.length) return reject(new Error('删除范围覆盖了整个视频'));
    const filters = [];
    keep.forEach((item, index) => {
      filters.push(`[0:v]trim=start=${item.start}:end=${item.end},setpts=PTS-STARTPTS[v${index}]`);
      filters.push(`[0:a]atrim=start=${item.start}:end=${item.end},asetpts=PTS-STARTPTS[a${index}]`);
    });
    filters.push(`${keep.map((_, index) => `[v${index}][a${index}]`).join('')}concat=n=${keep.length}:v=1:a=1[outv][outa]`);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const child = spawn(FFMPEG_BIN, ['-y', '-i', mediaPath, '-filter_complex', filters.join(';'), '-map', '[outv]', '-map', '[outa]', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '192k', outputPath], {
      windowsHide: true,
      env: { ...process.env, TMP: TEMP_DIR, TEMP: TEMP_DIR },
    });
    let logs = '';
    const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-10000); };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve({ outputPath, keep }) : reject(new Error(`粗剪失败（退出码 ${code}）\n${logs}`)));
  });
}

function mergeVideos(files, outputPath, listPath) {
  return new Promise((resolve, reject) => {
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const listContent = files.map((file) => `file '${String(file).replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n');
    fs.writeFileSync(listPath, listContent, 'utf8');
    const child = spawn(FFMPEG_BIN, ['-y', '-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', outputPath], {
      windowsHide: true,
      env: { ...process.env, TMP: TEMP_DIR, TEMP: TEMP_DIR },
    });
    let logs = '';
    const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-8000); };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(outputPath) : reject(new Error(`合并失败（退出码 ${code}）\n${logs}`)));
  });
}

function createPreviewProxy(inputPath, outputPath) {
  return new Promise((resolve, reject) => {
    if (fs.existsSync(outputPath) && fs.statSync(outputPath).mtimeMs >= fs.statSync(inputPath).mtimeMs) return resolve(outputPath);
    fs.mkdirSync(path.dirname(outputPath), { recursive: true });
    const child = spawn(FFMPEG_BIN, ['-y', '-i', inputPath, '-vf', 'scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', outputPath], {
      windowsHide: true,
      env: { ...process.env, TMP: TEMP_DIR, TEMP: TEMP_DIR },
    });
    let logs = '';
    const collect = (chunk) => { logs = (logs + chunk.toString()).slice(-8000); };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(outputPath) : reject(new Error(`代理视频生成失败（退出码 ${code}）\n${logs}`)));
  });
}

function materialize(file, projectId) {
  if (!file || !path.isAbsolute(file)) return file;
  if (!fs.existsSync(file)) throw new Error(`素材不存在: ${file}`);
  const dir = path.join(PUBLIC, 'assets', projectId);
  fs.mkdirSync(dir, { recursive: true });
  // 不能只按原始文件名缓存：不同章节常见同名 11.mp4 / 22.mp4，
  // 会导致新项目误用上一期视频自带的音轨。内容哈希使每份素材有唯一资产名。
  const digest = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 12);
  const ext = path.extname(file);
  const base = safeName(path.basename(file, ext));
  const target = path.join(dir, `${base}-${digest}${ext}`);
  if (!fs.existsSync(target)) {
    try { fs.linkSync(file, target); } catch { fs.copyFileSync(file, target); }
  }
  return `assets/${projectId}/${path.basename(target)}`;
}

function prepareConfig(input) {
  const config = JSON.parse(JSON.stringify(input));
  const id = config.projectId;
  config.inputs.mainVideo = materialize(config.inputs.mainVideo, id);
  // 预览代理历史上会在换片段后残留，造成“画面上一段、字幕下一段”。
  // 当前阶段正确性优先：720 预览始终使用当前主视频，暂不复用粗剪代理。
  config.inputs.previewVideoProxy = '';
  config.inputs.audio = materialize(config.inputs.audio, id);
  config.inputs.broll = (config.inputs.broll || []).filter(Boolean).map((entry) => typeof entry === 'string' ? materialize(entry, id) : ({ ...entry, src: materialize(entry.src, id) }));
  config.inputs.slides = (config.inputs.slides || []).filter(Boolean).map((file) => materialize(file, id));
  return config;
}

function serveFile(req, res) {
  const requestPath = req.url === '/' ? '/index.html' : decodeURIComponent(req.url.split('?')[0]);
  const file = path.resolve(PUBLIC, `.${requestPath}`);
  if (!file.startsWith(path.resolve(PUBLIC)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  const ext = path.extname(file).toLowerCase();
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  if (path.basename(file) === 'index.html') {
    const html = fs.readFileSync(file, 'utf8')
      .replace('<head>', '<head><link rel="stylesheet" href="/fonts.css"><link rel="stylesheet" href="/wizard.css">')
      .replace('</body>', '<script src="/quality-options.js"></script><script src="/unified-mode.js"></script><script src="/asr-console.js"></script><script src="/rough-cut.js"></script><script src="/wizard-ui.js"></script><script src="/info-motion.js"></script></body>');
    res.writeHead(200, { 'Content-Type': types['.html'], 'Cache-Control': 'no-store' });
    res.end(html); return;
  }
  res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}

async function api(req, res) {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  if (req.method === 'GET' && url.pathname === '/api/health') {
    const runtime = await inspectRuntime();
    return json(res, runtime.ok ? 200 : 503, { ...runtime, version: '0.2.0-dev', port: PORT });
  }
  if (req.method === 'GET' && url.pathname === '/api/templates') return json(res, 200, { templates: [
    { id: 'talking-head', label: '口播主导' }, { id: 'ppt', label: 'PPT主导' }, { id: 'hybrid', label: '混合模式' }
  ] });
  if (req.method === 'GET' && url.pathname === '/api/modules') {
    return json(res, 200, JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'web', 'module-manifest.json'), 'utf8')));
  }
  if (req.method === 'POST' && url.pathname === '/api/folders/pick') {
    const folder = await pickFolder();
    return folder ? json(res, 200, { ok: true, folder }) : json(res, 400, { error: '未选择文件夹' });
  }
  if (req.method === 'POST' && url.pathname === '/api/slides/scan') {
    const body = await readBody(req);
    const folder = String(body.folder || '').trim();
    if (!path.isAbsolute(folder) || !fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
      return json(res, 400, { error: 'PPT图片文件夹不存在' });
    }
    const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp']);
    const files = fs.readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && allowed.has(path.extname(entry.name).toLowerCase()))
      .map((entry) => path.join(folder, entry.name))
      .sort((a, b) => path.basename(a).localeCompare(path.basename(b), 'zh-CN', { numeric: true, sensitivity: 'base' }));
    return json(res, 200, { ok: true, folder, count: files.length, files });
  }
  if (req.method === 'POST' && url.pathname === '/api/slides/upload') {
    const projectId = safeName(url.searchParams.get('projectId') || 'ppt');
    const fileName = safeName(url.searchParams.get('name') || 'slide.png');
    const allowed = new Set(['.png', '.jpg', '.jpeg', '.webp']);
    if (!allowed.has(path.extname(fileName).toLowerCase())) {
      return json(res, 400, { error: '仅支持 PNG、JPG、JPEG、WEBP 图片' });
    }
    const data = await readBinary(req);
    const dir = path.join(PUBLIC, 'uploads', projectId);
    fs.mkdirSync(dir, { recursive: true });
    const target = path.join(dir, fileName);
    fs.writeFileSync(target, data);
    return json(res, 200, { ok: true, file: `uploads/${projectId}/${fileName}` });
  }
  if (req.method === 'POST' && url.pathname === '/api/subtitles/recognize') {
    const body = await readBody(req);
    const media = String(body.media || '').trim();
    const projectId = safeName(body.projectId || 'project');
    if (!path.isAbsolute(media) || !fs.existsSync(media)) return json(res, 400, { error: '主视频或旁白音频不存在' });
    if (!fs.existsSync(ASR_PYTHON) || !fs.existsSync(ASR_LAUNCHER)) return json(res, 500, { error: 'FunClip运行环境不存在' });
    const outputDir = path.join(ROOT, 'outputs', 'subtitles', projectId);
    const base = path.basename(media, path.extname(media));
    const srtPath = path.join(outputDir, `${base}.srt`);
    try { await runAsr(media, outputDir); } catch (error) {
      if (!fs.existsSync(srtPath)) throw new Error('语音识别失败，请查看服务日志');
    }
    if (!fs.existsSync(srtPath)) return json(res, 500, { error: '识别完成但未找到SRT文件' });
    return json(res, 200, { ok: true, path: srtPath, content: fs.readFileSync(srtPath, 'utf8') });
  }
  if (req.method === 'POST' && url.pathname === '/api/subtitles/load') {
    const body = await readBody(req);
    const file = String(body.path || '').trim();
    if (!path.isAbsolute(file) || !fs.existsSync(file)) return json(res, 400, { error: '字幕文件不存在' });
    return json(res, 200, { ok: true, path: file, content: fs.readFileSync(file, 'utf8') });
  }
  if (req.method === 'POST' && url.pathname === '/api/subtitles/save') {
    const body = await readBody(req);
    const projectId = safeName(body.projectId || 'project');
    const content = String(body.content || '').trim();
    if (!content) return json(res, 400, { error: '字幕内容为空' });
    const outputDir = path.join(ROOT, 'outputs', 'subtitles', projectId);
    fs.mkdirSync(outputDir, { recursive: true });
    const srtPath = path.join(outputDir, `${projectId}.reviewed.srt`);
    fs.writeFileSync(srtPath, `${content}\n`, 'utf8');
    return json(res, 200, { ok: true, path: srtPath });
  }
  if (req.method === 'POST' && url.pathname === '/api/roughcut/analyze') {
    const body = await readBody(req);
    const media = String(body.media || '').trim();
    const projectId = safeName(body.projectId || 'project');
    if (!path.isAbsolute(media) || !fs.existsSync(media)) return json(res, 400, { error: '主口播视频不存在' });
    const outputDir = path.join(ROOT, 'outputs', 'roughcut', projectId, 'analysis');
    const base = path.basename(media, path.extname(media));
    const resultPath = path.join(outputDir, `${base}_asr_result.json`);
    const silencePath = path.join(outputDir, `${base}_silence_analysis.json`);
    const sourceMetaPath = path.join(outputDir, 'analysis-source.json');
    if (!fs.existsSync(resultPath) || !fs.existsSync(silencePath) || !sameSource(sourceMetaPath, media)) {
      try { await runAsr(media, outputDir); } catch (error) {
        if (!fs.existsSync(resultPath) || !fs.existsSync(silencePath)) throw new Error('口播分析失败，请查看服务日志');
      }
      fs.writeFileSync(sourceMetaPath, JSON.stringify(sourceSignature(media), null, 2), 'utf8');
    }
    const result = JSON.parse(fs.readFileSync(resultPath, 'utf8'));
    const silence = JSON.parse(fs.readFileSync(silencePath, 'utf8'));
    const recogDir = path.join(outputDir, '1best_recog');
    let timedWords = [];
    try {
      const tokenLine = fs.readFileSync(path.join(recogDir, 'token'), 'utf8').trim();
      const timestampLine = fs.readFileSync(path.join(recogDir, 'timestamp'), 'utf8').trim();
      const tokenPieces = tokenLine.slice(tokenLine.indexOf(' ') + 1).trim().split(/\s+/).filter(Boolean);
      const tokens = [];
      for (let index = 0; index < tokenPieces.length; index += 1) {
        let token = tokenPieces[index];
        while (token.endsWith('@@') && index + 1 < tokenPieces.length) {
          token = token.slice(0, -2) + tokenPieces[++index];
        }
        if (/^[A-Za-z]$/.test(token)) {
          while (index + 1 < tokenPieces.length && /^[A-Za-z]$/.test(tokenPieces[index + 1])) token += tokenPieces[++index];
        }
        tokens.push(token);
      }
      const timestamps = JSON.parse(timestampLine.slice(timestampLine.indexOf(' ') + 1));
      const firstSentenceStart = Number(result.sentences?.[0]?.start_s || 0);
      const firstTokenStart = Number(timestamps?.[0]?.[0] || 0) / 1000;
      const offset = firstSentenceStart - firstTokenStart;
      const usableCount = Math.min(tokens.length, timestamps.length);
      const rawTokens = tokens.slice(0, usableCount).map((text, index) => ({
        text,
        start: Math.max(0, Number((timestamps[index][0] / 1000 + offset).toFixed(3))),
        end: Math.max(0, Number((timestamps[index][1] / 1000 + offset).toFixed(3))),
      }));
      const joined = tokens.join('');
      const tokenRanges = [];
      let tokenCursor = 0;
      rawTokens.forEach((token) => {
        tokenRanges.push({ ...token, charStart: tokenCursor, charEnd: tokenCursor + token.text.length });
        tokenCursor += token.text.length;
      });
      timedWords = [...new Intl.Segmenter('zh-CN', { granularity: 'word' }).segment(joined)].map((part) => {
        const members = tokenRanges.filter((token) => token.charEnd > part.index && token.charStart < part.index + part.segment.length);
        return members.length ? { text: part.segment, start: members[0].start, end: members[members.length - 1].end } : null;
      }).filter(Boolean);
    } catch {}
    if (!timedWords.length) {
      timedWords = (result.sentences || []).flatMap((sentence) => {
        const parts = [...new Intl.Segmenter('zh-CN', { granularity: 'word' }).segment(String(sentence.text || ''))]
          .filter((part) => part.isWordLike)
          .map((part) => part.segment);
        const start = Number(sentence.start_s || 0);
        const end = Number(sentence.end_s || start);
        const span = Math.max(0, end - start);
        return parts.map((text, index) => ({
          text,
          start: Number((start + span * index / parts.length).toFixed(3)),
          end: Number((start + span * (index + 1) / parts.length).toFixed(3)),
          estimated: true,
        }));
      });
    }
    const fillerWordPattern = /^(嗯+|啊+|呃+|额+|呢|嘛|吧|那个|然后|就是|这个)$/i;
    timedWords = timedWords.map((word) => ({ ...word, filler: fillerWordPattern.test(String(word.text || '').trim()) }));
    const fillerPattern = /^(嗯+|啊+|呃+|额+|那个|然后|就是|这个|对|好)[，。！？,.!?\s]*$/;
    const normalizedSentences = (result.sentences || []).map((item) => String(item.text || '').replace(/[\s，。！？、,.!?]/g, '').toLowerCase());
    const lastOccurrence = new Map();
    normalizedSentences.forEach((text, index) => { if (text) lastOccurrence.set(text, index); });
    const segments = (result.sentences || []).map((item, index) => {
      const normalized = normalizedSentences[index];
      const isFiller = fillerPattern.test(String(item.text || '').trim());
      const isRepeat = normalized.length >= 4 && lastOccurrence.get(normalized) !== index;
      return {
        id: `speech-${item.index}`, type: 'speech', text: item.text,
        start: item.start_s, end: item.end_s,
        words: timedWords.filter((word) => (word.start + word.end) / 2 >= item.start_s - 0.08 && (word.start + word.end) / 2 <= item.end_s + 0.08),
        suggested: isFiller || isRepeat, reason: isRepeat ? '重复内容' : '语气词',
      };
    });
    const speechItems = result.sentences || [];
    const pauses = (silence.all_silent_segments || []).map((item, index) => {
      let start = item.start_s;
      let end = item.end_s;
      speechItems.forEach((speech) => {
        if (item.start_s < speech.end_s && speech.end_s < item.end_s) start = Math.max(start, speech.end_s);
        if (item.start_s < speech.start_s && speech.start_s < item.end_s) end = Math.min(end, speech.start_s);
      });
      const duration = Math.max(0, end - start);
      return {
        id: `pause-${index + 1}`, type: 'pause', text: `停顿 ${duration.toFixed(2)} 秒`,
        start, end, suggested: duration + 0.001 >= 0.5, reason: '无声/气口',
      };
    }).filter((item) => item.end - item.start >= 0.25);
    const firstSpeech = Number(result.sentences?.[0]?.start_s || 0);
    const opening = firstSpeech >= 0.5 ? [{
      id: 'opening-waste', type: 'pause', text: `片头无有效语音 ${firstSpeech.toFixed(2)} 秒`,
      start: 0, end: firstSpeech, suggested: true, reason: '片头废片',
    }] : [];
    const usefulPauses = pauses.filter((pause) => !opening.length || pause.end > firstSpeech);
    return json(res, 200, { ok: true, media, segments: [...opening, ...segments, ...usefulPauses].sort((a, b) => a.start - b.start) });
  }
  if (req.method === 'POST' && url.pathname === '/api/roughcut/render') {
    const body = await readBody(req);
    const media = String(body.media || '').trim();
    const projectId = safeName(body.projectId || 'project');
    if (!path.isAbsolute(media) || !fs.existsSync(media)) return json(res, 400, { error: '主口播视频不存在' });
    const deletions = Array.isArray(body.deletions) ? body.deletions : [];
    if (!deletions.length) return json(res, 400, { error: '尚未勾选任何删除片段' });
    const duration = await probeDuration(media);
    const outputPath = path.join(ROOT, 'outputs', 'roughcut', `${projectId}-roughcut.mp4`);
    const result = await runRoughCut(media, deletions, outputPath, duration);
    let proxy = '';
    if (body.createProxy === true) {
      proxy = path.join(ROOT, 'outputs', 'roughcut', `${projectId}-preview-720p.mp4`);
      await createPreviewProxy(result.outputPath, proxy);
    }
    return json(res, 200, { ok: true, output: result.outputPath, proxy, keptSegments: result.keep.length });
  }
  if (req.method === 'POST' && url.pathname === '/api/roughcut/merge') {
    const body = await readBody(req);
    const projectId = safeName(body.projectId || 'project');
    const files = (Array.isArray(body.files) ? body.files : []).map((file) => String(file || '').trim()).filter(Boolean);
    if (files.length < 2) return json(res, 400, { error: '至少需要两段粗剪视频才能合并' });
    if (files.some((file) => !path.isAbsolute(file) || !fs.existsSync(file))) return json(res, 400, { error: '部分粗剪视频不存在' });
    const dir = path.join(ROOT, 'outputs', 'roughcut');
    const outputPath = path.join(dir, `${projectId}-merged-main.mp4`);
    const listPath = path.join(dir, `${projectId}-merge-list.txt`);
    await mergeVideos(files, outputPath, listPath);
    const proxyPath = path.join(dir, `${projectId}-merged-main-preview-720p.mp4`);
    await createPreviewProxy(outputPath, proxyPath);
    return json(res, 200, { ok: true, output: outputPath, proxy: proxyPath, count: files.length });
  }
  if (req.method === 'POST' && url.pathname === '/api/roughcut/proxy') {
    const body = await readBody(req);
    const media = String(body.media || '').trim();
    const projectId = safeName(body.projectId || 'project');
    if (!path.isAbsolute(media) || !fs.existsSync(media)) return json(res, 400, { error: '视频不存在' });
    const proxyPath = path.join(ROOT, 'outputs', 'roughcut', `${projectId}-preview-720p.mp4`);
    await createPreviewProxy(media, proxyPath);
    return json(res, 200, { ok: true, output: media, proxy: proxyPath });
  }
  if (req.method === 'GET' && url.pathname === '/api/presets') {
    const presetDir = path.join(PUBLIC, 'presets');
    const presets = (fs.existsSync(presetDir) ? fs.readdirSync(presetDir) : [])
      .filter((file) => file.endsWith('-info-motion.json'))
      .map((file) => {
        const name = file.replace(/-info-motion\.json$/, '');
        try {
          const value = JSON.parse(fs.readFileSync(path.join(presetDir, file), 'utf8'));
          return { name, title: String(value.title || name) };
        } catch {
          return { name, title: name };
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name));
    return json(res, 200, { ok: true, presets });
  }
  const presetDelete = url.pathname.match(/^\/api\/presets\/([A-Za-z0-9_-]+)$/);
  if (req.method === 'DELETE' && presetDelete) {
    const presetName = presetDelete[1];
    const presetPath = path.join(PUBLIC, 'presets', `${presetName}-info-motion.json`);
    if (!fs.existsSync(presetPath)) return json(res, 404, { error: '草稿文件不存在或已删除' });
    fs.unlinkSync(presetPath);
    return json(res, 200, { ok: true, deleted: presetName });
  }
  if (req.method === 'POST' && url.pathname === '/api/project/validate') {
    const body = await readBody(req);
    const errors = validateProjectConfig(body);
    const checkLocalFile = (file, label) => {
      if (file && path.isAbsolute(file) && !fs.existsSync(file)) errors.push(`${label}文件不存在，请重新选择`);
    };
    checkLocalFile(body.inputs?.mainVideo, '主视频');
    checkLocalFile(body.inputs?.audio, '旁白音频');
    checkLocalFile(body.inputs?.subtitleFile, '字幕');
    (body.inputs?.broll || []).forEach((item, index) => checkLocalFile(typeof item === 'string' ? item : item.src, `第${index + 1}条画面素材`));
    return json(res, errors.length ? 400 : 200, { ok: !errors.length, errors });
  }
  if (req.method === 'POST' && url.pathname === '/api/preview') {
    const body = await readBody(req);
    const prepared = prepareConfig(body);
    // 720 预览必须先转当前主视频的专属代理。直接逐帧解码 4K 原片会占用数 GB 缓存，
    // 且旧代理曾在换片段后串片；现在代理名继承内容哈希资产名，只会对应本次导入的视频。
    if (prepared.inputs.mainVideo) {
      const mainPath = path.join(PUBLIC, prepared.inputs.mainVideo);
      if (fs.existsSync(mainPath)) {
        const parsed = path.parse(mainPath);
        const proxyPath = path.join(parsed.dir, `${parsed.name}-preview-720p${parsed.ext}`);
        await createPreviewProxy(mainPath, proxyPath);
        prepared.inputs.previewVideoProxy = path.relative(PUBLIC, proxyPath).replace(/\\/g, '/');
      }
    }
    const errors = validateProjectConfig(prepared);
    if (errors.length) return json(res, 400, { ok: false, errors });
    const configDir = path.join(ROOT, 'config', 'web');
    fs.mkdirSync(configDir, { recursive: true });
    const configPath = path.join(configDir, `${prepared.projectId}.json`);
    fs.writeFileSync(configPath, JSON.stringify(prepared, null, 2));
    const jobId = `${Date.now()}`;
    const job = { id: jobId, projectId: prepared.projectId, type: 'preview', status: 'running', logs: [], output: null, error: null, startedAt: new Date().toISOString() };
    jobs.set(jobId, job);
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'render-preview.js'), configPath], { cwd: ROOT, shell: false, env: { ...process.env, TMP: TEMP_DIR, TEMP: TEMP_DIR } });
    job.pid = child.pid;
    const collect = (chunk) => {
      const lines = chunk.toString().split(/\r?\n/).filter(Boolean);
      job.logs.push(...lines); job.logs = job.logs.slice(-300);
    };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    child.on('close', (code) => {
      const label = String(prepared.preview?.durationSec || 5).replace('.', 'p');
      job.output = path.join(ROOT, 'outputs', `${prepared.projectId}_preview_${label}s.mp4`);
      const completed = code === 0 && fs.existsSync(job.output) && fs.statSync(job.output).size > 1024;
      job.status = completed ? 'success' : 'error';
      if (!completed) job.error = code !== 0
        ? `渲染退出码: ${code}`
        : '渲染进程结束，但成片文件没有生成。请查看技术日志中的最后错误。';
    });
    child.on('error', (error) => { job.status = 'error'; job.error = error.message; });
    return json(res, 202, { ok: true, jobId });
  }
  if (req.method === 'POST' && url.pathname === '/api/master') {
    const body = await readBody(req);
    const prepared = prepareConfig(body);
    const errors = validateProjectConfig(prepared);
    if (errors.length) return json(res, 400, { ok: false, errors });
    const configDir = path.join(ROOT, 'config', 'web');
    fs.mkdirSync(configDir, { recursive: true });
    const configPath = path.join(configDir, `${prepared.projectId}-master.json`);
    fs.writeFileSync(configPath, JSON.stringify(prepared, null, 2));
    const jobId = `${Date.now()}`;
    const label = prepared.output.width >= 3840 ? '4k' : '2k';
    const job = { id: jobId, projectId: prepared.projectId, type: 'master', status: 'running', logs: [], output: path.join(ROOT, 'outputs', `${prepared.projectId}_master_${label}.mp4`), error: null, startedAt: new Date().toISOString() };
    jobs.set(jobId, job);
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'render-master.js'), configPath], { cwd: ROOT, shell: false, env: { ...process.env, TMP: TEMP_DIR, TEMP: TEMP_DIR } });
    job.pid = child.pid;
    const collect = (chunk) => { job.logs.push(...chunk.toString().split(/\r?\n/).filter(Boolean)); job.logs = job.logs.slice(-300); };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    child.on('close', (code) => { job.status = code === 0 ? 'success' : 'error'; if (code !== 0) job.error = `正式导出退出码: ${code}`; });
    child.on('error', (error) => { job.status = 'error'; job.error = error.message; });
    return json(res, 202, { ok: true, jobId });
  }
  if (req.method === 'GET' && url.pathname === '/api/jobs/latest') {
    const projectId = String(url.searchParams.get('projectId') || '');
    const type = String(url.searchParams.get('type') || 'master');
    const matches = [...jobs.values()].filter((job) => job.projectId === projectId && job.type === type);
    const latest = matches.sort((a, b) => Number(b.id) - Number(a.id))[0];
    if (latest) return json(res, 200, latest);
    if (type === 'master' && projectId) {
      const candidates = ['2k', '4k'].map((label) => path.join(ROOT, 'outputs', `${safeName(projectId)}_master_${label}.mp4`))
        .filter((file) => fs.existsSync(file)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
      if (candidates[0]) return json(res, 200, { id: 'disk', projectId, type, status: 'success', output: candidates[0], logs: [], error: null });
    }
    return json(res, 404, { error: '没有找到任务' });
  }
  const status = url.pathname.match(/^\/api\/jobs\/(\d+)$/);
  if (req.method === 'GET' && status) {
    const job = jobs.get(status[1]);
    return job ? json(res, 200, job) : json(res, 404, { error: '任务不存在' });
  }
  const cancel = url.pathname.match(/^\/api\/jobs\/(\d+)\/cancel$/);
  if (req.method === 'POST' && cancel) {
    const job = jobs.get(cancel[1]);
    if (!job || job.status !== 'running') return json(res, 400, { error: '没有可取消的任务' });
    try { process.kill(job.pid); job.status = 'cancelled'; return json(res, 200, { ok: true }); }
    catch (error) { return json(res, 500, { error: error.message }); }
  }
  return json(res, 404, { error: 'API不存在' });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) api(req, res).catch((error) => json(res, 500, { error: error.message }));
  else serveFile(req, res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Laodeng Video Console: http://127.0.0.1:${PORT}`);
});
