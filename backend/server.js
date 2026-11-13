require('dotenv').config();
const path = require('node:path');
const express = require('express');
const settings = require('./config/settings');
const salesRoute = require('./routes/sales');

const app = express();
const frontendPath = path.resolve(__dirname, '../frontend');
app.disable('x-powered-by');
app.use(express.json());
app.use('/api/sales', salesRoute);
app.get('/api/health', (_req, res) => res.json({ status: 'ok', service: 'rachna-sales-dashboard' }));
app.use(express.static(frontendPath));
app.get('*', (_req, res) => res.sendFile(path.join(frontendPath, 'index.html')));

app.listen(settings.port, () => {
  console.log(`Rachna Sales Dashboard running at http://localhost:${settings.port}`);
});
