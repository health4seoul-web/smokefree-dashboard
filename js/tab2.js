function renderTab2() {
    console.log('renderTab2 호출, globalData:', globalData);
    const data = globalData.counseling;
    if (!data) {
        console.log('상담현황 데이터 없음');
        // 사용자에게 메시지 표시
        const container = document.getElementById('tab2');
        if (container) {
            container.innerHTML = `
                <div class="container mx-auto px-6 py-12">
                    <div class="bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded">
                        <h3 class="text-lg font-bold text-yellow-800 mb-2">데이터 없음</h3>
                        <p class="text-yellow-700">상담현황 데이터가 로드되지 않았습니다.</p>
                        <p class="text-sm text-yellow-600 mt-2">자치구를 선택하거나 페이지를 새로고침해주세요.</p>
                    </div>
                </div>
            `;
        }
        return;
    }

    // KPI (새 데이터 구조)
    document.getElementById('kpi-total-counsel').textContent = (data.총상담횟수 || 0).toLocaleString();
    document.getElementById('kpi-avg-counsel').textContent = (data['1인당평균상담횟수'] || 0).toLocaleString();
    const behaviorRatio = parseFloat(data.행동요법사용률 || 0).toFixed(1);
    const behaviorUnused = (100 - behaviorRatio).toFixed(1);
    document.getElementById('kpi-behavior-ratio-display').innerHTML = `
        <div class="flex justify-between items-baseline mb-2">
            <div>
                <span class="text-gray-900 font-bold text-2xl">${behaviorRatio}</span><span class="text-sm font-medium text-gray-500 ml-1">%</span>
            </div>
            <div>
                <span class="text-gray-900 font-bold text-2xl">${behaviorUnused}</span><span class="text-sm font-medium text-gray-500 ml-1">%</span>
            </div>
        </div>
        <div class="flex items-center w-full h-3 rounded-full overflow-hidden bg-gray-200 mb-1">
            <div style="background-color:#5E35B1;" class="h-full transition-all duration-1000" style="width: 0%" id="bar-behavior"></div>
            <div style="background-color:#DDE1EA;" class="h-full transition-all duration-1000" style="width: 0%" id="bar-behavior-none"></div>
        </div>
        <div class="flex justify-between text-xs text-gray-500">
            <span>사용</span>
            <span>미사용</span>
        </div>
    `;

    const aidRatio = parseFloat(data.보조제사용률 || 0).toFixed(1);
    const aidUnused = (100 - aidRatio).toFixed(1);
    document.getElementById('kpi-aid-ratio-display').innerHTML = `
        <div class="flex justify-between items-baseline mb-2">
            <div>
                <span class="text-gray-900 font-bold text-2xl">${aidRatio}</span><span class="text-sm font-medium text-gray-500 ml-1">%</span>
            </div>
            <div>
                <span class="text-gray-900 font-bold text-2xl">${aidUnused}</span><span class="text-sm font-medium text-gray-500 ml-1">%</span>
            </div>
        </div>
        <div class="flex items-center w-full h-3 rounded-full overflow-hidden bg-gray-200 mb-1">
            <div style="background-color:#0D7C8E;" class="h-full transition-all duration-1000" id="bar-aid"></div>
            <div style="background-color:#DDE1EA;" class="h-full transition-all duration-1000" id="bar-aid-none"></div>
        </div>
        <div class="flex justify-between text-xs text-gray-500">
            <span>사용</span>
            <span>미사용</span>
        </div>
    `;

    setTimeout(() => {
        const barBehavior = document.getElementById('bar-behavior');
        const barBehaviorNone = document.getElementById('bar-behavior-none');
        if (barBehavior) barBehavior.style.width = behaviorRatio + '%';
        if (barBehaviorNone) barBehaviorNone.style.width = behaviorUnused + '%';

        const barAid = document.getElementById('bar-aid');
        const barAidNone = document.getElementById('bar-aid-none');
        if (barAid) barAid.style.width = aidRatio + '%';
        if (barAidNone) barAidNone.style.width = aidUnused + '%';
    }, 100);

    // 차트: 상담유형 파이
    if (data.상담유형별) {
        destroyChart('chart-counsel-type');
        const types = Object.entries(data.상담유형별);
        const labels = types.map(t => t[0]);
        const counts = types.map(t => t[1].총계?.횟수 || 0);

        chartInstances['chart-counsel-type'] = new Chart(document.getElementById('chart-counsel-type'), {
            type: 'pie',
            data: {
                labels: labels,
                datasets: [{
                    data: counts,
                    backgroundColor: ['#1355C1', '#0D7C8E', '#F2A630', '#C0392B']
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    datalabels: {
                        color: '#fff',
                        font: { weight: 'bold', size: 13 },
                        formatter: (value, context) => {
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return percentage + '%';
                        }
                    }
                }
            }
        });
    }

    // 차트: 상담횟수 분포
    if (data.상담횟수별분포) {
        destroyChart('chart-counsel-freq');
        const freq = Object.entries(data.상담횟수별분포);
        chartInstances['chart-counsel-freq'] = new Chart(document.getElementById('chart-counsel-freq'), {
            type: 'bar',
            data: {
                labels: freq.map(f => f[0]),
                datasets: [{
                    label: '대상자 수',
                    data: freq.map(f => f[1].총계 || 0),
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
                        anchor: 'end',
                        offset: 4,
                        clamp: true,
                        color: '#5E35B1',
                        font: { weight: 'bold', size: 11 },
                        formatter: (value, context) => {
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return percentage + '%';
                        }
                    }
                },
                layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                scales: {
                    y: {
                        beginAtZero: true,
                        grace: '10%'  // y축 상단에 10% 여유 공간 추가
                    }
                },
                layout: {
                    padding: {
                        top: 20  // 차트 상단에 패딩 추가
                    }
                }
            }
        });
    }
}