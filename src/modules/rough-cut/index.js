module.exports = {
  id: 'rough-cut',
  status: 'reserved',
  description: '预留交互式文字粗剪接口；当前由剪映完成。',
  inputContract: ['videoPath'],
  futureOutputContract: ['wordTimeline', 'suggestedCuts', 'confirmedEditList']
};
