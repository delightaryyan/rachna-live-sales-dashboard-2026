const { fetchSalesData } = require('../services/showgraphSheetsService');

async function getSales(_req, res) {
  try {
    const data = await fetchSalesData();
    res.json(data);
  } catch (error) {
    console.error('Sales data request failed:', error.message);
    res.status(error.statusCode || 502).json({ error: error.message || 'Unable to load sales data from Google Sheets.' });
  }
}

module.exports = { getSales };
