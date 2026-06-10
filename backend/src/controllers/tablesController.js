import db from '../db/database.js';

export function listTables(req, res) {
  const tables = db.prepare(`
    SELECT t.*, s.id as session_id, s.start_time, s.opened_by, u.name as opened_by_name,
      COALESCE((SELECT SUM(sp.subtotal) FROM session_products sp WHERE sp.session_id = s.id), 0) as products_total
    FROM tables t
    LEFT JOIN sessions s ON s.table_id = t.id AND s.status = 'open'
    LEFT JOIN users u ON u.id = s.opened_by
    ORDER BY t.id
  `).all();
  res.json(tables);
}

export function createTable(req, res) {
  const { name, price_per_hour } = req.body;
  if (!name || !price_per_hour) return res.status(400).json({ error: 'Nombre y precio requeridos' });
  const info = db.prepare('INSERT INTO tables (name, price_per_hour) VALUES (?, ?)').run(name, price_per_hour);
  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(info.lastInsertRowid);
  req.io.emit('tables_updated');
  res.status(201).json(table);
}

export function updateTable(req, res) {
  const { id } = req.params;
  const { name, price_per_hour } = req.body;
  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(id);
  if (!table) return res.status(404).json({ error: 'Mesa no encontrada' });
  db.prepare('UPDATE tables SET name = ?, price_per_hour = ? WHERE id = ?')
    .run(name ?? table.name, price_per_hour ?? table.price_per_hour, id);
  req.io.emit('tables_updated');
  res.json(db.prepare('SELECT * FROM tables WHERE id = ?').get(id));
}

export function deleteTable(req, res) {
  const { id } = req.params;
  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(id);
  if (!table) return res.status(404).json({ error: 'Mesa no encontrada' });
  if (table.status === 'occupied') return res.status(400).json({ error: 'No se puede eliminar una mesa ocupada' });
  const openSession = db.prepare("SELECT id FROM sessions WHERE table_id = ? AND status = 'open'").get(id);
  if (openSession) return res.status(400).json({ error: 'La mesa tiene una sesión activa' });
  db.prepare('DELETE FROM tables WHERE id = ?').run(id);
  req.io.emit('tables_updated');
  res.json({ success: true });
}
