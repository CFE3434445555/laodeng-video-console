const PIPELINE = [
  { id: 'ingest', label: '读取项目配置', implemented: true },
  { id: 'rough-cut', label: '交互式文字粗剪', implemented: false, reserved: true },
  { id: 'subtitle-review', label: '字幕人工确认', implemented: true },
  { id: 'template', label: '选择视频模板', implemented: true },
  { id: 'timeline', label: '生成镜头时间线', implemented: false },
  { id: 'preview', label: '局部预览', implemented: false },
  { id: 'render', label: '正式渲染', implemented: false },
  { id: 'quality-check', label: '输出检查', implemented: false }
];

function describePipeline(config) {
  return PIPELINE.map((step) => {
    if (step.id === 'rough-cut' && config.checkpoints?.roughCut === 'external') {
      return { ...step, status: 'external', note: '当前由剪映完成，V2仅预留接口' };
    }
    if (step.id === 'subtitle-review') {
      return { ...step, status: config.checkpoints?.subtitlesReviewed ? 'confirmed' : 'blocked' };
    }
    return { ...step, status: step.implemented ? 'ready' : 'planned' };
  });
}

module.exports = { PIPELINE, describePipeline };
