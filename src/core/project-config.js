const fs = require('fs');
const path = require('path');

const MODES = new Set(['talking-head', 'ppt', 'hybrid']);
const ORIENTATIONS = new Set(['portrait', 'landscape']);
const QUALITIES = new Set(['preview', 'master']);

function loadProjectConfig(filePath) {
  const absolutePath = path.resolve(filePath);
  const raw = fs.readFileSync(absolutePath, 'utf8');
  return { absolutePath, config: JSON.parse(raw) };
}

function validateProjectConfig(config) {
  const errors = [];
  if (config.version !== 1) errors.push('version 必须为 1');
  if (!config.projectId) errors.push('缺少 projectId');
  if (!MODES.has(config.mode)) errors.push('mode 必须是 talking-head、ppt 或 hybrid');

  const output = config.output || {};
  if (!ORIENTATIONS.has(output.orientation)) errors.push('output.orientation 无效');
  if (!Number.isInteger(output.width) || output.width <= 0) errors.push('output.width 无效');
  if (!Number.isInteger(output.height) || output.height <= 0) errors.push('output.height 无效');
  if (![24, 25, 30, 50, 60].includes(output.fps)) errors.push('output.fps 仅支持 24/25/30/50/60');
  if (!QUALITIES.has(output.quality)) errors.push('output.quality 必须是 preview 或 master');

  if (output.orientation === 'portrait' && output.width >= output.height) {
    errors.push('竖屏项目要求 height 大于 width');
  }
  if (output.orientation === 'landscape' && output.width <= output.height) {
    errors.push('横屏项目要求 width 大于 height');
  }

  const inputs = config.inputs || {};
  if (config.mode === 'talking-head' && !inputs.mainVideo) errors.push('口播模式缺少 mainVideo');
  const hasSlides = Array.isArray(inputs.slides) && inputs.slides.length > 0;
  if (config.mode === 'ppt' && !inputs.pptFile && !hasSlides) errors.push('PPT模式缺少 pptFile 或 slides');
  const hasBroll = Array.isArray(inputs.broll) && inputs.broll.length > 0;
  if (config.mode === 'hybrid' && !inputs.mainVideo && !inputs.audio && !inputs.pptFile && !hasSlides && !hasBroll) {
    errors.push('混合模式至少需要 mainVideo、pptFile 或 slides');
  }

  const checkpoints = config.checkpoints || {};
  if (checkpoints.subtitlesReviewed !== true) {
    errors.push('字幕尚未人工确认，流程不得继续');
  }
  return errors;
}

module.exports = { loadProjectConfig, validateProjectConfig };
