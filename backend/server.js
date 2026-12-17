import crypto from 'crypto';
import cors from 'cors';
import express from 'express';
import mysql from 'mysql2/promise';

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const PORT = Number(process.env.PORT || 3001);

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'db',
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'hogarclaro',
  password: process.env.DB_PASSWORD || 'hogarclaro_pass',
  database: process.env.DB_NAME || 'hogarclaro',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

function genId(prefix) {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, salt, storedHash) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(storedHash, 'hex'));
}

function roundCurrency(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function formatUser(row) {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    themePreferences:
      typeof row.theme_preferences === 'string'
        ? JSON.parse(row.theme_preferences)
        : row.theme_preferences || {},
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function formatConfig(row) {
  return {
    id: 'main',
    appName: row.app_name,
    logoType: row.logo_type,
    logoValue: row.logo_value || '',
    currencySymbol: row.currency_symbol,
    currencyCode: row.currency_code,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

// Healthcheck
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- CONFIG ---
app.get('/api/config', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM app_config WHERE id = ?', ['main']);
    if (rows.length === 0) {
      return res.json({
        id: 'main',
        appName: 'HogarClaro',
        logoType: 'default',
        logoValue: '',
        currencySymbol: '$',
        currencyCode: 'MXN',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    }
    res.json(formatConfig(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/config', async (req, res) => {
  try {
    const [existing] = await pool.query('SELECT * FROM app_config WHERE id = ?', ['main']);
    const cur = existing[0] || {
      app_name: 'HogarClaro',
      logo_type: 'default',
      logo_value: '',
      currency_symbol: '$',
      currency_code: 'MXN',
    };
    const b = req.body || {};
    const appName = (b.appName ?? cur.app_name).toString().trim().slice(0, 80) || 'HogarClaro';
    const logoType = (b.logoType ?? cur.logo_type).toString().slice(0, 32);
    const logoValue = (b.logoValue ?? cur.logo_value).toString().slice(0, 150000);
    const currencySymbol = (b.currencySymbol ?? cur.currency_symbol).toString().trim().slice(0, 8) || '$';
    const currencyCode = (b.currencyCode ?? cur.currency_code).toString().trim().slice(0, 6) || 'MXN';

    await pool.query(
      `INSERT INTO app_config (id, app_name, logo_type, logo_value, currency_symbol, currency_code)
       VALUES ('main', ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         app_name = VALUES(app_name),
         logo_type = VALUES(logo_type),
         logo_value = VALUES(logo_value),
         currency_symbol = VALUES(currency_symbol),
         currency_code = VALUES(currency_code)`,
      [appName, logoType, logoValue, currencySymbol, currencyCode],
    );
    const [rows] = await pool.query('SELECT * FROM app_config WHERE id = ?', ['main']);
    res.json(formatConfig(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- USERS & AUTH ---
app.get('/api/users/exists', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT COUNT(*) AS count FROM users');
    res.json({ exists: rows[0].count > 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/users', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users ORDER BY created_at ASC');
    res.json(rows.map(formatUser));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/users/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json(null);
    res.json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/users', async (req, res) => {
  try {
    const { username, displayName, role, password, themePreferences } = req.body || {};
    const cleanUser = (username || '').trim().toLowerCase();
    if (cleanUser.length < 2 || cleanUser.length > 40) {
      return res.status(400).json({ error: 'El usuario debe tener entre 2 y 40 caracteres.' });
    }
    if (!password || password.length < 4) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres.' });
    }
    const [dup] = await pool.query('SELECT id FROM users WHERE username = ?', [cleanUser]);
    if (dup.length > 0) {
      return res.status(409).json({ error: 'Ese nombre de usuario ya está registrado.' });
    }

    const id = genId('usr');
    const { hash, salt } = hashPassword(password);
    const finalRole = role === 'admin' ? 'admin' : 'user';
    const finalName = (displayName || cleanUser).trim().slice(0, 80);

    await pool.query(
      `INSERT INTO users (id, username, display_name, role, password_hash, password_salt, theme_preferences)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, cleanUser, finalName, finalRole, hash, salt, JSON.stringify(themePreferences || {})],
    );
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [id]);
    res.status(201).json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/users/:id', async (req, res) => {
  try {
    const [existingRows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const existing = existingRows[0];
    const b = req.body || {};
    const nextUsername = b.username ? b.username.trim().toLowerCase() : existing.username;

    if (nextUsername !== existing.username) {
      const [dup] = await pool.query('SELECT id FROM users WHERE username = ? AND id <> ?', [
        nextUsername,
        req.params.id,
      ]);
      if (dup.length > 0) {
        return res.status(409).json({ error: 'Ese nombre de usuario ya está en uso.' });
      }
    }

    const nextRole = b.role === 'admin' || b.role === 'user' ? b.role : existing.role;
    if (existing.role === 'admin' && nextRole === 'user') {
      const [admins] = await pool.query("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
      if (admins[0].count <= 1) {
        return res.status(400).json({ error: 'Debe existir al menos un usuario Administrador.' });
      }
    }

    let passwordHash = existing.password_hash;
    let passwordSalt = existing.password_salt;
    if (b.newPassword && b.newPassword.length > 0) {
      if (b.newPassword.length < 4) {
        return res.status(400).json({ error: 'La nueva contraseña debe tener al menos 4 caracteres.' });
      }
      const hashed = hashPassword(b.newPassword);
      passwordHash = hashed.hash;
      passwordSalt = hashed.salt;
    }

    const curTheme =
      typeof existing.theme_preferences === 'string'
        ? JSON.parse(existing.theme_preferences)
        : existing.theme_preferences || {};
    const nextTheme = b.themePreferences ? { ...curTheme, ...b.themePreferences } : curTheme;
    const nextName = (b.displayName ?? existing.display_name).trim().slice(0, 80) || nextUsername;

    await pool.query(
      `UPDATE users
       SET username = ?, display_name = ?, role = ?, password_hash = ?, password_salt = ?, theme_preferences = ?
       WHERE id = ?`,
      [nextUsername, nextName, nextRole, passwordHash, passwordSalt, JSON.stringify(nextTheme), req.params.id],
    );
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    res.json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.patch('/api/users/:id/theme', async (req, res) => {
  try {
    const [existingRows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ error: 'Usuario no encontrado.' });
    }
    const existing = existingRows[0];
    const curTheme =
      typeof existing.theme_preferences === 'string'
        ? JSON.parse(existing.theme_preferences)
        : existing.theme_preferences || {};
    const nextTheme = { ...curTheme, ...(req.body || {}) };
    await pool.query('UPDATE users SET theme_preferences = ? WHERE id = ?', [
      JSON.stringify(nextTheme),
      req.params.id,
    ]);
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    res.json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id/theme', async (req, res) => {
  try {
    await pool.query('UPDATE users SET theme_preferences = ? WHERE id = ?', [
      JSON.stringify({}),
      req.params.id,
    ]);
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Usuario no encontrado.' });
    res.json(formatUser(rows[0]));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/users/:id', async (req, res) => {
  try {
    const [existingRows] = await pool.query('SELECT role FROM users WHERE id = ?', [req.params.id]);
    if (existingRows.length === 0) return res.status(204).send();
    if (existingRows[0].role === 'admin') {
      const [admins] = await pool.query("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'");
      if (admins[0].count <= 1) {
        return res.status(400).json({ error: 'No se puede eliminar al único Administrador del sistema.' });
      }
    }
    await pool.query('DELETE FROM users WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body || {};
    const clean = (username || '').trim().toLowerCase();
    const [rows] = await pool.query('SELECT * FROM users WHERE username = ?', [clean]);
    if (rows.length === 0) return res.json(null);
    const user = rows[0];
    const ok = verifyPassword(password || '', user.password_salt, user.password_hash);
    if (!ok) return res.json(null);
    res.json(formatUser(user));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- BUDGET RECORDS ---
async function getFullBudgets() {
  const [records] = await pool.query('SELECT * FROM budget_records ORDER BY record_date DESC');
  if (records.length === 0) return [];
  const [incomes] = await pool.query('SELECT * FROM budget_incomes');
  const [expenses] = await pool.query('SELECT * FROM budget_expenses');

  const incMap = new Map();
  for (const inc of incomes) {
    if (!incMap.has(inc.budget_id)) incMap.set(inc.budget_id, []);
    incMap.get(inc.budget_id).push({
      id: inc.id,
      name: inc.name,
      amount: Number(inc.amount),
    });
  }

  const expMap = new Map();
  for (const exp of expenses) {
    if (!expMap.has(exp.budget_id)) expMap.set(exp.budget_id, []);
    expMap.get(exp.budget_id).push({
      id: exp.id,
      name: exp.name,
      amount: Number(exp.amount),
      paid: Boolean(exp.paid),
    });
  }

  return records.map((r) => ({
    id: r.id,
    periodName: r.period_name,
    date: new Date(r.record_date).toISOString(),
    incomes: incMap.get(r.id) || [],
    expenses: expMap.get(r.id) || [],
    totalIncome: Number(r.total_income),
    totalExpense: Number(r.total_expense),
    remaining: Number(r.remaining),
    halfRemaining: Number(r.half_remaining),
    createdBy: r.created_by,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));
}

app.get('/api/budgets', async (_req, res) => {
  try {
    res.json(await getFullBudgets());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/budgets', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    const b = req.body || {};
    const id = b.id || genId('bdg');
    const periodName = (b.periodName || 'Corte').toString().trim().slice(0, 120);
    const recordDate = b.date ? new Date(b.date) : new Date();
    const incomes = Array.isArray(b.incomes) ? b.incomes.slice(0, 50) : [];
    const expenses = Array.isArray(b.expenses) ? b.expenses.slice(0, 100) : [];

    const totalIncome = roundCurrency(incomes.reduce((a, i) => a + (Number(i.amount) || 0), 0));
    const totalExpense = roundCurrency(expenses.reduce((a, e) => a + (Number(e.amount) || 0), 0));
    const remaining = roundCurrency(totalIncome - totalExpense);
    const halfRemaining = roundCurrency(remaining / 2);
    const createdBy = (b.createdBy || 'admin').toString().trim().slice(0, 80);

    await conn.beginTransaction();
    await conn.query(
      `INSERT INTO budget_records (id, period_name, record_date, total_income, total_expense, remaining, half_remaining, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         period_name = VALUES(period_name),
         record_date = VALUES(record_date),
         total_income = VALUES(total_income),
         total_expense = VALUES(total_expense),
         remaining = VALUES(remaining),
         half_remaining = VALUES(half_remaining)`,
      [id, periodName, recordDate, totalIncome, totalExpense, remaining, halfRemaining, createdBy],
    );

    await conn.query('DELETE FROM budget_incomes WHERE budget_id = ?', [id]);
    for (const item of incomes) {
      await conn.query(
        'INSERT INTO budget_incomes (id, budget_id, name, amount) VALUES (?, ?, ?, ?)',
        [
          (item.id || genId('inc')).slice(0, 64),
          id,
          (item.name || 'Ingreso').toString().trim().slice(0, 80),
          roundCurrency(Math.max(0, Number(item.amount) || 0)),
        ],
      );
    }

    await conn.query('DELETE FROM budget_expenses WHERE budget_id = ?', [id]);
    for (const item of expenses) {
      await conn.query(
        'INSERT INTO budget_expenses (id, budget_id, name, amount, paid) VALUES (?, ?, ?, ?, ?)',
        [
          (item.id || genId('exp')).slice(0, 64),
          id,
          (item.name || 'Gasto').toString().trim().slice(0, 80),
          roundCurrency(Math.max(0, Number(item.amount) || 0)),
          item.paid ? 1 : 0,
        ],
      );
    }

    await conn.commit();
    const list = await getFullBudgets();
    const saved = list.find((r) => r.id === id);
    res.json(saved);
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    conn.release();
  }
});

app.delete('/api/budgets/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM budget_records WHERE id = ?', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- BACKUP ---
app.get('/api/backup', async (_req, res) => {
  try {
    const [configRows] = await pool.query('SELECT * FROM app_config WHERE id = ?', ['main']);
    const [userRows] = await pool.query('SELECT * FROM users');
    const budgets = await getFullBudgets();
    res.json({
      version: 2,
      exportedAt: new Date().toISOString(),
      config: configRows.length ? formatConfig(configRows[0]) : null,
      users: userRows.map((u) => ({
        ...formatUser(u),
        passwordHash: u.password_hash,
        passwordSalt: u.password_salt,
      })),
      budgets,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`HogarClaro API escuchando en puerto ${PORT}`);
});
