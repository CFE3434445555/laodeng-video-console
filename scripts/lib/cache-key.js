const crypto = require('crypto');
const fs = require('fs');

function fileSignature(file) {
  if (!file || !fs.existsSync(file)) return file || '';
  const stat = fs.statSync(file);
  return `${file}:${stat.size}:${stat.mtimeMs}`;
}

function cacheKey(configPath, config, extraFiles = []) {
  const value = JSON.stringify({ config, configPath, files: extraFiles.map(fileSignature) });
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 16);
}

module.exports = { cacheKey };
