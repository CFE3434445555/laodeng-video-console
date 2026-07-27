const fs = require('fs');
const path = require('path');
const { loadProjectConfig, validateProjectConfig } = require('../src/core/project-config');
const { parseSrt } = require('./lib/srt');
const { cacheKey } = require('./lib/cache-key');

function build(configPath) {
  const { config, absolutePath } = loadProjectConfig(configPath);
  const errors = validateProjectConfig(config);
  if (errors.length) throw new Error(errors.join('; '));
  const fps = config.output.fps;
  const srtPath = config.inputs.subtitleFile;
  const subtitles = parseSrt(fs.readFileSync(srtPath, 'utf8'), fps);
  const endFrame = subtitles.length ? subtitles[subtitles.length - 1].endFrame : fps * 5;
  const slides = (config.inputs.slides || []).map((src, index, list) => ({
    src,
    startFrame: Math.round(index * endFrame / list.length),
    endFrame: Math.round((index + 1) * endFrame / list.length),
    fit: 'contain',
  }));
  const broll = (config.inputs.broll || []).map((entry, index) => typeof entry === 'string' ? ({
    src: entry, startFrame: fps * (index === 0 ? 2 : 6), endFrame: fps * (index === 0 ? 6 : 10), layout: index === 0 ? 'side-card' : 'split', side: 'right',
  }) : ({...entry, startFrame: Math.round((entry.startSec || 0) * fps), endFrame: Math.round((entry.endSec || 0) * fps)}));
  const keywords = (config.inputs.keywords || []).filter((x) => x.text).map((entry) => ({...entry, startFrame: Math.round((entry.startSec || 0) * fps), endFrame: Math.round(((entry.startSec || 0) + (entry.durationSec || 3)) * fps), style: 'cinema'}));
  const infoMotionSegments = (config.inputs.infoMotion || []).filter((entry) => entry.title || entry.emphasis || (entry.stackItems || []).length).map((entry) => ({
    ...entry,
    startFrame: Math.round((entry.startSec || 0) * fps),
    endFrame: Math.round(((entry.startSec || 0) + (entry.durationSec || 4)) * fps),
    stackItems: (entry.stackItems || []).map((stackItem) => ({
      ...stackItem,
      startFrame: Math.round(((stackItem.startSec ?? entry.startSec ?? 0) - (entry.startSec || 0)) * fps),
      endFrame: Math.round((((stackItem.startSec ?? entry.startSec ?? 0) - (entry.startSec || 0)) + (stackItem.durationSec || 1.4)) * fps),
    })),
  }));
  const props = {
    mainVideo: config.inputs.mainVideo,
    previewVideoProxy: config.inputs.previewVideoProxy,
    audio: config.inputs.audio,
    showAvatar: config.inputs.showAvatar !== false,
    subtitles,
    slides,
    broll,
    keywords,
    infoMotionSegments,
    durationInFrames: endFrame,
    output: config.output,
  };
  const key = cacheKey(absolutePath, config, [srtPath]);
  const dir = path.resolve('cache', config.projectId, key);
  fs.mkdirSync(dir, { recursive: true });
  const propsPath = path.join(dir, 'render-props.json');
  fs.writeFileSync(propsPath, JSON.stringify(props, null, 2));
  return { config, props, propsPath, key };
}

if (require.main === module) {
  try {
    const result = build(process.argv[2]);
    console.log(result.propsPath);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}

module.exports = { build };
