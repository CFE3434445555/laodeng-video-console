const fs = require('fs');
const path = require('path');

class StateStore {
  constructor(baseDir) {
    this.baseDir = path.resolve(baseDir);
  }

  statePath(projectId) {
    return path.join(this.baseDir, projectId, 'state.json');
  }

  read(projectId) {
    const file = this.statePath(projectId);
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }

  write(projectId, state) {
    const file = this.statePath(projectId);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = `${file}.tmp`;
    fs.writeFileSync(temp, JSON.stringify({ ...state, updatedAt: new Date().toISOString() }, null, 2));
    fs.renameSync(temp, file);
    return file;
  }
}

module.exports = { StateStore };
