// Dashboard logic for the Smart Safety / Gas Leak Alert system.
// Polls the Flask backend every 5 s and wires the control + settings forms.

const DEVICE = document.body.dataset.device;
const POLL_MS = 5000;
const STALE_MS = 30000; // older than this with no new reading => "offline"

let chart;

// ── helpers ──────────────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);

async function getJSON(url) {
  const r = await fetch(url);
  return r.json();
}
async function postJSON(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json();
}

function fmtTime(s) {
  if (!s) return "–";
  // Stored as UTC; render in the viewer's local time for readable screenshots.
  const d = new Date(s.replace(" ", "T") + "Z");
  if (isNaN(d)) return s.replace("T", " ").slice(5, 19);
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

// ── chart ────────────────────────────────────────────────────────────────
function initChart() {
  const ctx = $("trend-chart").getContext("2d");
  chart = new Chart(ctx, {
    type: "line",
    data: { labels: [], datasets: [{
      label: "Gas value",
      data: [],
      borderColor: "#38bdf8",
      backgroundColor: "rgba(56,189,248,.15)",
      fill: true,
      tension: .3,
      pointRadius: 0,
    }]},
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "#8aa0b6" } } },
      scales: {
        x: { ticks: { color: "#8aa0b6", maxTicksLimit: 6 }, grid: { color: "#2a3a4e" } },
        y: { ticks: { color: "#8aa0b6" }, grid: { color: "#2a3a4e" } },
      },
    },
  });
}

// ── render ───────────────────────────────────────────────────────────────
function renderLatest(latest) {
  if (!latest) return;
  $("v-gas").textContent = latest.gas_value;
  $("v-temp").textContent = latest.temperature ?? "–";
  $("v-hum").textContent = latest.humidity ?? "–";
  $("v-motion").textContent = latest.motion_status ? "Detected" : "None";

  // Connection freshness. The DB stores created_at in UTC ("YYYY-MM-DD HH:MM:SS"),
  // so append "Z" to parse it as UTC regardless of the viewer's timezone.
  const age = Date.now() - new Date(latest.created_at.replace(" ", "T") + "Z").getTime();
  const online = age < STALE_MS;
  $("conn-dot").className = "dot " + (online ? "online" : "offline");
  $("conn-text").textContent = online ? "online" : "stale / offline";
}

function renderBanner(insight) {
  const banner = $("status-banner");
  const status = (insight.current_status || "SAFE").toLowerCase();
  banner.className = "banner " + status;
  $("status-label").textContent = insight.current_status || "SAFE";
  $("status-reco").textContent = insight.recommendation || "";
}

function renderInsight(ins) {
  const items = [
    ["Samples analysed", ins.sample_count],
    ["Average gas", ins.avg_gas],
    ["Peak gas", `${ins.max_gas} @ ${fmtTime(ins.max_gas_at)}`],
    ["Lowest gas", ins.min_gas],
    ["Average temperature", ins.avg_temperature != null ? ins.avg_temperature + " °C" : "–"],
    ["Average humidity", ins.avg_humidity != null ? ins.avg_humidity + " %" : "–"],
    ["Warning events", ins.warning_count],
    ["Danger events", ins.danger_count],
  ];
  $("insight-list").innerHTML = items
    .map(([k, v]) => `<li><span class="k">${k}</span><span class="v">${v}</span></li>`)
    .join("");

  // chart
  chart.data.labels = ins.trend.map((p) => fmtTime(p.t));
  chart.data.datasets[0].data = ins.trend.map((p) => p.gas);
  chart.update();
}

function renderHistory(readings) {
  const tb = $("history").querySelector("tbody");
  tb.innerHTML = readings
    .map((r) => `<tr>
      <td>${fmtTime(r.created_at)}</td>
      <td>${r.gas_value}</td>
      <td>${r.temperature ?? "–"}</td>
      <td>${r.humidity ?? "–"}</td>
      <td>${r.motion_status ? "Yes" : "–"}</td>
      <td><span class="pill ${r.status}">${r.status}</span></td>
    </tr>`)
    .join("");
}

function applySettings(s) {
  if (document.activeElement.tagName !== "INPUT") {
    $("set-gas").value = s.gas_threshold;
    $("set-temp").value = s.temp_threshold;
    $("set-interval").value = s.upload_interval;
  }
  const armed = s.alarm_enabled == 1;
  $("alarm-state").textContent = "Alarm: " + (armed ? "ARMED" : "DISARMED");
}

// ── poll loop ────────────────────────────────────────────────────────────
async function refresh() {
  try {
    const [data, insight, settings] = await Promise.all([
      getJSON(`/api/data?device_id=${DEVICE}&limit=30`),
      getJSON(`/api/insight?device_id=${DEVICE}`),
      getJSON(`/api/settings/${DEVICE}`),
    ]);
    renderLatest(data.latest);
    renderHistory(data.readings);
    if (insight.sample_count > 0) { renderBanner(insight); renderInsight(insight); }
    applySettings(settings);
  } catch (e) {
    console.error("refresh failed", e);
  }
}

// ── controls ─────────────────────────────────────────────────────────────
function wireMenu() {
  const items = document.querySelectorAll(".menu-item");
  items.forEach((btn) => {
    btn.addEventListener("click", () => {
      items.forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById(btn.dataset.target).classList.add("active");
      if (chart) chart.resize(); // redraw chart if it was hidden
    });
  });
}

function wireControls() {
  $("arm-btn").addEventListener("click", () =>
    postJSON("/api/command", { device_id: DEVICE, actuator: "system", command: "ARM" }));
  $("disarm-btn").addEventListener("click", () =>
    postJSON("/api/command", { device_id: DEVICE, actuator: "system", command: "DISARM" }));

  $("settings-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await postJSON(`/api/settings/${DEVICE}`, {
      gas_threshold: Number($("set-gas").value),
      temp_threshold: Number($("set-temp").value),
      upload_interval: Number($("set-interval").value),
    });
    const msg = $("settings-msg");
    msg.textContent = "Saved ✓";
    setTimeout(() => (msg.textContent = ""), 2000);
  });
}

// ── boot ─────────────────────────────────────────────────────────────────
initChart();
wireMenu();
wireControls();
refresh();
setInterval(refresh, POLL_MS);
