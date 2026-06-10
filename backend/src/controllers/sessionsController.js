import db from '../db/database.js';

function getConfigValue(key, fallback) {
  const row = db.prepare('SELECT value FROM config WHERE key = ?').get(key);
  return row ? row.value : fallback;
}

export function openSession(req, res) {
  const { table_id } = req.body;
  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(table_id);
  if (!table) return res.status(404).json({ error: 'Mesa no encontrada' });
  if (table.status === 'occupied') return res.status(400).json({ error: 'La mesa ya está ocupada' });

  const info = db.prepare('INSERT INTO sessions (table_id, opened_by) VALUES (?, ?)').run(table_id, req.user.id);
  db.prepare("UPDATE tables SET status = 'occupied' WHERE id = ?").run(table_id);

  req.io.emit('table_opened', { table_id, session_id: info.lastInsertRowid });
  req.io.emit('tables_updated');
  res.status(201).json({ session_id: info.lastInsertRowid });
}

export function getSession(req, res) {
  const { id } = req.params;
  const session = db.prepare(`
    SELECT s.*, t.name as table_name, t.price_per_hour, u.name as opened_by_name
    FROM sessions s
    JOIN tables t ON t.id = s.table_id
    JOIN users u ON u.id = s.opened_by
    WHERE s.id = ?
  `).get(id);
  if (!session) return res.status(404).json({ error: 'Sesión no encontrada' });

  const products = db.prepare('SELECT * FROM session_products WHERE session_id = ? ORDER BY added_at').all(id);
  res.json({ session, products });
}

export function addProduct(req, res) {
  const { id } = req.params;
  const { product_id, quantity } = req.body;
  const qty = parseInt(quantity) || 1;

  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!session || session.status !== 'open') return res.status(400).json({ error: 'Sesión no encontrada o cerrada' });

  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(product_id);
  if (!product) return res.status(404).json({ error: 'Producto no encontrado' });
  if (product.stock < qty) return res.status(400).json({ error: 'Stock insuficiente' });

  const subtotal = product.price * qty;

  const tx = db.transaction(() => {
    db.prepare(`INSERT INTO session_products (session_id, product_id, product_name, quantity, unit_price, subtotal, added_by)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, product.id, product.name, qty, product.price, subtotal, req.user.id);

    db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, product.id);
    db.prepare(`INSERT INTO stock_movements (product_id, type, quantity, reason, user_id) VALUES (?, 'out', ?, ?, ?)`)
      .run(product.id, qty, `Consumo sesión #${id}`, req.user.id);

    const total = db.prepare('SELECT COALESCE(SUM(subtotal),0) as total FROM session_products WHERE session_id = ?').get(id).total;
    db.prepare('UPDATE sessions SET products_total = ? WHERE id = ?').run(total, id);
  });
  tx();

  const products = db.prepare('SELECT * FROM session_products WHERE session_id = ? ORDER BY added_at').all(id);
  req.io.emit('session_product_added', { session_id: Number(id) });
  req.io.emit('tables_updated');
  res.status(201).json({ products });
}

export function removeProduct(req, res) {
  const { id, itemId } = req.params;
  const item = db.prepare('SELECT * FROM session_products WHERE id = ? AND session_id = ?').get(itemId, id);
  if (!item) return res.status(404).json({ error: 'Item no encontrado' });

  const tx = db.transaction(() => {
    db.prepare('DELETE FROM session_products WHERE id = ?').run(itemId);
    db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(item.quantity, item.product_id);
    db.prepare(`INSERT INTO stock_movements (product_id, type, quantity, reason, user_id) VALUES (?, 'in', ?, ?, ?)`)
      .run(item.product_id, item.quantity, `Reverso consumo sesión #${id}`, req.user.id);

    const total = db.prepare('SELECT COALESCE(SUM(subtotal),0) as total FROM session_products WHERE session_id = ?').get(id).total;
    db.prepare('UPDATE sessions SET products_total = ? WHERE id = ?').run(total, id);
  });
  tx();

  const products = db.prepare('SELECT * FROM session_products WHERE session_id = ? ORDER BY added_at').all(id);
  req.io.emit('session_product_added', { session_id: Number(id) });
  req.io.emit('tables_updated');
  res.json({ products });
}

export function closeSession(req, res) {
  const { id } = req.params;
  const { notes } = req.body;

  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  if (!session || session.status !== 'open') return res.status(400).json({ error: 'Sesión no encontrada o ya cerrada' });

  const table = db.prepare('SELECT * FROM tables WHERE id = ?').get(session.table_id);

  const start = new Date(session.start_time + 'Z');
  const end = new Date();
  const durationMs = end.getTime() - start.getTime();
  let durationMinutes = durationMs / 60000;

  const billingMode = getConfigValue('billing_mode', 'hour');
  let billableHours;
  if (billingMode === 'half_hour') {
    const halfHours = Math.ceil(durationMinutes / 30);
    billableHours = (halfHours * 30) / 60;
  } else {
    billableHours = durationMinutes / 60;
  }
  const tableCost = Math.round(billableHours * table.price_per_hour * 100) / 100;
  const productsTotal = session.products_total || 0;
  const total = Math.round((tableCost + productsTotal) * 100) / 100;

  const tx = db.transaction(() => {
    db.prepare(`UPDATE sessions SET end_time = datetime('now'), duration_minutes = ?, table_cost = ?, total = ?, notes = ?, status = 'closed' WHERE id = ?`)
      .run(Math.round(durationMinutes), tableCost, total, notes || null, id);
    db.prepare("UPDATE tables SET status = 'free' WHERE id = ?").run(session.table_id);
    db.prepare(`INSERT INTO cash_movements (type, amount, description, reference_id, user_id) VALUES ('session', ?, ?, ?, ?)`)
      .run(total, `Cierre mesa ${table.name}`, id, req.user.id);
  });
  tx();

  const updatedSession = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
  req.io.emit('table_closed', { table_id: session.table_id, session_id: Number(id) });
  req.io.emit('tables_updated');
  req.io.emit('cash_updated');
  res.json({ session: updatedSession });
}

export function sessionsHistory(req, res) {
  const { limit } = req.query;
  const lim = limit ? parseInt(limit) : 50;
  const sessions = db.prepare(`
    SELECT s.*, t.name as table_name, u.name as opened_by_name
    FROM sessions s
    JOIN tables t ON t.id = s.table_id
    JOIN users u ON u.id = s.opened_by
    WHERE s.status = 'closed' AND date(s.end_time) = date('now')
    ORDER BY s.end_time DESC
    LIMIT ?
  `).all(lim);
  res.json(sessions);
}
