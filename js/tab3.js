function renderTab3() {
    console.log('renderTab3 호출, globalData:', globalData);
    const data = globalData.success_rate;
    if (!data) {
        console.log('성공률 데이터 없음');
        const container = document.getElementById('tab3');
        if (container) {
            container.innerHTML = `
                <div class="container mx-auto px-6 py-12">
                    <div class="bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded">
                        <h3 class="text-lg font-bold text-yellow-800 mb-2">데이터 없음</h3>
                        <p class="text-yellow-700">금연성공률 데이터가 로드되지 않았습니다.</p>
                        <p class="text-sm text-yellow-600 mt-2">자치구를 선택하거나 페이지를 새로고침해주세요.</p>
                    </div>
                </div>
            `;
        }
        return;
    }

    const periods = ['4주', '6주', '12주', '6개월'];

    // 타임라인 카드 (새 데이터 구조: '전체' 키)
    if (data.전체) {
        periods.forEach(period => {
            const periodData = data.전체[period] || {};
            const rate = periodData.성공률 || 0;
            const success = periodData.성공자 || 0;
            const total = periodData.경과자 || 0;

            const elemId = period.replace('주', 'week').replace('개월', 'month');
            document.getElementById('success-' + elemId).textContent = rate.toFixed(1) + '%';
            document.getElementById('success-' + elemId + '-detail').textContent = success.toLocaleString() + '명 / ' + total.toLocaleString() + '명';
        });
    }

    // 인사이트 생성
    const month6 = data.전체?.['6개월']?.성공률 || 0;
    const maleRate = data.남?.['6개월']?.성공률 || 0;
    const femaleRate = data.여?.['6개월']?.성공률 || 0;

    let insight = '6개월 성공률은 ' + month6.toFixed(1) + '%입니다.';
    if (maleRate > 0 && femaleRate > 0) {
        if (femaleRate > maleRate) {
            insight += ' 여성(' + femaleRate.toFixed(1) + '%)이 남성(' + maleRate.toFixed(1) + '%)보다 ' + (femaleRate - maleRate).toFixed(1) + '%p 높습니다.';
        } else {
            insight += ' 남성(' + maleRate.toFixed(1) + '%)이 여성(' + femaleRate.toFixed(1) + '%)보다 ' + (maleRate - femaleRate).toFixed(1) + '%p 높습니다.';
        }
    }
    document.getElementById('success-insight').textContent = insight;

    // 차트: 시점별 추이 (전체, 남성, 여성)
    destroyChart('chart-success-timeline');
    chartInstances['chart-success-timeline'] = new Chart(document.getElementById('chart-success-timeline'), {
        type: 'line',
        data: {
            labels: periods,
            datasets: [
                {
                    label: '전체',
                    data: periods.map(p => data.전체?.[p]?.성공률 || 0),
                    borderColor: '#003087',
                    backgroundColor: 'rgba(0, 48, 135, 0.08)',
                    tension: 0.3,
                    borderWidth: 3
                },
                {
                    label: '남성',
                    data: periods.map(p => data.남?.[p]?.성공률 || 0),
                    borderColor: '#1355C1',
                    backgroundColor: 'rgba(19, 85, 193, 0.05)',
                    tension: 0.3,
                    borderWidth: 2,
                    borderDash: [5, 5]
                },
                {
                    label: '여성',
                    data: periods.map(p => data.여?.[p]?.성공률 || 0),
                    borderColor: '#0D7C8E',
                    backgroundColor: 'rgba(13, 124, 142, 0.05)',
                    tension: 0.3,
                    borderWidth: 2,
                    borderDash: [5, 5]
                }
            ]
        },
        plugins: [{
            id: 'legendSpacingTimeline',
            beforeInit(chart) {
                const origFit = chart.legend.fit.bind(chart.legend);
                chart.legend.fit = function () { origFit(); this.height += 20; };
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
                    align: function (context) {
                        const index = context.dataIndex;
                        const dsIndex = context.datasetIndex;
                        // 0: 전체, 1: 남성, 2: 여성
                        const totalData = context.chart.data.datasets[0].data[index];
                        const maleData = context.chart.data.datasets[1].data[index];
                        const femaleData = context.chart.data.datasets[2].data[index];
                        const val = context.dataset.data[index];

                        if (dsIndex === 0) return 'top';
                        if (dsIndex === 1) {
                            // 남성이 여성보다 높고, 전체와 가까우면 겹침 방지
                            if (maleData >= femaleData) {
                                return (totalData - maleData < 5) ? 'bottom' : 'top';
                            } else {
                                return 'bottom';
                            }
                        }
                        if (dsIndex === 2) {
                            if (femaleData > maleData) {
                                return (totalData - femaleData < 5) ? 'bottom' : 'top';
                            } else {
                                return 'bottom';
                            }
                        }
                        return 'center';
                    },
                    anchor: function (context) {
                        const index = context.dataIndex;
                        const dsIndex = context.datasetIndex;

                        if (dsIndex === 0) return 'end';

                        const val = context.dataset.data[index];
                        const maleData = context.chart.data.datasets[1].data[index];
                        const femaleData = context.chart.data.datasets[2].data[index];

                        if (dsIndex === 1) {
                            return (maleData >= femaleData) ? 'end' : 'start';
                        }
                        if (dsIndex === 2) {
                            return (femaleData > maleData) ? 'end' : 'start';
                        }
                        return 'center';
                    },
                    offset: function (context) {
                        const dsIndex = context.datasetIndex;
                        const index = context.dataIndex;
                        const totalData = context.chart.data.datasets[0].data[index];
                        const maleData = context.chart.data.datasets[1].data[index];
                        const femaleData = context.chart.data.datasets[2].data[index];

                        if (dsIndex === 0) return 4;

                        // 겹침 여부를 확인하기 위해 y축 값 차이를 계산합니다.
                        if (dsIndex === 1) {
                            // 둘 다 아래를 향할 경우, 더 낮은 쪽을 더 아래로 밀어냅니다.
                            if (maleData < femaleData) {
                                return (femaleData - maleData < 5) ? 24 : 4;
                            }
                            return 4;
                        }
                        if (dsIndex === 2) {
                            // 둘 다 아래를 향할 경우, 더 낮은 쪽을 더 아래로 밀어냅니다.
                            if (femaleData <= maleData) {
                                return (maleData - femaleData < 5) ? 24 : 4;
                            }
                            return 4;
                        }
                        return 4;
                    },
                    clamp: true,
                    backgroundColor: function (context) {
                        const colors = ['rgba(0, 48, 135, 0.9)', 'rgba(19, 85, 193, 0.9)', 'rgba(13, 124, 142, 0.9)'];
                        return colors[context.datasetIndex];
                    },
                    borderRadius: 4,
                    color: 'white',
                    font: { weight: 'bold', size: 12 },
                    padding: 4,
                    formatter: (value) => value.toFixed(1) + '%'
                }
            },
            layout: { padding: { top: 40, right: 20, left: 10, bottom: 20 } },
            scales: {
                y: {
                    beginAtZero: true,
                    grace: '10%',
                    ticks: { callback: value => value + '%' }
                }
            }
        }
    });

    // 차트: 성별 비교
    if (data.남 && data.여) {
        destroyChart('chart-success-gender');
        chartInstances['chart-success-gender'] = new Chart(document.getElementById('chart-success-gender'), {
            type: 'bar',
            data: {
                labels: periods,
                datasets: [
                    {
                        label: '남성',
                        data: periods.map(p => data.남[p]?.성공률 || 0),
                        backgroundColor: '#1355C1'
                    },
                    {
                        label: '여성',
                        data: periods.map(p => data.여[p]?.성공률 || 0),
                        backgroundColor: '#0D7C8E'
                    }
                ]
            },
            plugins: [{
                id: 'legendSpacingGender',
                beforeInit(chart) {
                    const origFit = chart.legend.fit.bind(chart.legend);
                    chart.legend.fit = function () { origFit(); this.height += 20; };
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
                            font: { size: 14, weight: 'bold' }
                        }
                    },
                    datalabels: {
                        display: true,
                        anchor: 'end',
                        align: 'end',
                        color: '#000',
                        backgroundColor: 'rgba(255, 255, 255, 0.8)',
                        borderRadius: 3,
                        padding: 4,
                        font: { weight: 'bold', size: 14 },
                        formatter: (value) => value.toFixed(1) + '%'
                    }
                },
                layout: { padding: { top: 40, right: 20, left: 10, bottom: 10 } },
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

    // 차트: 연령별 6개월 성공률
    const ageKeys = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
    const ageData = ageKeys.filter(age => data[age]).map(age => ({
        label: age,
        rate: data[age]['6개월']?.성공률 || 0
    }));

    if (ageData.length > 0) {
        destroyChart('chart-success-age');
        chartInstances['chart-success-age'] = new Chart(document.getElementById('chart-success-age'), {
            type: 'bar',
            data: {
                labels: ageData.map(a => a.label),
                datasets: [{
                    label: '6개월 성공률',
                    data: ageData.map(a => a.rate),
                    backgroundColor: '#2E7D32'
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    datalabels: {
                        display: true,
                        anchor: 'end',
                        align: 'end',
                        color: '#000',
                        backgroundColor: 'rgba(255, 255, 255, 0.8)',
                        borderRadius: 3,
                        padding: 4,
                        font: { weight: 'bold', size: 14 },
                        formatter: (value) => value.toFixed(1) + '%'
                    }
                },
                layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                scales: {
                    x: {
                        grace: '10%',
                        ticks: { callback: value => value + '%' }
                    }
                },
                layout: {
                    padding: { right: 50 }
                }
            }
        });
    }
}