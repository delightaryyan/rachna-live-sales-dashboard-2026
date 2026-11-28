require('dotenv').config();
const path = require('node:path');
const express = require('express');
const settings = require('./config/settings');
const apiRoutes = require('./routes/apiRoutes');
const pageRoutes = require('./routes/pageRoutes');
const showGraphApiRoutes = require('./routes/showgraphApiRoutes');
const showGraphPageRoutes = require('./routes/showgraphPageRoutes');

const app = express();
const frontendPath = path.resolve(__dirname, '../frontend');
app.disable('x-powered-by');
app.use(express.json());
app.use('/api/showgraph', showGraphApiRoutes);
app.use('/api', apiRoutes);
app.use(express.static(frontendPath, { index: false }));
app.use(showGraphPageRoutes);
app.use(pageRoutes);

app.listen(settings.port, () => {
  console.log(`Rachna Sales Dashboard running at http://localhost:${settings.port}`);
});
