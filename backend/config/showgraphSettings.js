const path = require('node:path');

const projectRoot = path.resolve(__dirname, '../..');
const credentialPath = process.env.GOOGLE_APPLICATION_CREDENTIALS || './backend/credentials.json';

module.exports = {
  port: Number(process.env.PORT) || 3000,
  spreadsheetId: process.env.SPREADSHEET_ID || '1rXK58KRtK3zZL2DSSNnoBZKqB0pB8ku8ANcFb0yEjv8',
  sheetName: process.env.SHEET_NAME?.trim() || '',
  headerRow: Number(process.env.HEADER_ROW) || 0,
  dateOrder: (process.env.DATE_ORDER || 'DMY').toUpperCase(),
  credentialFile: path.resolve(projectRoot, credentialPath)
};
