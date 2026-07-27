function buildRenderRequest(config, range = null) {
  return {
    projectId: config.projectId,
    mode: config.mode,
    output: config.output,
    range,
    status: 'planned-only'
  };
}

module.exports = { buildRenderRequest };
