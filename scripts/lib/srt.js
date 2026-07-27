function toMs(value) {
  const match = value.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  if (!match) return null;
  return ((Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000) + Number(match[4].padEnd(3, '0').slice(0, 3));
}

function parseSrt(raw, fps) {
  return raw.replace(/\r/g, '').trim().split(/\n\s*\n/).map((block) => {
    const lines = block.split('\n');
    const timeLine = lines.findIndex((line) => line.includes('-->'));
    if (timeLine < 0) return null;
    const [start, end] = lines[timeLine].split('-->').map(toMs);
    if (start === null || end === null) return null;
    return {
      startFrame: Math.max(0, Math.round(start / 1000 * fps)),
      endFrame: Math.max(1, Math.round(end / 1000 * fps)),
      text: lines.slice(timeLine + 1).join(' ').trim(),
    };
  }).filter(Boolean);
}

module.exports = { parseSrt };
