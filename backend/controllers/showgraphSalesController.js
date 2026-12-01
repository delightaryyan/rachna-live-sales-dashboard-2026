const { fetchSalesData } = require('../services/showgraphSheetsService');
const auth = require('../middleware/auth');

async function getSales(req, res) {
  try {
    const data = auth.restrictPayload(await fetchSalesData(), req.user);
    res.json(data);
  } catch (error) {
    console.error('Sales data request failed:', error.message);
    res.status(error.statusCode || 502).json({ error: error.message || 'Unable to load sales data from Google Sheets.' });
  }
}

module.exports = { getSales };
