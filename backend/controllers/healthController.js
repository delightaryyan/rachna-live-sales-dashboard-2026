function getHealth(_req, res) {
  res.json({ status: 'ok', service: 'rachna-sales-dashboard' });
}

module.exports = { getHealth };
