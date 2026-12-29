import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';

export function createApp(file = process.env.SAVE_DB || 'pilots.sqlite') {
  const db = new DatabaseSync(file);
  db.exec(`CREATE TABLE IF NOT EXISTS pilots (
    id TEXT PRIMARY KEY, snapshot TEXT NOT NULL, updated INTEGER NOT NULL,
    day TEXT, best INTEGER DEFAULT 0);
    CREATE INDEX IF NOT EXISTS daily ON pilots(day,best DESC)`);
  const app = express();
  app.disable('x-powered-by');
  app.locals.db = db;
  const day = () => new Date().toISOString().slice(0, 10);
  const digest = (key) => createHash('sha256').update(key).digest('hex');
  const clients = new Map();
  let windowStart = Date.now();
  app.use(
    '/api',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      if (Date.now() - windowStart >= 60000) {
        clients.clear();
        windowStart = Date.now();
      }
      const hits = clients.get(req.ip) || 0;
      if (hits >= 60 || clients.size > 10000) return res.sendStatus(429);
      clients.set(req.ip, hits + 1);
      if (req.method !== 'GET' && !req.is('application/json')) return res.sendStatus(415);
      next();
    },
    express.json({ limit: '24kb' }),
  );
  app.get('/api/daily', (_, res) =>
    res.json(
      db
        .prepare(
          'SELECT substr(id,1,8) AS pilot,best FROM pilots WHERE day=? AND best>0 ORDER BY best DESC,id LIMIT 20',
        )
        .all(day()),
    ),
  );
  app.use('/api/pilot', (req, res, next) => {
    if (req.method === 'POST' && req.path === '/') return next();
    const key = req.get('Authorization')?.match(/^Bearer ([\w-]{32})$/)?.[1];
    const pilot = key && db.prepare('SELECT * FROM pilots WHERE id=?').get(digest(key));
    if (!pilot) return res.sendStatus(401);
    res.locals.pilot = pilot;
    next();
  });
  app.get('/api/pilot', (_, res) => res.json(JSON.parse(res.locals.pilot.snapshot)));
  app.delete('/api/pilot', (_, res) => {
    db.prepare('DELETE FROM pilots WHERE id=?').run(res.locals.pilot.id);
    res.sendStatus(204);
  });
  app.post('/api/pilot', (req, res) => {
    const p = req.body;
    if (
      !['credits', 'totalRuns', 'highScore', 'dailyBestScore'].every(
        (k) => Number.isSafeInteger(p[k]) && p[k] >= 0,
      ) ||
      !Array.isArray(p.contracts) ||
      !Array.isArray(p.unlockedShips)
    )
      return res.sendStatus(400);
    // Bound storage on a single-instance host. Existing keys still work at capacity.
    if (db.prepare('SELECT COUNT(*) AS count FROM pilots').get().count >= 10000)
      return res.sendStatus(507);
    const key = randomBytes(24).toString('base64url');
    const id = digest(key);
    db.prepare('INSERT INTO pilots(id,snapshot,updated) VALUES(?,?,?)').run(
      id,
      JSON.stringify(p),
      Date.now(),
    );
    res.status(201).json({ key, pilot: id.slice(0, 8) });
  });
  app.post('/api/pilot/share', (_, res) => {
    const { snapshot, id } = res.locals.pilot;
    const { dailyBestDate, dailyBestScore } = JSON.parse(snapshot);
    if (dailyBestDate !== day() || !dailyBestScore) return res.sendStatus(409);
    db.prepare('UPDATE pilots SET day=?,best=? WHERE id=?').run(day(), dailyBestScore, id);
    res.json({ pilot: id.slice(0, 8) });
  });
  app.use('/api', (_, res) => res.sendStatus(404));
  app.use(express.static('dist'));
  app.use((err, req, res, next) => res.sendStatus(err.status || 500));
  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  createApp().listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
