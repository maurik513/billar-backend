import db from '../db/database.js';

export function listClients(req, res) {
  const clients = db.prepare('SELECT * FROM whitelabel_clients ORDER BY id').all();
  res.json(clients);
}

export function createClient(req, res) {
  const { name, subdomain, primary_color, secondary_color, currency_symbol, currency, logo, ticket_footer, active } = req.body;
  if (!name || !subdomain) return res.status(400).json({ error: 'Nombre y subdominio requeridos' });

  const existing = db.prepare('SELECT id FROM whitelabel_clients WHERE subdomain = ?').get(subdomain);
  if (existing) return res.status(400).json({ error: 'El subdominio ya existe' });

  const info = db.prepare(`
    INSERT INTO whitelabel_clients (name, subdomain, primary_color, secondary_color, currency_symbol, currency, logo, ticket_footer, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    name, subdomain,
    primary_color || '#00C853', secondary_color || '#1B1B1B',
    currency_symbol || '$', currency || 'USD',
    logo || null, ticket_footer || 'Gracias por su visita',
    active === undefined ? 1 : (active ? 1 : 0)
  );

  res.status(201).json(db.prepare('SELECT * FROM whitelabel_clients WHERE id = ?').get(info.lastInsertRowid));
}

export function updateClient(req, res) {
  const { id } = req.params;
  const client = db.prepare('SELECT * FROM whitelabel_clients WHERE id = ?').get(id);
  if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });

  const { name, subdomain, primary_color, secondary_color, currency_symbol, currency, logo, ticket_footer, active } = req.body;

  if (subdomain && subdomain !== client.subdomain) {
    const existing = db.prepare('SELECT id FROM whitelabel_clients WHERE subdomain = ? AND id != ?').get(subdomain, id);
    if (existing) return res.status(400).json({ error: 'El subdominio ya existe' });
  }

  db.prepare(`
    UPDATE whitelabel_clients SET
      name = ?, subdomain = ?, primary_color = ?, secondary_color = ?,
      currency_symbol = ?, currency = ?, logo = ?, ticket_footer = ?, active = ?
    WHERE id = ?
  `).run(
    name ?? client.name, subdomain ?? client.subdomain,
    primary_color ?? client.primary_color, secondary_color ?? client.secondary_color,
    currency_symbol ?? client.currency_symbol, currency ?? client.currency,
    logo ?? client.logo, ticket_footer ?? client.ticket_footer,
    active === undefined ? client.active : (active ? 1 : 0),
    id
  );

  res.json(db.prepare('SELECT * FROM whitelabel_clients WHERE id = ?').get(id));
}

export function deleteClient(req, res) {
  const { id } = req.params;
  const client = db.prepare('SELECT * FROM whitelabel_clients WHERE id = ?').get(id);
  if (!client) return res.status(404).json({ error: 'Cliente no encontrado' });
  db.prepare('DELETE FROM whitelabel_clients WHERE id = ?').run(id);
  res.json({ success: true });
}
