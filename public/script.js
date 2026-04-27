const $ = (sel) => document.querySelector(sel);
const log = (msg) => { const el = $('#log'); el.textContent += `${new Date().toLocaleTimeString()}  ${msg}\n`; el.scrollTop = el.scrollHeight; };

function median(arr) {
  if (!arr.length) return null;
  const a = [...arr].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

async function measureLatency(samples = 7) {
  const times = [];
  for (let i = 0; i < samples; i++) {
    const t0 = performance.now();
    try {
      const resp = await fetch('/ping?i=' + i + '&_=' + Math.random(), { cache: 'no-store' });
      await resp.json();
      const t1 = performance.now();
      times.push(t1 - t0);
      log(`Latency sample ${i + 1}: ${(t1 - t0).toFixed(1)} ms`);
    } catch (e) {
      log(`Latency sample ${i + 1} failed: ${e}`);
    }
  }
  return median(times);
}

async function measureDownload(sizeMB = 25) {
  const sizeBytes = Math.max(5, sizeMB) * 1024 * 1024;
  const url = `/download?size=${sizeBytes}&_=${Math.random()}`;
  const t0 = performance.now();
  const resp = await fetch(url, { cache: 'no-store' });

  const reader = resp.body.getReader();
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
  }
  const t1 = performance.now();
  const seconds = (t1 - t0) / 1000;
  const mbps = (received * 8) / (seconds * 1024 * 1024);
  return { mbps, seconds, bytes: received };
}

async function measureUpload(sizeMB = 10) {
  const sizeBytes = Math.max(5, sizeMB) * 1024 * 1024;
  // Allocate buffer and fill with some pseudo-random data to prevent network compression
  const buffer = new Uint8Array(sizeBytes);
  for (let i = 0; i < buffer.length; i += 4096) {
    buffer[i] = (i * 97) & 0xff;
  }

  const t0 = performance.now();
  let received = 0;
  let t1 = 0;
  const uploadUrl = '/upload';
  try {
    log(`Upload test: POST ${uploadUrl}`);
    const resp = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buffer,
    });
    t1 = performance.now();
    if (!resp.ok) {
      log(`Upload failed: HTTP ${resp.status} ${resp.statusText}`);
      return { mbps: 0, seconds: 0, bytes: 0 };
    }
    const data = await resp.json();
    received = data.received;
  } catch (e) {
    t1 = performance.now();
    log(`Upload error: ${e?.message || e}`);
    return { mbps: 0, seconds: 0, bytes: 0 };
  }
  const seconds = (t1 - t0) / 1000;
  const mbps = (received * 8) / (seconds * 1024 * 1024);
  return { mbps, seconds, bytes: received };
}

function setBar(id, valueMbps) {
  // Normalize to a 0–100% scale with a soft cap at 500 Mbps
  const pct = Math.max(0, Math.min(100, (valueMbps / 500) * 100));
  $(id).style.width = pct.toFixed(1) + '%';
}

async function runTest() {
  $('#runBtn').disabled = true;
  $('#runBtn').textContent = 'Testing…';
  $('#log').textContent = '';

  try {
    const samples = parseInt($('#samples').value, 10) || 7;
    const dlSize = parseInt($('#downloadSize').value, 10) || 25;
    const ulSize = parseInt($('#uploadSize').value, 10) || 10;

    log('Starting latency test…');
    const lat = await measureLatency(samples);
    $('#latency').textContent = lat !== null ? lat.toFixed(1) : '–';

    log('Starting download test…');
    const { mbps: dlMbps, seconds: dlSec } = await measureDownload(dlSize);
    $('#download').textContent = dlMbps.toFixed(1);
    $('#downloadUnit').textContent = ` Mbps (${dlSec.toFixed(1)}s)`;
    setBar('#downloadBar', dlMbps);

    log('Starting upload test…');
    const { mbps: ulMbps, seconds: ulSec } = await measureUpload(ulSize);
    $('#upload').textContent = ulMbps.toFixed(1);
    $('#uploadUnit').textContent = ` Mbps (${ulSec.toFixed(1)}s)`;
    setBar('#uploadBar', ulMbps);
  } catch (e) {
    log('Error: ' + e.message);
  } finally {
    $('#runBtn').disabled = false;
    $('#runBtn').textContent = 'Run Test';
  }
}

$('#runBtn').addEventListener('click', runTest);

log('Ready!');