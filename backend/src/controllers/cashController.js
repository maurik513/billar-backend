import db from '../db/database.js';

export function listCashMovements(req, res) {
  const { limit } = req.query;
  const lim = limit ? parseInt(limit) : 50;
  const movements = db.prepare(`
    SELECT c.*, u.name as user_name
    FROM cash_movements c
    LEFT JOIN users u ON u.id = c.user_id
    ORDER BY c.created_at DESC
    LIMIT ?
  `).all(lim);
  res.json(movements);
}

export function createCashMovement(req, res) {
  const { type, amount, description } = req.body;
  if (!['in', 'out'].includes(type)) return res.status(400).json({ error: 'Tipo inválido' });
  const amt = parseFloat(amount);
  if (!amt || amt <= 0) return res.status(400).json({ error: 'Monto inválido' });

  const info = db.prepare(`INSERT INTO cash_movements (type, amount, description, user_id) VALUES (?, ?, ?, ?)`)
    .run(type, amt, description || null, req.user.id);

  const movement = db.prepare('SELECT * FROM cash_movements WHERE id = ?').get(info.lastInsertRowid);
  req.io.emit('cash_updated');
  res.status(201).json(movement);
}
