const $ = (id) => document.getElementById(id),
  safeGet = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? fallback;
    } catch {
      return fallback;
    }
  },
  save = (key, v) => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {}
  };
let history = safeGet("pulse-results", []),
  theme = safeGet("pulse-theme", "dark"),
  unit = safeGet("pulse-unit", "Mbps"),
  current = history.at(-1),
  running = false;
function speed(v) {
  return (v / (unit === "MB/s" ? 8 : 1)).toFixed(1);
}
function applyTheme() {
  document.body.classList.toggle("light", theme === "light");
  $("appearance").value = theme;
  $("theme").textContent = theme === "dark" ? "☼" : "☾";
  drawChart();
}
function render() {
  document.querySelectorAll(".unit").forEach((e) => (e.textContent = unit));
  $("scaleMax").textContent = unit === "MB/s" ? "25+" : "200+";
  $("units").value = unit;
  renderRows();
  drawChart();
  $("preview").textContent = current ? "Latest result" : "Ready";
  $("gcaption").textContent = current
    ? new Date(current.date).toLocaleString()
    : "Start a test to measure your speed";
  document.querySelector(".quality-badge").textContent = current ? "✓" : "—";
  $("qualitySubtitle").textContent = current
    ? "Estimated from your last test"
    : "Run a test to see results";
  if (!current) {
    for (const id of [
      "down",
      "up",
      "ping",
      "jitter",
      "gvalue",
      "downStatus",
      "upStatus",
      "pingStatus",
      "jitterStatus",
      "qualityTitle",
      "stream",
      "gaming",
      "calls",
    ])
      $(id).textContent = "—";
    $("arc").style.setProperty("--progress", "0deg");
    $("state").textContent = "Ready to test";
    return;
  }
  $("down").textContent = speed(current.down);
  $("up").textContent = speed(current.up);
  $("ping").textContent = current.ping;
  $("jitter").textContent = current.jitter.toFixed(1);
  $("gvalue").textContent = speed(current.down);
  $("arc").style.setProperty(
    "--progress",
    Math.min(1, current.down / 200) * 270 + "deg",
  );
  $("downStatus").textContent =
    current.down >= 75 ? "Excellent" : current.down >= 10 ? "Good" : "Limited";
  $("upStatus").textContent =
    current.up >= 20 ? "Excellent" : current.up >= 2 ? "Good" : "Limited";
  $("pingStatus").textContent = current.ping < 30 ? "Low latency" : "Moderate";
  $("jitterStatus").textContent = current.jitter < 8 ? "Stable" : "Variable";
  $("qualityTitle").textContent =
    current.down < 10 || current.up < 2 || current.ping > 150
      ? "Limited"
      : current.down >= 75 && current.ping < 30
        ? "Excellent"
        : current.ping < 100
          ? "Good"
          : "Limited";
  $("stream").textContent = current.down >= 25 ? "Excellent" : "Limited";
  $("gaming").textContent =
    current.ping < 30 ? "Excellent" : current.ping < 100 ? "Good" : "Limited";
  $("calls").textContent =
    current.up >= 10 ? "Excellent" : current.up >= 2 ? "Good" : "Limited";
}
function renderRows() {
  const tbody = $("rows");
  tbody.replaceChildren();
  if (!history.length) {
    const r = tbody.insertRow();
    const c = r.insertCell();
    c.colSpan = 6;
    c.className = "empty";
    c.textContent = "No saved tests yet.";
    return;
  }
  [...history].reverse().forEach((r) => {
    const tr = tbody.insertRow();
    [
      new Date(r.date).toLocaleString(),
      r.region,
      speed(r.down) + " " + unit,
      speed(r.up) + " " + unit,
      r.ping + " ms",
      r.jitter.toFixed(1) + " ms",
    ].forEach((v) => {
      tr.insertCell().textContent = v;
    });
  });
}
function drawChart() {
  let c = $("historyChart"),
    rect = c.getBoundingClientRect();
  if (!rect.width) return;
  let dpr = devicePixelRatio || 1;
  c.width = rect.width * dpr;
  c.height = rect.height * dpr;
  let ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  let w = rect.width,
    h = rect.height,
    L = 39,
    R = 8,
    T = 9,
    B = 24;
  let css = getComputedStyle(document.body),
    line = css.getPropertyValue("--border"),
    muted = css.getPropertyValue("--muted"),
    mint = css.getPropertyValue("--mint"),
    purple = css.getPropertyValue("--purple");
  let data = history.slice(-7);
  let max = Math.max(
    150,
    Math.ceil(Math.max(...data.map((v) => Math.max(v.down, v.up)), 0) / 50) *
      50,
  );
  ctx.font = "11px system-ui";
  ctx.textAlign = "right";
  for (let k = 0; k <= 3; k++) {
    let y = T + ((h - T - B) * k) / 3;
    ctx.strokeStyle = line;
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(w - R, y);
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.fillText(
      Math.round((max * (1 - k / 3)) / (unit === "MB/s" ? 8 : 1)),
      L - 8,
      y + 4,
    );
  }
  if (!data.length) return;
  let X = (i) => L + ((w - L - R) * i) / Math.max(data.length - 1, 1);
  let Y = (v) => T + (h - T - B) * (1 - v / max);
  ctx.textAlign = "center";
  data.forEach((r, i) => {
    if (i === 0 || i === data.length - 1 || i % 2 === 0) {
      let x = Math.max(L + 7, Math.min(w - 28, X(i)));
      ctx.fillStyle = muted;
      ctx.fillText(
        new Date(r.date).toLocaleDateString("en", {
          month: "short",
          day: "numeric",
        }),
        x,
        h - 5,
      );
    }
  });
  for (let [key, color] of [
    ["down", mint],
    ["up", purple],
  ]) {
    ctx.beginPath();
    data.forEach((v, i) =>
      i ? ctx.lineTo(X(i), Y(v[key])) : ctx.moveTo(X(i), Y(v[key])),
    );
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
    data.forEach((v, i) => {
      ctx.beginPath();
      ctx.arc(X(i), Y(v[key]), 3, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }
}
function show(screen) {
  document
    .querySelectorAll(".screen")
    .forEach((x) => (x.hidden = x.id !== screen));
  document.querySelectorAll(".nav").forEach((x) => {
    x.classList.toggle("active", x.dataset.screen === screen);
    x.setAttribute(
      "aria-current",
      x.dataset.screen === screen ? "page" : "false",
    );
  });
  if (screen === "test") requestAnimationFrame(drawChart);
}
document
  .querySelectorAll("[data-screen]")
  .forEach((b) => b.addEventListener("click", () => show(b.dataset.screen)));
$("theme").onclick = () => {
  theme = theme === "light" ? "dark" : "light";
  save("pulse-theme", theme);
  applyTheme();
};
$("appearance").onchange = (e) => {
  theme = e.target.value;
  save("pulse-theme", theme);
  applyTheme();
};
$("units").onchange = (e) => {
  unit = e.target.value;
  save("pulse-unit", unit);
  render();
};
$("clear").onclick = () => {
  if (confirm("Clear all locally saved tests?")) {
    history = [];
    save("pulse-results", history);
    current = null;
    render();
  }
};
$("export").onclick = () => {
  let csv = [
    "Date,Server,Download Mbps,Upload Mbps,Ping ms,Jitter ms",
    ...history.map((r) =>
      [
        r.date,
        '"' + r.region.replaceAll('"', '""') + '"',
        r.down,
        r.up,
        r.ping,
        r.jitter,
      ].join(","),
    ),
  ].join("\n");
  let u = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  let a = document.createElement("a");
  a.href = u;
  a.download = "pulse-history.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 500);
};
function log(message) {
  const el = $("log");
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

async function measureLatency(samples = 7) {
  const times = [];

  for (let i = 0; i < samples; i++) {
    const startedAt = performance.now();
    try {
      const response = await fetch(
        `https://speed.cloudflare.com/__down?bytes=0&_=${Math.random()}`,
        { cache: "no-store", signal: AbortSignal.timeout(60000) },
      );
      if (!response.ok) throw new Error(response.status);
      await response.text();
      const elapsed = performance.now() - startedAt;
      times.push(elapsed);
      log(`Latency sample ${i + 1}: ${elapsed.toFixed(1)} ms`);
    } catch (error) {
      log(`Latency sample ${i + 1} failed: ${error}`);
    }
  }

  if (times.length < 2) throw new Error("Not enough ping samples");
  const differences = times.slice(1).map((t, i) => Math.abs(t - times[i]));
  return {
    ping: Math.round(median(times)),
    jitter: differences.reduce((a, b) => a + b, 0) / differences.length,
  };
}

async function measureDownload(sizeMB = 25) {
  const sizeBytes = Math.max(5, sizeMB) * 1024 * 1024;
  const url = `https://speed.cloudflare.com/__down?bytes=${sizeBytes}&_=${Math.random()}`;
  const startedAt = performance.now();
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    throw new Error(`Download failed with HTTP ${response.status}`);
  }

  const reader = response.body.getReader();
  let received = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    const elapsed = performance.now() - startedAt;
    if (elapsed > 100) gauge((received * 8000) / elapsed / 1048576);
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
  log("Upload test: POST to Cloudflare");

  const response = await fetch("https://speed.cloudflare.com/__up", {
    method: "POST",
    signal: AbortSignal.timeout(60000),
    headers: { "Content-Type": "text/plain" },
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

const fields = ["downloadSize", "uploadSize", "samples"].map($);
function configure() {
  for (const field of fields)
    field.value = Math.round(
      clampNumber(
        field.value,
        Number(field.min),
        Number(field.max),
        Number(field.defaultValue),
      ),
    );
  $("payload").textContent =
    Number($("downloadSize").value) +
    Number($("uploadSize").value) +
    " MB per test";
}
fields.forEach((field) => (field.onchange = configure));
function gauge(value) {
  $("gvalue").textContent = speed(value);
  $("arc").style.setProperty(
    "--progress",
    Math.min(1, value / 200) * 270 + "deg",
  );
}
$("start").onclick = async () => {
  if (running) return;
  configure();
  running = true;
  const controls = [$("start"), $("units"), $("clear"), ...fields];
  controls.forEach((c) => (c.disabled = true));
  $("log").textContent = "";
  $("start").textContent = "Testing…";
  $("state").textContent = "Testing";
  $("preview").textContent = "In progress";
  $("gcaption").textContent = "Measuring ping and jitter…";
  gauge(0);
  let errorMessage;
  try {
    const result = await measureLatency(Number($("samples").value));
    $("ping").textContent = result.ping;
    $("jitter").textContent = result.jitter.toFixed(1);
    $("gcaption").textContent = "Downloading…";
    const { mbps: down } = await measureDownload(
      Number($("downloadSize").value),
    );
    if (!Number.isFinite(down) || down <= 0)
      throw new Error("Invalid download");
    gauge(down);
    $("down").textContent = speed(down);
    $("gcaption").textContent = "Measuring upload…";
    const { mbps: up } = await measureUpload(Number($("uploadSize").value));
    if (!Number.isFinite(up) || up <= 0) throw new Error("Invalid upload");
    current = {
      ...result,
      down,
      up,
      date: new Date().toISOString(),
      region: "Cloudflare",
    };
    history = [...history, current].slice(-100);
    save("pulse-results", history);
    log("Test complete");
  } catch (error) {
    errorMessage = "Test failed. Check your connection and retry.";
    log(error.message);
  } finally {
    running = false;
    controls.forEach((c) => (c.disabled = false));
    $("start").innerHTML = '<span class="play">▶</span> Test again';
    render();
    $("state").textContent = errorMessage ? "Test failed" : "Test complete";
    if (errorMessage) $("gcaption").textContent = errorMessage;
  }
};
window.addEventListener("resize", drawChart);
configure();
applyTheme();
render();
