// Chart.js wrappers that follow the active colour theme.
let registry = [];

function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function destroyCharts() {
  registry.forEach((chart) => {
    try {
      chart.destroy();
    } catch (error) {
      console.warn('[study-tracker] Chart cleanup failed', error);
    }
  });
  registry = [];
}

function ready(canvas) {
  if (!window.Chart || !canvas) {
    if (canvas?.parentElement) {
      canvas.parentElement.innerHTML =
        '<p class="muted tiny" style="display:grid;place-items:center;height:100%;text-align:center">Charts need an internet connection to load.</p>';
    }
    return false;
  }
  return true;
}

function baseOptions() {
  const muted = cssVar('--muted') || '#93a1b7';
  const grid = cssVar('--chart-grid') || 'rgba(148,163,184,.12)';
  return { muted, grid };
}

export function barChart(canvas, { labels, values, label = 'Minutes' }) {
  if (!ready(canvas)) return null;
  const { muted, grid } = baseOptions();
  const primary = cssVar('--primary') || '#8b7cf8';
  const chart = new window.Chart(canvas, {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label,
          data: values,
          backgroundColor: primary,
          hoverBackgroundColor: primary,
          borderRadius: 7,
          borderSkipped: false,
          maxBarThickness: 38
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 450 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(10,14,22,.94)',
          titleColor: '#fff',
          bodyColor: '#dfe6f3',
          padding: 10,
          cornerRadius: 8,
          displayColors: false,
          callbacks: {
            label: (context) => {
              const minutes = context.parsed.y || 0;
              return minutes >= 60 ? `${(minutes / 60).toFixed(1)} hours` : `${minutes} minutes`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          border: { display: false },
          ticks: { color: muted, font: { size: 11, weight: '600' } }
        },
        y: {
          beginAtZero: true,
          grid: { color: grid, drawTicks: false },
          border: { display: false },
          ticks: {
            color: muted,
            font: { size: 11 },
            padding: 6,
            callback: (value) => (value >= 60 ? `${Math.round((value / 60) * 10) / 10}h` : `${value}m`)
          }
        }
      }
    }
  });
  registry.push(chart);
  return chart;
}

export function doughnutChart(canvas, entries) {
  if (!ready(canvas)) return null;
  const { muted } = baseOptions();
  const chart = new window.Chart(canvas, {
    type: 'doughnut',
    data: {
      labels: entries.map((entry) => entry.label),
      datasets: [
        {
          data: entries.map((entry) => entry.value),
          backgroundColor: entries.map((entry) => entry.color),
          borderWidth: 0,
          hoverOffset: 7,
          spacing: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      animation: { duration: 450 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(10,14,22,.94)',
          titleColor: '#fff',
          bodyColor: '#dfe6f3',
          padding: 10,
          cornerRadius: 8,
          callbacks: {
            label: (context) => {
              const minutes = context.parsed || 0;
              const hours = minutes / 60;
              return ` ${hours >= 1 ? `${hours.toFixed(1)}h` : `${minutes}m`}`;
            }
          }
        }
      }
    },
    plugins: [
      {
        id: 'centerText',
        afterDraw(chart) {
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          const total = entries.reduce((sum, entry) => sum + entry.value, 0);
          const cx = (chartArea.left + chartArea.right) / 2;
          const cy = (chartArea.top + chartArea.bottom) / 2;
          ctx.save();
          ctx.textAlign = 'center';
          ctx.fillStyle = cssVar('--text') || '#fff';
          ctx.font = '700 19px "Plus Jakarta Sans", sans-serif';
          ctx.fillText(`${(total / 60).toFixed(1)}h`, cx, cy - 1);
          ctx.fillStyle = muted;
          ctx.font = '600 10px "Plus Jakarta Sans", sans-serif';
          ctx.fillText('TOTAL', cx, cy + 15);
          ctx.restore();
        }
      }
    ]
  });
  registry.push(chart);
  return chart;
}
