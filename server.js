const express = require('express');
const app = express();
const path = require('path');

// Serve static files
app.use(express.static(path.join(__dirname, 'public')));

// Disable caching for dynamic test endpoints
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.set('Pragma', 'no-cache');
  res.set('Expires', '0');
  res.set('Surrogate-Control', 'no-store');
  next();
});

// Parse raw bodies for upload (we'll read the stream directly)
app.post('/upload', (req, res) => {
  let bytes = 0;
  req.on('data', (chunk) => {
    bytes += chunk.length;
  });
  req.on('end', () => {
    // Send how many bytes we received back
    res.json({ received: bytes });
  });
});

// Generate a stream of random bytes for download testing
app.get('/download', (req, res) => {
  // size in bytes, default ~25MB
  const size = Math.max(1024, parseInt(req.query.size || `${25 * 1024 * 1024}`, 10));
  res.set('Content-Type', 'application/octet-stream');
  res.set('Content-Length', size);

  // Stream in chunks to avoid huge memory usage
  const chunkSize = 64 * 1024; // 64KB
  let sent = 0;
  const sendChunk = () => {
    while (sent < size) {
      const remaining = size - sent;
      const currentSize = Math.min(chunkSize, remaining);
      const buf = Buffer.allocUnsafe(currentSize);
      // Fill with pseudo-random data
      for (let i = 0; i < currentSize; i++) buf[i] = (i * 251 + sent) & 0xff;
      const canContinue = res.write(buf);
      sent += currentSize;
      if (!canContinue) {
        res.once('drain', sendChunk);
        return;
      }
    }
    res.end();
  };
  sendChunk();
});

// Simple latency endpoint
app.get('/ping', (req, res) => {
  res.json({ t: Date.now() });
});

// Fallback to index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 8080;
const server = app.listen(PORT, () => {
  console.log(`Speed test server running on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Try setting a different port with PORT=<port> npm start`);
    process.exit(1);
  }
  throw err;
});