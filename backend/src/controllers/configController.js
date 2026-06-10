import db from '../db/database.js';

export function getConfig(req, res) {
  const rows = db.prepare('SELECT key, value FROM config').all();
  const config = {};
  for (const row of rows) config[row.key] = row.value;
  res.json(config);
}

export function updateConfig(req, res) {
  const allowedKeys = ['name', 'primary_color', 'secondary_color', 'currency_symbol', 'currency', 'ticket_footer', 'billing_mode', 'logo'];
  const upsert = db.prepare('INSERT INTO config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');

  const tx = db.transaction(() => {
    for (const key of allowedKeys) {
      if (req.body[key] !== undefined) {
        upsert.run(key, String(req.body[key]));
      }
    }
  });
  tx();

  const rows = db.prepare('SELECT key, value FROM config').all();
  const config = {};
  for (const row of rows) config[row.key] = row.value;

  req.io.emit('config_updated', config);
  res.json(config);
}
