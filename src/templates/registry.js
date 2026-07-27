const templates = {
  'talking-head': {
    label: '口播主导',
    requiredInputs: ['mainVideo'],
    optionalInputs: ['subtitleFile', 'broll']
  },
  ppt: {
    label: 'PPT主导',
    requiredInputs: ['pptFile'],
    optionalInputs: ['mainVideo', 'subtitleFile']
  },
  hybrid: {
    label: '混合模式',
    requiredInputs: [],
    optionalInputs: ['mainVideo', 'pptFile', 'subtitleFile', 'broll']
  }
};

module.exports = { templates };
