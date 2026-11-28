const path = require('node:path');

const frontendPath = path.resolve(__dirname, '../../frontend');

function getHome(_req, res) {
  res.sendFile(path.join(frontendPath, 'index.html'));
}

function notFound(_req, res) {
  res.status(404).send('Page not found');
}

module.exports = { getHome, notFound };
