const $ = (selector) => document.querySelector(selector);

const steps = {
  latency: $('#stepLatency'),
  download: $('#stepDownload'),
  upload: $('#stepUpload'),
};

const cards = {
  latency: $('#latencyCard'),
  download: $('#downloadCard'),
  upload: $('#uploadCard'),
};

const stateLabels = {
  latency: $('#latencyState'),
  download: $('#downloadState'),
  upload: $('#uploadState'),
};

const progressByStep = {
  idle: 0,
  latency: 18,
  latencyDone: 34,
  download: 52,
  downloadDone: 68,
  upload: 86,
  complete: 100,
};

function log(message) {
  const el = $('#log');
  el.textContent += `${new Date().toLocaleTimeString()}  ${message}\n`;
  el.scrollTop = el.scrollHeight;
}

function median(arr) {
  if (!arr.length) return null;
  const sorted = [...arr].sort((x, y) => x - y);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function clampNumber(value, min, max, fallback) {
  const parsed = Number.parseInt(value, 10);
  if (Number.isNaN(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

function setStatus(text, mode = 'ready') {
  const pill = $('#statusPill');
  $('#statusText').textContent = text;
  pill.classList.toggle('running', mode === 'running');
  pill.classList.toggle('error', mode === 'error');
}

function setProgress(key) {
  $('#progressBar').style.width = `${progressByStep[key] ?? 0}%`;
}

function setStep(activeStep) {
  const order = ['latency', 'download', 'upload'];
  const activeIndex = order.indexOf(activeStep);

  order.forEach((step, index) => {
    steps[step].classList.toggle('active', step === activeStep);
    steps[step].classList.toggle('done', activeIndex > index || activeStep === 'complete');
  });
}

function setMetricState(metric, label, className = '') {
  stateLabels[metric].textContent = label;
  cards[metric].classList.remove('testing', 'complete');
  if (className) cards[metric].classList.add(className);
}

function resetResults() {
  $('#latency').textContent = '--';
  $('#download').textContent = '--';
  $('#upload').textContent = '--';
  $('#downloadUnit').textContent = 'Mbps';
  $('#uploadUnit').textContent = 'Mbps';
  $('#downloadBar').style.width = '0%';
  $('#uploadBar').style.width = '0%';

  Object.keys(stateLabels).forEach((metric) => setMetricState(metric, 'Idle'));
  setStep('idle');
  setProgress('idle');
  setStatus('Ready');
}

async function measureLatency(samples = 7) {
  const times = [];

  for (let i = 0; i < samples; i++) {
    const startedAt = performance.now();
    try {
      const response = await fetch(`https://speed.cloudflare.com/__down?bytes=0&_=${Math.random()}`, { cache: 'no-store' });
      await response.text();
      const elapsed = performance.now() - startedAt;
      times.push(elapsed);
      log(`Latency sample ${i + 1}: ${elapsed.toFixed(1)} ms`);
    } catch (error) {
      log(`Latency sample ${i + 1} failed: ${error}`);
    }
  }

  return median(times);
}

async function measureDownload(sizeMB = 25) {
  const sizeBytes = Math.max(5, sizeMB) * 1024 * 1024;
  const url = `https://speed.cloudflare.com/__down?bytes=${sizeBytes}&_=${Math.random()}`;
  const startedAt = performance.now();
  const response = await fetch(url, { cache: 'no-store' });

  if (!response.ok) {
    throw new Error(`Download failed with HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
  }

  const seconds = (performance.now() - startedAt) / 1000;
  const mbps = (received * 8) / (seconds * 1024 * 1024);
  return { mbps, seconds, bytes: received };
}

async function measureUpload(sizeMB = 10) {
  const sizeBytes = Math.max(5, sizeMB) * 1024 * 1024;
  const buffer = new Uint8Array(sizeBytes);

  for (let i = 0; i < buffer.length; i += 4096) {
    buffer[i] = (i * 97) & 0xff;
  }

  const startedAt = performance.now();
  log('Upload test: POST to Cloudflare');

  const response = await fetch('https://speed.cloudflare.com/__up', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: buffer,
  });

  const seconds = (performance.now() - startedAt) / 1000;

  if (!response.ok) {
    throw new Error(`Upload failed with HTTP ${response.status}`);
  }

  await response.text();
  const received = buffer.length;
  const mbps = (received * 8) / (seconds * 1024 * 1024);
  return { mbps, seconds, bytes: received };
}

function setBar(id, valueMbps) {
  const pct = Math.max(0, Math.min(100, (valueMbps / 500) * 100));
  $(id).style.width = `${pct.toFixed(1)}%`;
}

function setBusy(isBusy) {
  $('#runBtn').disabled = isBusy;
  $('#runLabel').textContent = isBusy ? 'Testing...' : 'Run Test';
  $('#clearBtn').disabled = isBusy;
  ['#downloadSize', '#uploadSize', '#samples'].forEach((selector) => {
    $(selector).disabled = isBusy;
  });
}

async function runTest() {
  setBusy(true);
  resetResults();
  $('#log').textContent = '';
  setStatus('Testing', 'running');

  try {
    const samples = clampNumber($('#samples').value, 3, 20, 7);
    const dlSize = clampNumber($('#downloadSize').value, 5, 500, 25);
    const ulSize = clampNumber($('#uploadSize').value, 5, 250, 10);

    $('#samples').value = samples;
    $('#downloadSize').value = dlSize;
    $('#uploadSize').value = ulSize;

    setStep('latency');
    setProgress('latency');
    setMetricState('latency', 'Testing', 'testing');
    log(`Latency test started with ${samples} samples`);
    const latency = await measureLatency(samples);
    $('#latency').textContent = latency !== null ? latency.toFixed(1) : '--';
    setMetricState('latency', latency !== null ? 'Complete' : 'No data', latency !== null ? 'complete' : '');
    setProgress('latencyDone');

    setStep('download');
    setProgress('download');
    setMetricState('download', 'Testing', 'testing');
    log(`Download test started with ${dlSize} MB`);
    const { mbps: dlMbps, seconds: dlSec } = await measureDownload(dlSize);
    $('#download').textContent = dlMbps.toFixed(1);
    $('#downloadUnit').textContent = `Mbps (${dlSec.toFixed(1)}s)`;
    setBar('#downloadBar', dlMbps);
    setMetricState('download', 'Complete', 'complete');
    setProgress('downloadDone');

    setStep('upload');
    setProgress('upload');
    setMetricState('upload', 'Testing', 'testing');
    log(`Upload test started with ${ulSize} MB`);
    const { mbps: ulMbps, seconds: ulSec } = await measureUpload(ulSize);
    $('#upload').textContent = ulMbps.toFixed(1);
    $('#uploadUnit').textContent = `Mbps (${ulSec.toFixed(1)}s)`;
    setBar('#uploadBar', ulMbps);
    setMetricState('upload', 'Complete', 'complete');

    setStep('complete');
    setProgress('complete');
    setStatus('Complete');
    $('#runTime').textContent = `Last run ${new Date().toLocaleTimeString()}`;
    log('Test complete');
  } catch (error) {
    setStatus('Needs attention', 'error');
    log(`Error: ${error.message}`);
  } finally {
    setBusy(false);
  }
}

$('#runBtn').addEventListener('click', runTest);
$('#clearBtn').addEventListener('click', () => {
  $('#log').textContent = '';
  resetResults();
  $('#runTime').textContent = 'No run yet';
  log('Ready');
});

log('Ready');
