const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const file = path.resolve('state', 'active-render.json');
if (!fs.existsSync(file)) {
  console.log('当前没有活动渲染任务');
  process.exit(0);
}
const state = JSON.parse(fs.readFileSync(file, 'utf8'));
const result = spawnSync('taskkill', ['/PID', String(state.pid), '/T', '/F'], { encoding: 'utf8' });
if (result.status === 0) {
  fs.unlinkSync(file);
  console.log(`已取消渲染任务: ${state.pid}`);
} else {
  console.error(result.stderr || result.stdout || '取消失败');
  process.exit(1);
}
