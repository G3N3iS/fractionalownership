// charts.js
export function buildPie(ctx, labels, data){
  return new Chart(ctx, {
    type: "pie",
    data: { labels, datasets: [{ data, borderWidth: 1 }] },
    options: {
      responsive: true,
      plugins: {
        legend: { position: "bottom", labels: { color: "rgba(255,255,255,0.78)" } },
        tooltip: { callbacks: { label: (c) => `${c.label}: ${Number(c.raw).toFixed(2)}%` } }
      }
    }
  });
}

export function updatePie(chart, labels, data){
  chart.data.labels = labels;
  chart.data.datasets[0].data = data;
  chart.update();
}

export function buildLine(ctx, labels, data, yLabel = "Amount"){
  return new Chart(ctx, {
    type: "line",
    data: {
      labels,
      datasets: [{
        label: yLabel,
        data,
        tension: 0.25,
        pointRadius: 3,
        borderWidth: 2,
        fill: false
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { labels: { color: "rgba(255,255,255,0.78)" } } },
      scales: {
        x: { ticks: { color: "rgba(255,255,255,0.68)" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { ticks: { color: "rgba(255,255,255,0.68)" }, grid: { color: "rgba(255,255,255,0.06)" } }
      }
    }
  });
}

export function updateLine(chart, labels, data){
  chart.data.labels = labels;
  chart.data.datasets[0].data = data;
  chart.update();
}

export function buildStackedBar(ctx, labels, logisticsData, distributableData){
  return new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Logistics", data: logisticsData, borderWidth: 1 },
        { label: "Distributable", data: distributableData, borderWidth: 1 }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { position: "bottom", labels: { color: "rgba(255,255,255,0.78)" } } },
      scales: {
        x: { stacked: true, ticks: { color: "rgba(255,255,255,0.68)" }, grid: { color: "rgba(255,255,255,0.06)" } },
        y: { stacked: true, ticks: { color: "rgba(255,255,255,0.68)" }, grid: { color: "rgba(255,255,255,0.06)" } }
      }
    }
  });
}

export function updateStackedBar(chart, labels, logisticsData, distributableData){
  chart.data.labels = labels;
  chart.data.datasets[0].data = logisticsData;
  chart.data.datasets[1].data = distributableData;
  chart.update();
}
