function assertReviewed(config) {
  if (config.checkpoints?.subtitlesReviewed !== true) {
    throw new Error('字幕未人工确认，已阻止进入后续流程');
  }
  return true;
}

module.exports = { assertReviewed };
