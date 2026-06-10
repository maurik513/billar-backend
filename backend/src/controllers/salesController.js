import db from '../db/database.js';

export function listSales(req, res) {
  const { limit } = req.query;
  const lim = limit ? parseInt(limit) : 50;
  const sales = db.prepare(`
    SELECT s.*, u.name as user_name,
      (SELECT COUNT(*) FROM sale_items si WHERE si.sale_id = s.id) as items_count
    FROM sales s
    JOIN users u ON u.id = s.user_id
    WHERE date(s.created_at) = date('now')
    ORDER BY s.created_at DESC
    LIMIT ?
  `).all(lim);
  res.json(sales);
}

export function getSale(req, res) {
  const { id } = req.params;
  const sale = db.prepare(`SELECT s.*, u.name as user_name FROM sales s JOIN users u ON u.id = s.user_id WHERE s.id = ?`).get(id);
  if (!sale) return res.status(404).json({ error: 'Venta no encontrada' });
  const items = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(id);
  res.json({ sale, items });
}

export function createSale(req, res) {
  const { items } = req.body;
  if (!items || !items.length) return res.status(400).json({ error: 'No hay productos en la venta' });

  const tx = db.transaction(() => {
    let total = 0;
    const productData = [];
    for (const item of items) {
      const product = db.prepare('SELECT * FROM products WHERE id = ?').get(item.product_id);
      if (!product) throw new Error(`Producto ${item.product_id} no encontrado`);
      const qty = parseInt(item.quantity) || 1;
      if (product.stock < qty) throw new Error(`Stock insuficiente para ${product.name}`);
      const subtotal = product.price * qty;
      total += subtotal;
      productData.push({ product, qty, subtotal });
    }

    const saleInfo = db.prepare('INSERT INTO sales (total, user_id) VALUES (?, ?)').run(total, req.user.id);
    const saleId = saleInfo.lastInsertRowid;

    for (const { product, qty, subtotal } of productData) {
      db.prepare(`INSERT INTO sale_items (sale_id, product_id, product_name, quantity, unit_price, subtotal) VALUES (?, ?, ?, ?, ?, ?)`)
        .run(saleId, product.id, product.name, qty, product.price, subtotal);
      db.prepare('UPDATE products SET stock = stock - ? WHERE id = ?').run(qty, product.id);
      db.prepare(`INSERT INTO stock_movements (product_id, type, quantity, reason, user_id) VALUES (?, 'out', ?, ?, ?)`)
        .run(product.id, qty, `Venta directa #${saleId}`, req.user.id);
    }

    db.prepare(`INSERT INTO cash_movements (type, amount, description, reference_id, user_id) VALUES ('sale', ?, ?, ?, ?)`)
      .run(total, `Venta directa #${saleId}`, saleId, req.user.id);

    return saleId;
  });

  let saleId;
  try {
    saleId = tx();
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }

  const sale = db.prepare('SELECT * FROM sales WHERE id = ?').get(saleId);
  const saleItems = db.prepare('SELECT * FROM sale_items WHERE sale_id = ?').all(saleId);

  req.io.emit('sale_created', { sale_id: saleId });
  req.io.emit('cash_updated');

  res.status(201).json({ sale, items: saleItems });
}
