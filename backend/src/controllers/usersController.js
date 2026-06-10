import bcrypt from 'bcryptjs';
import db from '../db/database.js';

export function listUsers(req, res) {
  const users = db.prepare('SELECT id, name, username, role, active, created_at FROM users ORDER BY id').all();
  res.json(users);
}

export function createUser(req, res) {
  const { name, username, password, role } = req.body;
  if (!name || !username || !password) return res.status(400).json({ error: 'Datos requeridos' });

  // Only superadmin can create superadmin/admin; admin can only create admin/cashier
  if (req.user.role === 'admin' && role === 'superadmin') {
    return res.status(403).json({ error: 'No autorizado para crear superadmin' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) return res.status(400).json({ error: 'El usuario ya existe' });

  const hash = bcrypt.hashSync(password, 10);
  const info = db.prepare('INSERT INTO users (name, username, password, role) VALUES (?, ?, ?, ?)')
    .run(name, username, hash, role || 'cashier');
  const user = db.prepare('SELECT id, name, username, role, active, created_at FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(user);
}

export function updateUser(req, res) {
  const { id } = req.params;
  const { name, username, password, role, active } = req.body;
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Usuario no encontrado' });

  if (req.user.role === 'admin' && (target.role === 'superadmin' || role === 'superadmin')) {
    return res.status(403).json({ error: 'No autorizado' });
  }

  const newPassword = password ? bcrypt.hashSync(password, 10) : target.password;
  db.prepare(`UPDATE users SET name = ?, username = ?, password = ?, role = ?, active = ? WHERE id = ?`)
    .run(name ?? target.name, username ?? target.username, newPassword, role ?? target.role, active ?? target.active, id);

  const user = db.prepare('SELECT id, name, username, role, active, created_at FROM users WHERE id = ?').get(id);
  res.json(user);
}

export function deleteUser(req, res) {
  const { id } = req.params;
  if (Number(id) === req.user.id) return res.status(400).json({ error: 'No puedes eliminar tu propio usuario' });
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'Usuario no encontrado' });
  if (req.user.role === 'admin' && target.role === 'superadmin') return res.status(403).json({ error: 'No autorizado' });
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ success: true });
}
