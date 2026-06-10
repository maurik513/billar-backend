import db from '../db/database.js';

export function listProducts(req, res) {
  const products = db.prepare('SELECT * FROM products WHERE active = 1 ORDER BY name').all();
  res.json(products);
}

export function createProduct(req, res) {
  const { name, price, stock, min_stock, category } = req.body;
  if (!name || price === undefined) return res.status(400).json({ error: 'Nombre y precio requeridos' });
  const info = db.prepare('INSERT INTO products (name, price, stock, min_stock, category) VALUES (?, ?, ?, ?, ?)')
    .run(name, price, stock || 0, min_stock || 5, category || 'general');
  if (stock > 0) {
    db.prepare(`INSERT INTO stock_movements (product_id, type, quantity, reason, user_id) VALUES (?, 'in', ?, 'Stock inicial', ?)`)
      .run(info.lastInsertRowid, stock, req.user.id);
  }
  res.status(201).json(db.prepare('SELECT * FROM products WHERE id = ?').get(info.lastInsertRowid));
}

export function updateProduct(req, res) {
  const { id } = req.params;
  const { name, price, min_stock, category } = req.body;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) return res.status(404).json({ error: 'Producto no encontrado' });
  db.prepare('UPDATE products SET name = ?, price = ?, min_stock = ?, category = ? WHERE id = ?')
    .run(name ?? product.name, price ?? product.price, min_stock ?? product.min_stock, category ?? product.category, id);
  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
}

export function deleteProduct(req, res) {
  const { id } = req.params;
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) return res.status(404).json({ error: 'Producto no encontrado' });
  db.prepare('UPDATE products SET active = 0 WHERE id = ?').run(id);
  res.json({ success: true });
}

export function addStock(req, res) {
  const { id } = req.params;
  const { quantity, reason } = req.body;
  const qty = parseInt(quantity);
  if (!qty || qty <= 0) return res.status(400).json({ error: 'Cantidad inválida' });
  const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  if (!product) return res.status(404).json({ error: 'Producto no encontrado' });

  const tx = db.transaction(() => {
    db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(qty, id);
    db.prepare(`INSERT INTO stock_movements (product_id, type, quantity, reason, user_id) VALUES (?, 'in', ?, ?, ?)`)
      .run(id, qty, reason || 'Entrada de stock', req.user.id);
  });
  tx();

  res.json(db.prepare('SELECT * FROM products WHERE id = ?').get(id));
}
