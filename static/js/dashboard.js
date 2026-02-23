/* ══════════════════════════════════════════
   Global Daily Monitoring — Frontend Logic
   ══════════════════════════════════════════ */

'use strict';

// ── Chart instances ──────────────────────
const charts = {};

// ── Countdown state ──────────────────────
let cdTimer = null;
let cdValue = 30;

// ══════════════════════════════════════════
// Formatting helpers
// ══════════════════════════════════════════
function fmt(num, dec = 2) {
  if (num === null || num === undefined || isNaN(num)) return '—';
  return Number(num).toLocaleString('ko-KR', {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function fmtChange(change, pct) {
  if (change === null || change === undefined) {
    return { chgStr: '—', pctStr: '—', cls: 'neu' };
  }
  const cls    = change > 0 ? 'pos' : change < 0 ? 'neg' : 'neu';
  const arrow  = change > 0 ? '▲' : change < 0 ? '▼' : '─';
  const sign   = change > 0 ? '+' : '';
  const chgStr = `${arrow} ${sign}${fmt(change)}`;
  const pctStr = `${sign}${fmt(pct)}%`;
  return { chgStr, pctStr, cls };
}

// ══════════════════════════════════════════
// Table rendering
// ══════════════════════════════════════════
function renderTable(tbodyId, items, priceDec = 2) {
  const tbody = document.getElementById(tbodyId);
  if (!tbody) return;

  if (!items || items.length === 0) {
    tbody.innerHTML = '<tr><td colspan="4" class="loading">데이터 없음</td></tr>';
    return;
  }

  const rows = items.map(item => {
    const { chgStr, pctStr, cls } = fmtChange(item.change, item.change_pct);
    const price = item.price !== null ? fmt(item.price, priceDec) : '—';
    return `<tr>
      <td>${item.name}</td>
      <td class="r">${price}</td>
      <td class="r ${cls}">${chgStr}</td>
      <td class="r ${cls}">${pctStr}</td>
    </tr>`;
  });

  tbody.innerHTML = rows.join('');
}

function refreshTables(data) {
  if (!data) return;
  if (data.equity)    renderTable('equityTable',    data.equity.items,    2);
  if (data.bond)      renderTable('bondTable',      data.bond.items,      2);
  if (data.fx)        renderTable('fxTable',        data.fx.items,        2);
  if (data.commodity) renderTable('commodityTable', data.commodity.items, 2);
  if (data.risk)      renderTable('riskTable',      data.risk.items,      2);
  if (data.stocks)    renderTable('stocksTable',    data.stocks.items,    2);
}

// ══════════════════════════════════════════
// Chart helpers
// ══════════════════════════════════════════
const CHART_DEFAULTS = {
  type: 'line',
  options: {
    responsive: true,
    maintainAspectRatio: true,
    animation: false,
    elements: { point: { radius: 0 } },
    plugins: {
      legend: { display: false },
      tooltip: { mode: 'index', intersect: false,
        callbacks: {
          title: items => items[0]?.label ?? '',
        }
      },
    },
    scales: {
      x: {
        display: false,
        grid: { color: '#1e2d4a' },
      },
      y: {
        display: true,
        grid: { color: 'rgba(30,45,74,0.4)' },
        ticks: { color: '#7090b8', font: { size: 9 }, maxTicksLimit: 4 },
      },
    },
  },
};

function makeDataset(label, color, yAxisID) {
  const ds = {
    label,
    data: [],
    borderColor: color,
    backgroundColor: color + '18',
    fill: true,
    tension: 0.3,
    borderWidth: 1.5,
  };
  if (yAxisID) ds.yAxisID = yAxisID;
  return ds;
}

function createSimpleChart(canvasId, label, color, height = 110) {
  const el = document.getElementById(canvasId);
  if (!el) return null;
  el.height = height;
  const cfg = JSON.parse(JSON.stringify(CHART_DEFAULTS));
  cfg.data = { labels: [], datasets: [makeDataset(label, color)] };
  return new Chart(el, cfg);
}

// ── Dual-axis chart (KOSPI vs S&P500) ────
function createKOSPIChart() {
  const el = document.getElementById('chartKOSPI');
  if (!el) return;
  el.height = 130;

  charts.kospi = new Chart(el, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        { ...makeDataset('KOSPI',  '#40c4ff', 'yL'), fill: false },
        { ...makeDataset('S&P500', '#ff9800', 'yR'), fill: false },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      animation: false,
      elements: { point: { radius: 0 } },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#7090b8', font: { size: 9 }, boxWidth: 10 },
        },
        tooltip: { mode: 'index', intersect: false },
      },
      scales: {
        x: { display: false },
        yL: {
          display: true, position: 'left',
          grid: { color: 'rgba(30,45,74,0.4)' },
          ticks: { color: '#40c4ff', font: { size: 9 }, maxTicksLimit: 4 },
        },
        yR: {
          display: true, position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#ff9800', font: { size: 9 }, maxTicksLimit: 4 },
        },
      },
    },
  });
}

// ── Dual-line Bond chart ──────────────────
function createBondChart() {
  const el = document.getElementById('chartBond');
  if (!el) return;
  el.height = 110;

  charts.bond = new Chart(el, {
    type: 'line',
    data: {
      labels: [],
      datasets: [
        { ...makeDataset('10Y', '#00e676'), fill: false },
        { ...makeDataset('30Y', '#ff3d57'), fill: false },
      ],
    },
    options: {
      responsive: true, maintainAspectRatio: true, animation: false,
      elements: { point: { radius: 0 } },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#7090b8', font: { size: 9 }, boxWidth: 10 },
        },
        tooltip: { mode: 'index', intersect: false },
      },
      scales: {
        x: { display: false },
        y: {
          display: true,
          grid: { color: 'rgba(30,45,74,0.4)' },
          ticks: { color: '#7090b8', font: { size: 9 }, maxTicksLimit: 4 },
        },
      },
    },
  });
}

// ── Init all charts ───────────────────────
function initCharts() {
  createKOSPIChart();
  createBondChart();
  charts.fx  = createSimpleChart('chartFX',  'USD/KRW',       '#ffd740');
  charts.dxy = createSimpleChart('chartDXY', 'Dollar Index',  '#40c4ff');
  charts.wti = createSimpleChart('chartWTI', 'WTI',           '#ff9800');
  charts.vix = createSimpleChart('chartVIX', 'VIX',           '#ff3d57');
}

// ── Update chart data ─────────────────────
function patchChart(chartObj, dates, values) {
  if (!chartObj) return;
  chartObj.data.labels           = dates;
  chartObj.data.datasets[0].data = values;
  chartObj.update('none');
}

function refreshCharts(hist) {
  if (!hist) return;

  // KOSPI vs S&P500
  if (hist.KOSPI && hist.SP500 && charts.kospi) {
    charts.kospi.data.labels           = hist.KOSPI.dates;
    charts.kospi.data.datasets[0].data = hist.KOSPI.values;
    charts.kospi.data.datasets[1].data = hist.SP500.values;
    charts.kospi.update('none');
  }

  // Bond
  if (hist.TNX && hist.TYX && charts.bond) {
    charts.bond.data.labels           = hist.TNX.dates;
    charts.bond.data.datasets[0].data = hist.TNX.values;
    charts.bond.data.datasets[1].data = hist.TYX.values;
    charts.bond.update('none');
  }

  if (hist.USDKRW) patchChart(charts.fx,  hist.USDKRW.dates, hist.USDKRW.values);
  if (hist.DXY)    patchChart(charts.dxy, hist.DXY.dates,    hist.DXY.values);
  if (hist.WTI)    patchChart(charts.wti, hist.WTI.dates,    hist.WTI.values);
  if (hist.VIX)    patchChart(charts.vix, hist.VIX.dates,    hist.VIX.values);
}

// ══════════════════════════════════════════
// API fetchers
// ══════════════════════════════════════════
async function fetchData() {
  try {
    const res  = await fetch('/api/data');
    const json = await res.json();
    refreshTables(json.data);
    if (json.last_update) {
      document.getElementById('lastUpdate').textContent = json.last_update;
    }
  } catch (e) {
    console.error('[fetchData]', e);
  }
}

async function fetchHistory() {
  try {
    const res  = await fetch('/api/history');
    const json = await res.json();
    refreshCharts(json);
  } catch (e) {
    console.error('[fetchHistory]', e);
  }
}

// ══════════════════════════════════════════
// Countdown & auto-refresh
// ══════════════════════════════════════════
function startCountdown() {
  clearInterval(cdTimer);
  cdValue = 30;
  document.getElementById('countdown').textContent = cdValue;

  cdTimer = setInterval(async () => {
    cdValue -= 1;
    document.getElementById('countdown').textContent = cdValue;

    if (cdValue <= 0) {
      clearInterval(cdTimer);
      await fetchData();
      startCountdown();
    }
  }, 1000);
}

// ══════════════════════════════════════════
// Bootstrap
// ══════════════════════════════════════════
async function init() {
  initCharts();
  await fetchData();
  await fetchHistory();
  startCountdown();

  // Refresh charts every 10 minutes
  setInterval(fetchHistory, 10 * 60 * 1000);
}

document.addEventListener('DOMContentLoaded', init);
