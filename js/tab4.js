/**
 * tab4: 지역사회건강조사 분석 (원데이터 복합표본분석)
 */

// 현재 분석 결과 캐시
let hsAnalysisData = null;
let hsCrossData = null;
let hsDistrictCompareData = null;

// 현재 분석 중인 지표 (자치구 비교 동기화용)
let hsCurrentIndicator = null;

/** 현재 선택된 자치구의 보건소코드 가져오기 */
function getSelectedDistrictCode() {
    // globalData에서 현재 구 정보 사용
    const districtName = document.getElementById('districtSelect')?.value;
    if (!districtName || districtName === '서울시') return null;
    // 보건소코드 매핑은 서버에서 처리
    return districtName;
}

// 초기 로드 성공 여부 (중복 호출 방지)
let hsInitialLoaded = false;
let hsAnalysisRunning = false;

/** tab4 진입 시 자동 분석 실행 */
function renderTab4() {
    if (!hsAnalysisRunning) {
        runHealthSurveyAnalysis();
    }
}

/** 현재 선택 자치구에 대응하는 분석 JSON 파일명 결정 */
function getAnalysisDistrictName() {
    const districtSelect = document.getElementById('districtSelect');
    if (!districtSelect || !districtSelect.value || districtSelect.value === '') {
        return '서울시';
    }
    return districtSelect.value;
}

/** 메인 분석 함수 — 정적 JSON 기반 */
async function runHealthSurveyAnalysis() {
    hsAnalysisRunning = true;

    const indicator = document.getElementById('hs-indicator').value;
    hsCurrentIndicator = indicator;
    const genderSelect = document.getElementById('hs-gender');
    const selectedGender = genderSelect ? genderSelect.value : '전체';
    const genderKey = (selectedGender && selectedGender !== '전체') ? selectedGender : '전체';
    const loading = document.getElementById('hs-loading');
    const btn = document.getElementById('hs-analyze-btn');

    loading?.classList.remove('hidden');
    if (btn) btn.disabled = true;

    try {
        const distName = getAnalysisDistrictName();

        // 1. 사전계산된 지표 분석 JSON 로드
        const analyzeAll = await fetchJSON(`${STATIC_BASE}/health-survey/analyze/${distName}.json`);
        const indicatorData = analyzeAll[indicator];

        if (!indicatorData || !indicatorData[genderKey]) {
            console.warn('지표 데이터 없음:', indicator, genderKey);
            return;
        }

        hsAnalysisData = indicatorData[genderKey];

        if (indicator !== hsCurrentIndicator) return;

        // 즉시 KPI 및 차트 렌더링
        renderKPICards(hsAnalysisData, indicator);
        renderAgeChart(hsAnalysisData, indicator);
        renderJobChart(hsAnalysisData, indicator);
        renderIncomeChart(hsAnalysisData, indicator);

        hsInitialLoaded = true;

        // 2. 교차분석 — 사전계산된 JSON 로드
        const crossPromise = fetchJSON(`${STATIC_BASE}/health-survey/cross/${distName}.json`)
            .then(crossAll => {
                if (indicator !== hsCurrentIndicator) return;
                hsCrossData = crossAll[indicator] || null;
                renderCrossChart(hsCrossData, indicator);
            })
            .catch(e => console.warn('교차분석 로드 실패:', e));

        // 3. 금연의지-행동 갭 차트
        const gapPromise = renderGapChart(analyzeAll).catch(e => console.warn('갭차트 실패:', e));

        // 4. 자치구 비교 (연령표준화율)
        const districtComparePromise = loadDistrictComparisonData(indicator)
            .catch(e => console.warn('자치구 비교 실패:', e));

        await Promise.all([crossPromise, gapPromise, districtComparePromise]);

    } catch (err) {
        console.error('건강조사 분석 오류:', err);
    } finally {
        hsAnalysisRunning = false;
        loading?.classList.add('hidden');
        if (btn) btn.disabled = false;
    }
}

/** KPI 카드 렌더링 */
function renderKPICards(data, indicator) {
    const el = (id) => document.getElementById(id);

    el('hs-kpi-title').textContent = indicator;

    const total = data.overall?.['전체'];
    el('hs-kpi-total').textContent = total?.proportion != null ? total.proportion.toFixed(1) : '-';
    el('hs-kpi-se').textContent = total?.se != null ? `SE: ${total.se.toFixed(2)}%` : '';

    const male = data.overall?.['남'];
    el('hs-kpi-male').textContent = male?.proportion != null ? male.proportion.toFixed(1) : '-';
    el('hs-kpi-male-se').textContent = male?.se != null ? `SE: ${male.se.toFixed(2)}%` : '';

    const female = data.overall?.['여'];
    el('hs-kpi-female').textContent = female?.proportion != null ? female.proportion.toFixed(1) : '-';
    el('hs-kpi-female-se').textContent = female?.se != null ? `SE: ${female.se.toFixed(2)}%` : '';

    el('hs-kpi-n').textContent = total?.n != null ? total.n.toLocaleString() : '-';
}

/** 연령별 차트 */
function renderAgeChart(data, indicator) {
    const ageKeys = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
    const ageLabels = ageKeys.filter(a => data.by_age?.[a]);

    document.getElementById('hs-chart-age-title').textContent = `연령대별 ${indicator}`;

    destroyChart('chart-health-age');
    if (ageLabels.length === 0) return;

    const datasets = [
        {
            label: '전체',
            data: ageLabels.map(a => data.by_age[a]?.['전체']?.proportion || 0),
            borderColor: '#003087',
            backgroundColor: 'rgba(0, 48, 135, 0.08)',
            tension: 0.3,
            borderWidth: 3
        },
        {
            label: '남성',
            data: ageLabels.map(a => data.by_age[a]?.['남']?.proportion || 0),
            borderColor: '#1355C1',
            backgroundColor: 'rgba(19, 85, 193, 0.05)',
            tension: 0.3,
            borderWidth: 2,
            borderDash: [5, 5]
        },
        {
            label: '여성',
            data: ageLabels.map(a => data.by_age[a]?.['여']?.proportion || 0),
            borderColor: '#0D7C8E',
            backgroundColor: 'rgba(13, 124, 142, 0.05)',
            tension: 0.3,
            borderWidth: 2,
            borderDash: [5, 5]
        }
    ];

    chartInstances['chart-health-age'] = new Chart(document.getElementById('chart-health-age'), {
        type: 'line',
        data: { labels: ageLabels, datasets },
        plugins: [{
            id: 'legendSpacingAge',
            beforeInit(chart) {
                const origFit = chart.legend.fit.bind(chart.legend);
                chart.legend.fit = function () { origFit(); this.height += 14; };
            }
        }],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top', align: 'center',
                    labels: { padding: 16, usePointStyle: true, pointStyle: 'line', boxWidth: 24, font: { size: 12, weight: 'bold' } }
                },
                datalabels: {
                    display: true, clamp: true,
                    align: function (ctx) {
                        const ds = ctx.datasetIndex;
                        const yScale = ctx.chart.scales.y;
                        const ratio = yScale ? (ctx.dataset.data[ctx.dataIndex] - yScale.min) / (yScale.max - yScale.min) : 1;
                        if (ds === 0) return 'top';
                        return ratio < 0.18 ? 'top' : (ds === 1 ? 'top' : 'bottom');
                    },
                    anchor: 'center', offset: 8,
                    color: ctx => ctx.dataset.borderColor,
                    backgroundColor: 'rgba(255,255,255,0.85)',
                    borderRadius: 3, padding: { top: 2, bottom: 2, left: 3, right: 3 },
                    font: { weight: 'bold', size: 11 },
                    formatter: v => v != null ? v.toFixed(1) + '%' : ''
                }
            },
            layout: { padding: { top: 30, right: 20, left: 10, bottom: 28 } },
            scales: { y: { beginAtZero: true, grace: '10%', ticks: { callback: v => v + '%' } } }
        }
    });
}

/** 직업별 차트 */
function renderJobChart(data, indicator) {
    const jobKeys = ['전문행정관리', '사무직', '판매서비스직', '기능단순노무직', '기타'];
    const jobLabels = jobKeys.filter(j => data.by_job?.[j]);

    document.getElementById('hs-chart-job-title').textContent = `직업군별 ${indicator}`;

    destroyChart('chart-health-job');
    if (jobLabels.length === 0) return;

    chartInstances['chart-health-job'] = new Chart(document.getElementById('chart-health-job'), {
        type: 'bar',
        data: {
            labels: jobLabels,
            datasets: [{
                label: indicator,
                data: jobLabels.map(j => data.by_job[j]?.proportion || 0),
                backgroundColor: '#F2A630'
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                datalabels: {
                    anchor: 'end', align: 'right', offset: 4, clamp: true,
                    color: '#D4850A',
                    font: { weight: 'bold', size: 12 },
                    formatter: v => v != null ? v.toFixed(1) + '%' : ''
                }
            },
            layout: { padding: { top: 10, right: 55, left: 10, bottom: 10 } },
            scales: {
                x: { beginAtZero: true, ticks: { callback: v => v + '%', font: { size: 11 } } },
                y: { ticks: { font: { size: 12 } } }
            }
        }
    });
}

/** 소득별 차트 */
function renderIncomeChart(data, indicator) {
    const incKeys = ['100만미만', '100-200만', '200-300만', '300-400만', '400만이상'];
    const incLabels = incKeys.filter(i => data.by_income?.[i]);

    document.getElementById('hs-chart-income-title').textContent = `소득구간별 ${indicator}`;

    destroyChart('chart-health-income');
    if (incLabels.length === 0) return;

    chartInstances['chart-health-income'] = new Chart(document.getElementById('chart-health-income'), {
        type: 'bar',
        data: {
            labels: incLabels,
            datasets: [{
                label: indicator,
                data: incLabels.map(i => data.by_income[i]?.proportion || 0),
                backgroundColor: '#5E35B1'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                datalabels: {
                    anchor: 'end', align: 'end', offset: 4, clamp: true,
                    color: '#5E35B1', font: { weight: 'bold', size: 12 },
                    formatter: v => v != null ? v.toFixed(1) + '%' : ''
                }
            },
            layout: { padding: { top: 28, right: 20, left: 10, bottom: 10 } },
            scales: {
                x: { ticks: { font: { size: 11 } } },
                y: { beginAtZero: true, ticks: { callback: v => v + '%', font: { size: 11 } } }
            }
        }
    });
}

/** 금연 의지-행동 갭 차트 — 사전계산 JSON 기반 */
async function renderGapChart(analyzeAll) {
    destroyChart('chart-health-gap');

    try {
        // analyzeAll이 이미 로드된 전체 분석 데이터
        const attemptIndicator = analyzeAll['금연시도율'];
        const planIndicator = analyzeAll['1개월내금연계획률'];

        if (!attemptIndicator || !planIndicator) return;

        const attemptData = attemptIndicator['전체'] || {};
        const planData = planIndicator['전체'] || {};

        const ageKeys = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
        const ageLabels = ageKeys.filter(a => attemptData.by_age?.[a] || planData.by_age?.[a]);

        if (ageLabels.length === 0) {
            // 전체 데이터만 표시
            const canvas = document.getElementById('chart-health-gap');
            if (!canvas) return;
            const a = attemptData.overall?.['전체']?.proportion || 0;
            const p = planData.overall?.['전체']?.proportion || 0;
            chartInstances['chart-health-gap'] = new Chart(canvas, {
                type: 'bar',
                data: {
                    labels: ['전체'],
                    datasets: [
                        { label: '금연시도율', data: [a], backgroundColor: '#2E7D32' },
                        { label: '1개월내 계획률', data: [p], backgroundColor: '#1355C1' }
                    ]
                },
                options: _gapChartOptions()
            });
            return;
        }

        chartInstances['chart-health-gap'] = new Chart(document.getElementById('chart-health-gap'), {
            type: 'bar',
            data: {
                labels: ageLabels,
                datasets: [
                    {
                        label: '금연시도율',
                        data: ageLabels.map(a => attemptData.by_age[a]?.['전체']?.proportion || 0),
                        backgroundColor: '#2E7D32'
                    },
                    {
                        label: '1개월내 계획률',
                        data: ageLabels.map(a => planData.by_age[a]?.['전체']?.proportion || 0),
                        backgroundColor: '#1355C1'
                    }
                ]
            },
            plugins: [{
                id: 'legendSpacingGap',
                beforeInit(chart) {
                    const origFit = chart.legend.fit.bind(chart.legend);
                    chart.legend.fit = function () { origFit(); this.height += 14; };
                }
            }],
            options: _gapChartOptions()
        });
    } catch (err) {
        console.error('갭 차트 오류:', err);
    }
}

function _gapChartOptions() {
    return {
        responsive: true, maintainAspectRatio: false,
        plugins: {
            legend: {
                position: 'top', align: 'center',
                labels: { padding: 16, usePointStyle: true, boxWidth: 14, font: { size: 12, weight: 'bold' } }
            },
            datalabels: {
                anchor: 'end', align: 'end', offset: 4, clamp: true,
                font: { weight: 'bold', size: 12 },
                formatter: v => v != null ? v.toFixed(1) + '%' : '',
                color: ctx => ctx.datasetIndex === 0 ? '#2E7D32' : '#1355C1'
            }
        },
        layout: { padding: { top: 28, right: 20, left: 10, bottom: 10 } },
        scales: {
            x: { ticks: { font: { size: 11 } } },
            y: { beginAtZero: true, ticks: { callback: v => v + '%', font: { size: 11 } } }
        }
    };
}

/** 건강행태 교차분석 차트 */
function renderCrossChart(data, smokingIndicator) {
    destroyChart('chart-health-cross');
    if (!data) return;

    document.getElementById('hs-cross-title').textContent =
        `${smokingIndicator} 기준: 흡연자 vs 비흡연자 건강행태 비교`;

    const labels = Object.keys(data.smoker_results || {});
    if (labels.length === 0) return;

    // 라벨 줄이기
    const shortLabels = labels.map(l => l.replace('실천율', '').replace('률', ''));

    chartInstances['chart-health-cross'] = new Chart(document.getElementById('chart-health-cross'), {
        type: 'bar',
        data: {
            labels: shortLabels,
            datasets: [
                {
                    label: '흡연자',
                    data: labels.map(l => data.smoker_results[l]?.proportion || 0),
                    backgroundColor: 'rgba(229, 57, 53, 0.8)'
                },
                {
                    label: '비흡연자',
                    data: labels.map(l => data.non_smoker_results[l]?.proportion || 0),
                    backgroundColor: 'rgba(30, 136, 229, 0.8)'
                },
                {
                    label: '전체',
                    data: labels.map(l => data.total_results[l]?.proportion || 0),
                    backgroundColor: 'rgba(158, 158, 158, 0.5)'
                }
            ]
        },
        plugins: [{
            id: 'legendSpacingCross',
            beforeInit(chart) {
                const origFit = chart.legend.fit.bind(chart.legend);
                chart.legend.fit = function () { origFit(); this.height += 14; };
            }
        }],
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top', align: 'center',
                    labels: { padding: 12, usePointStyle: true, boxWidth: 12, font: { size: 12, weight: 'bold' } }
                },
                datalabels: {
                    anchor: 'end', align: 'end', offset: 2, clamp: true,
                    font: { weight: 'bold', size: 11 },
                    formatter: v => v != null ? v.toFixed(1) + '%' : '',
                    color: ctx => {
                        const colors = ['#E53935', '#1E88E5', '#9E9E9E'];
                        return colors[ctx.datasetIndex] || '#333';
                    }
                }
            },
            layout: { padding: { top: 30, right: 10, left: 10, bottom: 10 } },
            scales: {
                y: { beginAtZero: true, ticks: { callback: v => v + '%' } }
            }
        }
    });
}


// ─────────────────────────────────────────────────────────────
// 자치구 비교 차트 (연령표준화율)
// ─────────────────────────────────────────────────────────────

/** 자치구 비교 데이터 로드 — 사전계산 standardized_rates.json 기반 */
async function loadDistrictComparisonData(indicatorOverride) {
    const indicator = indicatorOverride || document.getElementById('hs-indicator')?.value;
    if (!indicator) return;

    const gender = document.getElementById('hs-district-gender')?.value || '전체';
    const ageGroup = document.getElementById('hs-district-age')?.value || '전체';

    try {
        const data = await fetchJSON(`${STATIC_BASE}/health-survey/standardized_rates.json`);
        if (!data || !data.districts || !data.districts[indicator]) {
            console.warn('자치구 비교 데이터 없음:', indicator);
            return;
        }

        const currentIndicator = document.getElementById('hs-indicator')?.value;
        if (currentIndicator && currentIndicator !== indicator) return;

        const genderKey = gender || '전체';
        const lookupKey = (ageGroup && ageGroup !== '전체') ? `${genderKey}_${ageGroup}` : genderKey;

        // 자치구별 데이터 추출
        const districtsRaw = data.districts[indicator];
        const districtsList = [];
        for (const [code, d] of Object.entries(districtsRaw)) {
            const gData = d[lookupKey];
            if (gData) {
                districtsList.push({
                    code,
                    name: d.name || code,
                    crude_rate: gData.crude_rate,
                    crude_se: gData.crude_se,
                    crude_cv: gData.crude_cv,
                    std_rate: gData.std_rate,
                    std_se: gData.std_se,
                    std_cv: gData.std_cv,
                    n: gData.n,
                });
            }
        }

        districtsList.sort((a, b) => (b.std_rate || 0) - (a.std_rate || 0));

        const seoulData = data.seoul?.[indicator]?.[lookupKey] || {};

        hsDistrictCompareData = {
            indicator,
            gender: genderKey,
            age_group: ageGroup,
            districts: districtsList,
            seoul_avg: {
                crude_rate: seoulData.crude_rate,
                crude_se: seoulData.crude_se,
                crude_cv: seoulData.crude_cv,
                std_rate: seoulData.std_rate,
                std_se: seoulData.std_se,
                std_cv: seoulData.std_cv,
                n: seoulData.n,
            },
        };

        renderDistrictComparisonChart();
    } catch (err) {
        console.warn('자치구 비교 로드 실패:', err);
    }
}

/** 자치구 비교 수평 막대차트 렌더링 */
function renderDistrictComparisonChart() {
    destroyChart('chart-district-comparison');
    if (!hsDistrictCompareData || !hsDistrictCompareData.districts) return;

    const data = hsDistrictCompareData;
    const indicator = data.indicator || '';
    const gender = data.gender || '전체';
    const ageGroup = data.age_group;
    const showCrude = document.getElementById('hs-show-crude')?.checked;

    // 타이틀 업데이트
    const genderSuffix = gender === '전체' ? '' : ` (${gender})`;
    const ageSuffix = ageGroup && ageGroup !== '전체' ? ` - ${ageGroup}` : '';
    const titleEl = document.getElementById('hs-district-compare-title');
    if (titleEl) titleEl.textContent = `자치구 비교: ${indicator} 연령표준화율${genderSuffix}${ageSuffix}`;

    // 이미 std_rate 내림차순 정렬됨 (API에서)
    const districts = data.districts;
    const labels = districts.map(d => d.name);

    // 현재 선택 자치구 강조
    const districtSelect = document.getElementById('districtSelect');
    const selectedName = districtSelect?.value || '';

    const isSelected = (name) => {
        return name === selectedName ||
               name === selectedName.replace(/구$/, '') ||
               name + '구' === selectedName ||
               selectedName + '구' === name;
    };

    const stdColors = districts.map(d =>
        isSelected(d.name) ? '#003087' : 'rgba(0, 48, 135, 0.3)'
    );
    const stdBorders = districts.map(d =>
        isSelected(d.name) ? '#003087' : 'rgba(0, 48, 135, 0.5)'
    );

    const datasets = [{
        label: '표준화율',
        data: districts.map(d => d.std_rate),
        backgroundColor: stdColors,
        borderColor: stdBorders,
        borderWidth: 1,
        barPercentage: showCrude ? 0.45 : 0.7,
        categoryPercentage: 0.85,
    }];

    if (showCrude) {
        datasets.push({
            label: '조율',
            data: districts.map(d => d.crude_rate),
            backgroundColor: districts.map(d =>
                isSelected(d.name) ? 'rgba(242, 166, 48, 0.85)' : 'rgba(242, 166, 48, 0.35)'
            ),
            borderColor: '#F2A630',
            borderWidth: 1,
            barPercentage: 0.45,
            categoryPercentage: 0.85,
        });
    }

    const seoulAvg = data.seoul_avg?.std_rate;

    chartInstances['chart-district-comparison'] = new Chart(
        document.getElementById('chart-district-comparison'), {
        type: 'bar',
        data: { labels, datasets },
        plugins: [{
            id: 'seoulAvgLine',
            afterDraw(chart) {
                if (!seoulAvg) return;
                const xScale = chart.scales.x;
                const yScale = chart.scales.y;
                const x = xScale.getPixelForValue(seoulAvg);
                if (x < xScale.left || x > xScale.right) return;
                const ctx = chart.ctx;
                ctx.save();
                ctx.beginPath();
                ctx.setLineDash([6, 4]);
                ctx.strokeStyle = '#C0392B';
                ctx.lineWidth = 2;
                ctx.moveTo(x, yScale.top);
                ctx.lineTo(x, yScale.bottom);
                ctx.stroke();
                // 라벨
                ctx.fillStyle = '#C0392B';
                ctx.font = 'bold 11px "Pretendard", sans-serif';
                ctx.textAlign = 'left';
                ctx.fillText(`서울 ${seoulAvg.toFixed(1)}%`, x + 5, yScale.top + 14);
                ctx.restore();
            }
        }],
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: showCrude,
                    position: 'top',
                    labels: {
                        padding: 16,
                        usePointStyle: true,
                        pointStyle: 'rectRounded',
                        boxWidth: 14,
                        font: { size: 12, weight: 'bold', family: 'Pretendard' }
                    }
                },
                datalabels: {
                    anchor: 'end',
                    align: 'right',
                    offset: 4,
                    font: { weight: 'bold', size: 10, family: 'Pretendard' },
                    formatter: v => v != null ? v.toFixed(1) + '%' : '',
                    color: (ctx) => ctx.datasetIndex === 0 ? '#003087' : '#D4850A',
                    display: (ctx) => {
                        // 조율은 라벨 숨김 (겹침 방지)
                        return ctx.datasetIndex === 0;
                    }
                },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            const idx = items[0]?.dataIndex;
                            if (idx == null) return '';
                            const d = districts[idx];
                            return `${d.name} (N=${d.n?.toLocaleString()})`;
                        },
                        label: (item) => {
                            const d = districts[item.dataIndex];
                            if (item.datasetIndex === 0) {
                                return `표준화율: ${d.std_rate?.toFixed(1)}% (SE: ${d.std_se?.toFixed(2)}%)`;
                            } else {
                                return `조율: ${d.crude_rate?.toFixed(1)}% (SE: ${d.crude_se?.toFixed(2)}%)`;
                            }
                        },
                        afterBody: (items) => {
                            const idx = items[0]?.dataIndex;
                            if (idx == null) return '';
                            const d = districts[idx];
                            const diff = (d.std_rate - d.crude_rate).toFixed(1);
                            const sign = diff >= 0 ? '+' : '';
                            return `보정 차이: ${sign}${diff}%p`;
                        }
                    }
                }
            },
            layout: { padding: { top: 10, right: 65, left: 5, bottom: 5 } },
            scales: {
                x: {
                    beginAtZero: true,
                    grid: { color: 'rgba(0,0,0,0.06)' },
                    ticks: {
                        callback: v => v + '%',
                        font: { size: 11 }
                    }
                },
                y: {
                    grid: { display: false },
                    ticks: {
                        font: (ctx) => {
                            const label = districts[ctx.index]?.name;
                            const bold = label && isSelected(label);
                            return {
                                weight: bold ? 'bold' : 'normal',
                                size: 11,
                                family: 'Pretendard'
                            };
                        },
                        color: (ctx) => {
                            const label = districts[ctx.index]?.name;
                            return label && isSelected(label) ? '#003087' : '#666';
                        }
                    }
                }
            }
        }
    });
}
