require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const cron = require('node-cron');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Connect to PostgreSQL
const pool = new Pool({
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT) || 5432,
  database: process.env.DB_NAME,
});

// Auto-create tables on startup if they don't exist
async function initDb() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS schemes (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        description_en TEXT,
        translations JSONB DEFAULT '{}'::jsonb,
        who_can_apply TEXT,
        benefit TEXT,
        docs_needed JSONB DEFAULT '[]'::jsonb,
        audience TEXT,
        due_date DATE,
        posted_at TIMESTAMP DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS works (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL,
        progress INT DEFAULT 0,
        budget TEXT DEFAULT ''
      );

      CREATE TABLE IF NOT EXISTS complaints (
        id SERIAL PRIMARY KEY,
        code VARCHAR(20) UNIQUE NOT NULL,
        category TEXT NOT NULL,
        work_id INT REFERENCES works(id) ON DELETE SET NULL,
        description TEXT NOT NULL,
        photo_url TEXT DEFAULT '',
        status VARCHAR(10) DEFAULT 'new',
        assignee TEXT,
        escalated BOOLEAN DEFAULT FALSE,
        created_at TIMESTAMP DEFAULT NOW(),
        deadline TIMESTAMP DEFAULT (NOW() + INTERVAL '15 days'),
        resolved_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS complaint_logs (
        id SERIAL PRIMARY KEY,
        complaint_code VARCHAR(20) REFERENCES complaints(code) ON DELETE CASCADE,
        actor TEXT NOT NULL,
        message TEXT NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Add sample schemes if empty
    const sc = await pool.query('SELECT COUNT(*) FROM schemes');
    if (Number(sc.rows[0].count) === 0) {
      await pool.query(`
        INSERT INTO schemes (name, description_en, benefit, who_can_apply, audience) VALUES
        ('Lakshmir Bhandar', 'Monthly financial assistance for women heads of households in West Bengal.', '₹1,000 – ₹1,200 / month', 'Women aged 25–60 years', 'Women'),
        ('PM Awas Yojana – Gramin', 'Financial help to build a pucca house for rural families without permanent housing.', '₹1,20,000 housing grant', 'Families living in kutcha houses', 'Housing'),
        ('Krishak Bandhu', 'Direct income support and crop insurance for registered farmers.', '₹4,000 – ₹10,000 / year', 'Farmers with agricultural land', 'Farmers')
      `);
    }

    // Add sample works if empty
    const wc = await pool.query('SELECT COUNT(*) FROM works');
    if (Number(wc.rows[0].count) === 0) {
      await pool.query(`
        INSERT INTO works (name, progress, budget) VALUES
        ('Ward 7 Drain Repair', 75, '₹2.4 Lakh'),
        ('Solar Street Lights – Main Road', 40, '₹1.8 Lakh'),
        ('Primary School Drinking Water Tank', 90, '₹3.1 Lakh')
      `);
    }

    console.log('Database tables verified/created successfully.');
  } catch (err) {
    console.error('Database init error:', err.message);
  }
}

// Helper: generate anonymous complaint code like PS-4H7K-21
function newCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let c = '';
  for (let i = 0; i < 4; i++) c += chars[Math.floor(Math.random() * chars.length)];
  return `PS-${c}-${Math.floor(Math.random() * 90) + 10}`;
}

// 1. Health check
app.get('/api/health', async (req, res) => {
  try {
    const r = await pool.query('SELECT NOW()');
    res.json({ ok: true, time: r.rows[0].now });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// 2. Get all schemes
app.get('/api/schemes', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM schemes ORDER BY posted_at DESC');
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. Create a scheme (Office)
app.post('/api/schemes', async (req, res) => {
  try {
    const { name, description_en, translations = {}, who_can_apply, benefit, docs_needed = [], audience, due_date } = req.body;
    const r = await pool.query(
      `INSERT INTO schemes (name, description_en, translations, who_can_apply, benefit, docs_needed, audience, due_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [name, description_en, translations, who_can_apply, benefit, docs_needed, audience, due_date || null]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. Get all public works
app.get('/api/works', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM works ORDER BY id ASC');
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. Submit an anonymous complaint (NO name, NO phone stored)
app.post('/api/complaints', async (req, res) => {
  try {
    const { category, work_id = null, description, photo_url = '' } = req.body;
    const code = newCode();
    const r = await pool.query(
      `INSERT INTO complaints (code, category, work_id, description, photo_url)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [code, category, work_id || null, description, photo_url]
    );
    await pool.query(
      `INSERT INTO complaint_logs (complaint_code, actor, message)
       VALUES ($1, 'system', 'Filed anonymously. Routed to Panchayat office.')`,
      [code]
    );
    res.status(201).json(r.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. Track a complaint by secret code
app.get('/api/complaints/:code', async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    const c = await pool.query('SELECT * FROM complaints WHERE code = $1', [code]);
    if (c.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    const logs = await pool.query(
      'SELECT actor, message, created_at FROM complaint_logs WHERE complaint_code = $1 ORDER BY created_at ASC',
      [code]
    );
    res.json({ ...c.rows[0], log: logs.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. Office inbox: list all complaints
app.get('/api/office/complaints', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM complaints ORDER BY created_at DESC');
    res.json(r.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. Office: update complaint status / reply
app.patch('/api/office/complaints/:code', async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    const { status, assignee, message } = req.body;
    const c = await pool.query(
      `UPDATE complaints
       SET status = COALESCE($1, status),
           assignee = COALESCE($2, assignee),
           resolved_at = CASE WHEN $1 = 'res' THEN NOW() ELSE resolved_at END
       WHERE code = $3 RETURNING *`,
      [status || null, assignee || null, code]
    );
    if (c.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    if (message) {
      await pool.query(
        `INSERT INTO complaint_logs (complaint_code, actor, message) VALUES ($1, 'office', $2)`,
        [code, message]
      );
    }
    res.json(c.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 9. Block dashboard summary
app.get('/api/block/dashboard', async (req, res) => {
  try {
    const open = await pool.query("SELECT COUNT(*) FROM complaints WHERE status != 'res'");
    const esc = await pool.query("SELECT * FROM complaints WHERE escalated = TRUE OR (status != 'res' AND NOW() > deadline)");
    const byCat = await pool.query('SELECT category, COUNT(*) FROM complaints GROUP BY category ORDER BY COUNT(*) DESC');
    res.json({
      openCount: Number(open.rows[0].count),
      escalated: esc.rows,
      byCategory: byCat.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 10. Bhashini API translation endpoint (en -> hi / bn / ne)
app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLang = 'hi' } = req.body;
    if (!text) return res.status(400).json({ error: 'text is required' });

    const userId = process.env.BHASHINI_USER_ID;
    const apiKey = process.env.BHASHINI_API_KEY;

    if (!userId || !apiKey) {
      return res.json({
        ok: true,
        source: 'mock',
        targetLang,
        translatedText: `[${targetLang.toUpperCase()}] ${text}`,
      });
    }

    const response = await fetch('https://dhruva-api.bhashini.gov.in/services/inference/pipeline', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'userID': userId,
        'ulcaApiKey': apiKey,
      },
      body: JSON.stringify({
        pipelineTasks: [
          {
            taskType: 'translation',
            config: {
              language: { sourceLanguage: 'en', targetLanguage: targetLang },
            },
          },
        ],
        inputData: {
          input: [{ source: text }],
        },
      }),
    });

    const data = await response.json();
    const translated = data?.pipelineResponse?.[0]?.output?.[0]?.target || text;
    res.json({ ok: true, source: 'bhashini', targetLang, translatedText: translated });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// Cron job: run every day at midnight to auto-escalate overdue complaints (>15 days)
cron.schedule('0 0 * * *', async () => {
  await pool.query(
    `UPDATE complaints SET escalated = TRUE, status = 'esc'
     WHERE status != 'res' AND escalated = FALSE AND NOW() > deadline`
  );
  console.log('Checked for 15-day overdue complaints.');
});

const PORT = process.env.PORT || 5000;
initDb().then(() => {
  app.listen(PORT, () => console.log(`Panchayat Setu API running on http://localhost:${PORT}`));
});