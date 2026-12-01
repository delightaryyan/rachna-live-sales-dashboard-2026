require('dotenv').config();
const path = require('node:path');
const express = require('express');
const settings = require('./config/settings');
const apiRoutes = require('./routes/apiRoutes');
const pageRoutes = require('./routes/pageRoutes');
const showGraphApiRoutes = require('./routes/showgraphApiRoutes');
const showGraphPageRoutes = require('./routes/showgraphPageRoutes');
const authRoutes = require('./routes/authRoutes');
const auth = require('./middleware/auth');

const app = express();
const frontendPath = path.resolve(__dirname, '../frontend');
app.disable('x-powered-by');
app.use(express.json());
app.use(auth.loadSession);
app.get('/login', (_req, res) => res.sendFile(path.join(frontendPath, 'login.html')));
app.use('/api/auth', authRoutes);
app.use('/api', auth.requireAuth);
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});
app.use('/api/showgraph', showGraphApiRoutes);
app.use('/api', apiRoutes);
app.use((req, res, next) => {
  if (/\.html$/i.test(req.path) && req.path.toLocaleLowerCase('en-IN') !== '/login.html' && !req.user) {
    return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl || '/')}`);
  }
  next();
});
app.use(express.static(frontendPath, { index: false }));
app.use(showGraphPageRoutes);
app.use(pageRoutes);

app.listen(settings.port, () => {
  console.log(`Delight Sales Data Dashboard running at http://localhost:${settings.port}`);
});
