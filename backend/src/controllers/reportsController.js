import db from '../db/database.js';

export function stats(req, res) {
  const todaySessionsIncome = db.prepare(`
    SELECT COALESCE(SUM(total), 0) as total FROM sessions
    WHERE status = 'closed' AND date(end_time) = date('now')
  `).get().total;

  const todaySalesIncome = db.prepare(`
    SELECT COALESCE(SUM(total), 0) as total FROM sales
    WHERE date(created_at) = date('now')
  `).get().total;

  const todaySessions = db.prepare(`
    SELECT COUNT(*) as count FROM sessions
    WHERE status = 'closed' AND date(end_time) = date('now')
  `).get().count;

  const activeTables = db.prepare(`SELECT COUNT(*) as count FROM tables WHERE status = 'occupied'`).get().count;

  const lowStock = db.prepare(`SELECT COUNT(*) as count FROM products WHERE active = 1 AND stock <= min_stock`).get().count;

  res.json({
    today_income: todaySessionsIncome + todaySalesIncome,
    active_tables: activeTables,
    today_sessions: todaySessions,
    low_stock_products: lowStock
  });
}

export function cashSummary(req, res) {
  const tablesIncome = db.prepare(`
    SELECT COALESCE(SUM(total), 0) as total FROM sessions
    WHERE status = 'closed' AND date(end_time) = date('now')
  `).get().total;

  const salesIncome = db.prepare(`
    SELECT COALESCE(SUM(total), 0) as total FROM sales
    WHERE date(created_at) = date('now')
  `).get().total;

  const cashIn = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM cash_movements
    WHERE type = 'in' AND date(created_at) = date('now')
  `).get().total;

  const cashOut = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) as total FROM cash_movements
    WHERE type = 'out' AND date(created_at) = date('now')
  `).get().total;

  res.json({
    tables_income: tablesIncome,
    sales_income: salesIncome,
    cash_in: cashIn,
    cash_out: cashOut,
    total_income: tablesIncome + salesIncome + cashIn - cashOut
  });
}

export function income(req, res) {
  const { period } = req.query; // week, month, year
  let days;
  let groupFormat;
  if (period === 'month') { days = 30; groupFormat = '%Y-%m-%d'; }
  else if (period === 'year') { days = 365; groupFormat = '%Y-%m'; }
  else { days = 7; groupFormat = '%Y-%m-%d'; }

  const sessionsRows = db.prepare(`
    SELECT strftime('${groupFormat}', end_time) as label, SUM(total) as income, COUNT(*) as cnt
    FROM sessions
    WHERE status = 'closed' AND end_time >= datetime('now', '-${days} days')
    GROUP BY label
  `).all();

  const salesRows = db.prepare(`
    SELECT strftime('${groupFormat}', created_at) as label, SUM(total) as income
    FROM sales
    WHERE created_at >= datetime('now', '-${days} days')
    GROUP BY label
  `).all();

  const map = {};
  for (const row of sessionsRows) {
    map[row.label] = map[row.label] || { label: row.label, income: 0, sessions: 0 };
    map[row.label].income += row.income;
    map[row.label].sessions += row.cnt;
  }
  for (const row of salesRows) {
    map[row.label] = map[row.label] || { label: row.label, income: 0, sessions: 0 };
    map[row.label].income += row.income;
  }

  const chart_data = Object.values(map).sort((a, b) => a.label.localeCompare(b.label));

  const total_income = chart_data.reduce((s, r) => s + r.income, 0);
  const total_sessions = chart_data.reduce((s, r) => s + r.sessions, 0);
  const avg_per_session = total_sessions > 0 ? total_income / total_sessions : 0;

  res.json({ total_income, total_sessions, avg_per_session, chart_data });
}

export function topProducts(req, res) {
  const rows = db.prepare(`
    SELECT product_name, SUM(quantity) as total_quantity, SUM(subtotal) as total_revenue
    FROM (
      SELECT product_name, quantity, subtotal FROM session_products
      UNION ALL
      SELECT product_name, quantity, subtotal FROM sale_items
    )
    GROUP BY product_name
    ORDER BY total_quantity DESC
    LIMIT 10
  `).all();
  res.json(rows);
}
