// chart-defaults.js
// 금연사업 대시보드 - 공공 디자인 시스템 Chart.js 전역 기본값
// 모든 탭 JS 파일보다 먼저 로드되어야 함

if (typeof Chart !== 'undefined') {
    Chart.defaults.font.family = "'Noto Sans KR', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
    Chart.defaults.font.size = 12;
    Chart.defaults.color = '#5B6476';
    Chart.defaults.borderColor = '#DDE1EA';
    Chart.defaults.plugins.legend.labels.color = '#1A2642';
    Chart.defaults.plugins.legend.labels.font = {
        family: "'Noto Sans KR', sans-serif",
        size: 14,
        weight: 'bold'
    };
    Chart.defaults.plugins.legend.labels.padding = 20;
    if (Chart.defaults.scale) {
        Chart.defaults.scale.grid = Chart.defaults.scale.grid || {};
        Chart.defaults.scale.grid.color = '#EDF0F5';
        Chart.defaults.scale.ticks = Chart.defaults.scale.ticks || {};
        Chart.defaults.scale.ticks.color = '#5B6476';
    }
}
