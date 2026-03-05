const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 3000;
const SCORES_FILE = path.join(__dirname, 'scores.json');
const MAX_SCORES = 10;

function loadScores() {
  try {
    return JSON.parse(fs.readFileSync(SCORES_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function saveScores(scores) {
  fs.writeFileSync(SCORES_FILE, JSON.stringify(scores, null, 2));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > 1024) { req.destroy(); reject(new Error('Body too large')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}

function sendJSON(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(data));
}

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
};

const server = http.createServer(async (req, res) => {
  // API: GET high scores
  if (req.method === 'GET' && req.url === '/api/scores') {
    return sendJSON(res, 200, loadScores());
  }

  // API: POST new score
  if (req.method === 'POST' && req.url === '/api/scores') {
    try {
      const body = await parseBody(req);
      const name = String(body.name || '').trim().slice(0, 20);
      const score = Number(body.score);
      const linesCleared = Number(body.lines) || 0;
      const level = Number(body.level) || 1;

      if (!name || !Number.isFinite(score) || score < 0) {
        return sendJSON(res, 400, { error: 'Invalid name or score' });
      }

      const scores = loadScores();
      scores.push({ name, score, lines: linesCleared, level, date: new Date().toISOString() });
      scores.sort((a, b) => b.score - a.score);
      scores.splice(MAX_SCORES);
      saveScores(scores);
      return sendJSON(res, 201, scores);
    } catch (e) {
      return sendJSON(res, 400, { error: e.message });
    }
  }

  // Serve static files
  let filePath = req.url === '/' ? '/tetris.html' : req.url;
  // Prevent path traversal
  const safePath = path.normalize(filePath).replace(/^(\.\.[\/\\])+/, '');
  const fullPath = path.join(__dirname, safePath);
  if (!fullPath.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  const ext = path.extname(fullPath);
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(fullPath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end('Not found');
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(data);
    }
  });
});

server.listen(PORT, () => {
  console.log(`Tetris server running at http://localhost:${PORT}`);
});
