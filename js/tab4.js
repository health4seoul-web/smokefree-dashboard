function renderTab4() {
    console.log('renderTab4 호출, globalData:', globalData);
    const data = globalData.health_survey;
    if (!data) {
        console.log('건강조사 데이터 없음');
        const container = document.getElementById('tab4');
        if (container) {
            container.innerHTML = `
                <div class="container mx-auto px-6 py-12">
                    <div class="bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded">
                        <h3 class="text-lg font-bold text-yellow-800 mb-2">데이터 없음</h3>
                        <p class="text-yellow-700">건강조사 데이터가 로드되지 않았습니다.</p>
                        <p class="text-sm text-yellow-600 mt-2">자치구를 선택하거나 페이지를 새로고침해주세요.</p>
                    </div>
                </div>
            `;
        }
        return;
    }

    // 데이터 키 동적 해결 (엑셀 파싱 시 표번호/공백이 붙는 경우 대응)
    const quitAttemptKey = Object.keys(data).find(k => k.includes('현재흡연자의금연시도율'))
        || Object.keys(data).find(k => k.includes('금연시도율') && !k.includes('담배제품'))
        || '금연시도율';

    // 핵심 지표 카드 (새 데이터 구조: '전체_%' 키)
    const indicators = {
        '현재흡연율':          'health-smoking',
        '궐련형전자담배흡연율': 'health-ecig',
        [quitAttemptKey]:     'health-attempt',
        '1개월내금연계획률':   'health-plan',
        '가정간접흡연노출률':   'health-home',
        '직장간접흡연노출률':   'health-work'
    };

    Object.entries(indicators).forEach(([key, elemId]) => {
        const value = data[key]?.전체?.['전체_%'];
        document.getElementById(elemId).textContent = value != null ? value.toFixed(1) : '-';
    });

    // 차트: 연령별 흡연율
    if (data['현재흡연율']) {
        const ageKeys = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
        const ageLabels = ageKeys.filter(age => data['현재흡연율'][age]);

        destroyChart('chart-health-age');
        chartInstances['chart-health-age'] = new Chart(document.getElementById('chart-health-age'), {
            type: 'line',
            data: {
                labels: ageLabels,
                datasets: [
                    {
                        label: '전체',
                        data: ageLabels.map(a => data['현재흡연율'][a]?.['전체_%'] || 0),
                        borderColor: '#003087',
                        backgroundColor: 'rgba(0, 48, 135, 0.08)',
                        tension: 0.3,
                        borderWidth: 3
                    },
                    {
                        label: '남성',
                        data: ageLabels.map(a => data['현재흡연율'][a]?.['남_%'] || 0),
                        borderColor: '#1355C1',
                        backgroundColor: 'rgba(19, 85, 193, 0.05)',
                        tension: 0.3,
                        borderWidth: 2,
                        borderDash: [5, 5]
                    },
                    {
                        label: '여성',
                        data: ageLabels.map(a => data['현재흡연율'][a]?.['여_%'] || 0),
                        borderColor: '#0D7C8E',
                        backgroundColor: 'rgba(13, 124, 142, 0.05)',
                        tension: 0.3,
                        borderWidth: 2,
                        borderDash: [5, 5]
                    }
                ]
            },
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
                        position: 'top',
                        align: 'center',
                        labels: {
                            padding: 20,
                            usePointStyle: true,
                            pointStyle: 'line',
                            boxWidth: 24,
                            font: { size: 14, weight: 'bold' }
                        }
                    },
                    datalabels: {
                        display: true,
                        clamp: true,
                        align: function (context) {
                            const index = context.dataIndex;
                            const dsIndex = context.datasetIndex;
                            const datasets = context.chart.data.datasets;
                            const maleData   = datasets[1]?.data[index] ?? 0;
                            const femaleData = datasets[2]?.data[index] ?? 0;
                            // 값이 낮아 X축에 가까운 경우 bottom 대신 top으로 전환 (y축 범위 대비 15% 미만)
                            const yScale = context.chart.scales.y;
                            const rangeRatio = yScale
                                ? (context.dataset.data[index] - yScale.min) / (yScale.max - yScale.min)
                                : 1;
                            const nearBottom = rangeRatio < 0.18;
                            if (dsIndex === 0) return 'top';
                            if (dsIndex === 1) return (!nearBottom && maleData >= femaleData) ? 'top' : (nearBottom ? 'top' : 'bottom');
                            if (dsIndex === 2) return (!nearBottom && femaleData > maleData)  ? 'top' : (nearBottom ? 'top' : 'bottom');
                            return 'center';
                        },
                        anchor: 'center',
                        offset: 8,
                        color: function (context) {
                            return context.dataset.borderColor;
                        },
                        backgroundColor: 'rgba(255, 255, 255, 0.85)',
                        borderRadius: 3,
                        padding: { top: 2, bottom: 2, left: 3, right: 3 },
                        font: { weight: 'bold', size: 11 },
                        formatter: (value) => value.toFixed(1) + '%'
                    }
                },
                layout: { padding: { top: 30, right: 20, left: 10, bottom: 28 } },
                scales: {
                    y: {
                        beginAtZero: true,
                        grace: '10%',
                        ticks: { callback: value => value + '%' }
                    }
                }
            }
        });
    }

    // 차트: 직업별 흡연율
    if (data['현재흡연율']) {
        const jobKeys = ['전문행정관리', '사무직', '판매서비스직', '기능단순노무직', '기타'];
        const jobLabels = jobKeys.filter(job => data['현재흡연율'][job]);

        if (jobLabels.length > 0) {
            destroyChart('chart-health-job');
            chartInstances['chart-health-job'] = new Chart(document.getElementById('chart-health-job'), {
                type: 'bar',
                data: {
                    labels: jobLabels,
                    datasets: [{
                        label: '흡연율',
                        data: jobLabels.map(j => data['현재흡연율'][j]?.['전체_%'] || 0),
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
                            anchor: 'end',
                            align: 'right',
                            color: '#F2A630',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value) => value.toFixed(1) + '%'
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        x: { ticks: { callback: value => value + '%' } }
                    }
                }
            });
        }
    }

    // 차트: 소득별 흡연율
    if (data['현재흡연율']) {
        const incomeKeys = ['100만미만', '100-200만', '200-300만', '300-400만', '400만이상'];
        const incomeLabels = incomeKeys.filter(inc => data['현재흡연율'][inc]);

        if (incomeLabels.length > 0) {
            destroyChart('chart-health-income');
            chartInstances['chart-health-income'] = new Chart(document.getElementById('chart-health-income'), {
                type: 'bar',
                data: {
                    labels: incomeLabels,
                    datasets: [{
                        label: '흡연율',
                        data: incomeLabels.map(i => data['현재흡연율'][i]?.['전체_%'] || 0),
                        backgroundColor: '#5E35B1'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        datalabels: {
                            anchor: 'end',
                            align: 'end',
                            offset: 4,
                            clamp: true,
                            color: '#5E35B1',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value) => value.toFixed(1) + '%'
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        y: { ticks: { callback: value => value + '%' } }
                    }
                }
            });
        }
    }

    // 차트: 금연 의지-행동 갭
    if (data[quitAttemptKey] && data['1개월내금연계획률']) {
        const ageKeys = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
        let ageLabels = ageKeys.filter(age => data[quitAttemptKey][age]);

        // 연령별 데이터가 없으면 성별/전체 대체 표시
        let useGenderFallback = false;
        if (ageLabels.length === 0) {
            const genderKeys = ['남', '여'];
            const genderAvailable = genderKeys.filter(g =>
                data[quitAttemptKey][g]?.['전체_%'] != null ||
                data['1개월내금연계획률'][g]?.['전체_%'] != null
            );
            if (genderAvailable.length > 0) {
                ageLabels = genderAvailable;
                useGenderFallback = true;
            } else {
                // 전체 데이터만 있을 경우 단일 막대로 표시
                const val1 = data[quitAttemptKey]?.전체?.['전체_%'];
                const val2 = data['1개월내금연계획률']?.전체?.['전체_%'];
                if (val1 != null || val2 != null) {
                    ageLabels = ['전체'];
                    useGenderFallback = 'total';
                }
            }
        }

        destroyChart('chart-health-gap');

        if (ageLabels.length === 0) {
            // 데이터 없음 처리
            const canvas = document.getElementById('chart-health-gap');
            if (canvas && canvas.parentElement) {
                canvas.parentElement.innerHTML = '<div class="flex items-center justify-center h-full text-gray-400 text-sm">연령별 데이터를 사용할 수 없습니다</div>';
            }
        } else {
            const getVal = (indicatorKey, key) => {
                if (useGenderFallback === 'total') {
                    return data[indicatorKey]?.전체?.['전체_%'] || 0;
                }
                return data[indicatorKey][key]?.['전체_%'] || 0;
            };

            chartInstances['chart-health-gap'] = new Chart(document.getElementById('chart-health-gap'), {
                type: 'bar',
                data: {
                    labels: ageLabels,
                    datasets: [
                        {
                            label: '금연시도율',
                            data: ageLabels.map(a => getVal(quitAttemptKey, a)),
                            backgroundColor: '#2E7D32'
                        },
                        {
                            label: '1개월내 계획율',
                            data: ageLabels.map(a => getVal('1개월내금연계획률', a)),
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
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            position: 'top',
                            align: 'center',
                            labels: {
                                padding: 20,
                                usePointStyle: true,
                                boxWidth: 14,
                                font: { size: 14, weight: 'bold' }
                            }
                        },
                        datalabels: {
                            anchor: 'end',
                            align: 'end',
                            offset: 4,
                            clamp: true,
                            font: { weight: 'bold', size: 14 },
                            formatter: (value) => value.toFixed(1) + '%',
                            color: (context) => {
                                return context.datasetIndex === 0 ? '#2E7D32' : '#1355C1';
                            }
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        y: { ticks: { callback: value => value + '%' } }
                    }
                }
            });
        }
    }
}