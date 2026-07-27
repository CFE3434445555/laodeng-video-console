const { loadProjectConfig, validateProjectConfig } = require('../src/core/project-config');
const { describePipeline } = require('../src/core/pipeline');
const { templates } = require('../src/templates/registry');

const file = process.argv[2];
if (!file) {
  console.error('用法: node scripts/inspect-project.js <project.json>');
  process.exit(2);
}

try {
  const { config } = loadProjectConfig(file);
  const errors = validateProjectConfig(config);
  if (errors.length) {
    errors.forEach((error) => console.error(`- ${error}`));
    process.exit(1);
  }

  console.log(`项目: ${config.title} (${config.projectId})`);
  console.log(`模式: ${templates[config.mode].label}`);
  console.log(`画布: ${config.output.width}x${config.output.height} @ ${config.output.fps}fps`);
  console.log('流程:');
  describePipeline(config).forEach((step) => {
    console.log(`- [${step.status}] ${step.label}${step.note ? `：${step.note}` : ''}`);
  });
} catch (error) {
  console.error(`检查失败: ${error.message}`);
  process.exit(1);
}
