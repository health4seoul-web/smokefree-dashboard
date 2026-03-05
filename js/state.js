// Chart.js 플러그인 전역 등록
Chart.register(ChartDataLabels);

let globalData = {
    registration: null,
    counseling: null,
    success_rate: null,
    health_survey: null,
    population: null
};

// 차트 인스턴스 저장 (재렌더링 시 destroy용)
let chartInstances = {};

function destroyChart(chartId) {
    if (chartInstances[chartId]) {
        chartInstances[chartId].destroy();
        delete chartInstances[chartId];
    }
}