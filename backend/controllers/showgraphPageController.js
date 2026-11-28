const path = require('node:path');

const frontendPath = path.resolve(__dirname, '../../frontend');

function getShowGraph(_req, res) {
  res.sendFile(path.join(frontendPath, 'showgraph.html'));
}

module.exports = { getShowGraph };
