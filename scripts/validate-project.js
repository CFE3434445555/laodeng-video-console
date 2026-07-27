const { loadProjectConfig, validateProjectConfig } = require('../src/core/project-config');

const file = process.argv[2];
if (!file) {
  console.error('用法: node scripts/validate-project.js <project.json>');
  process.exit(2);
}

try {
  const { config, absolutePath } = loadProjectConfig(file);
  const errors = validateProjectConfig(config);
  if (errors.length) {
    console.error(`配置无效: ${absolutePath}`);
    errors.forEach((error) => console.error(`- ${error}`));
    process.exit(1);
  }
  console.log(`配置有效: ${absolutePath}`);
} catch (error) {
  console.error(`读取失败: ${error.message}`);
  process.exit(1);
}
