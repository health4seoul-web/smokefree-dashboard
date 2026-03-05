function initializeTab5EmptyState() {
    // 경고 메시지
    document.getElementById('vulnerable-warning').innerHTML = `
        <div class="bg-gray-100 border-l-4 border-gray-400 p-6 rounded">
            <div class="flex items-start">
                <span class="text-3xl mr-4"></span>
                <div class="flex-1">
                    <h4 class="font-bold text-gray-800 mb-2 text-lg">상단 우측에서 '자치구'를 선택하여 분석을 시작하세요</h4>
                    <p class="text-sm text-gray-700 mb-3">
                        로컬 시스템에 구축된 자치구별 통합 데이터(건강조사, 등록현황, 인구통계, 성공률 등)를 기반으로 자동으로 분석을 수행합니다.
                    </p>
                    <p class="text-xs text-gray-600 bg-gray-50 p-3 rounded">
                        <strong>안내:</strong> 데이터 원본 업데이트는 시스템 폴더(data/)의 엑셀 파일을 교체하여 진행할 수 있습니다.
                    </p>
                </div>
            </div>
        </div>
    `;

    // 빈 카드 표시
    const emptyMessage = '<div class="text-gray-400 text-center py-12"><p class="text-lg mb-2"></p><p>데이터 분석 대기 중</p></div>';
    document.getElementById('vulnerable-urgent').innerHTML = emptyMessage;
    document.getElementById('vulnerable-approach').innerHTML = emptyMessage;
    document.getElementById('vulnerable-maintain').innerHTML = emptyMessage;
    document.getElementById('suggestions').innerHTML = emptyMessage;
    document.getElementById('quarterly-plan').innerHTML = '<p class="col-span-4 text-gray-400 text-center py-8">데이터 업로드 후 자동 생성됩니다</p>';

    // 차트 영역은 그대로 두고 renderTab5Vulnerable()이 처리하도록 함
    // canvas 엘리먼트를 삭제하지 않음!
}

function renderTab5Population() {
    const popResult = globalData.population;
    if (!popResult || !popResult.data) return;

    const data = popResult.data;  // 새로운 구조: {gu_name: '종로구', data: {...}}
    const guName = popResult.gu_name || '지역';

    const select = document.getElementById('select-dong');
    select.innerHTML = '<option value="">동을 선택하세요</option>';

    Object.keys(data).forEach(dong => {
        const option = document.createElement('option');
        option.value = dong;
        option.textContent = dong;
        select.appendChild(option);
    });
}

function renderPopulationPyramid() {
    const dong = document.getElementById('select-dong').value;
    if (!dong || !globalData.population) return;

    const popResult = globalData.population;
    if (!popResult || !popResult.data) return;

    const popData = popResult.data[dong];
    if (!popData) return;

    destroyChart('chart-population');
    chartInstances['chart-population'] = new Chart(document.getElementById('chart-population'), {
        type: 'bar',
        data: {
            labels: ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70세이상'],
            datasets: [{
                label: '인구',
                data: [
                    popData['19-29세'] || 0,
                    popData['30-39세'] || 0,
                    popData['40-49세'] || 0,
                    popData['50-59세'] || 0,
                    popData['60-69세'] || 0,
                    popData['70세이상'] || 0
                ],
                backgroundColor: ['#1355C1', '#0D7C8E', '#2E7D32', '#F2A630', '#B86000', '#C0392B']
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: {
                    display: true,
                    text: dong + ' (총인구: ' + popData.총인구.toLocaleString() + '명, 고령화율: ' + popData.고령화율 + '%)'
                }
            }
        }
    });
}

async function renderTab5Vulnerable() {
    try {
        const response = await fetch('/api/analysis/vulnerable');
        const result = await response.json();
        const groups = result.vulnerable_groups || [];

        // 데이터 상태 확인
        const hasPopData = result.has_population_data;
        const hasSuccessData = result.has_success_data;

        // 인구통계 데이터 누락 경고 표시
        const warningContainer = document.getElementById('vulnerable-warning');
        if (!hasPopData) {
            if (warningContainer) {
                warningContainer.innerHTML = `
                    <div class="bg-yellow-100 border-l-4 border-yellow-500 p-4 rounded">
                        <div class="flex items-start">
                            <span class="text-2xl mr-3"></span>
                            <div class="flex-1">
                                <h4 class="font-bold text-yellow-800 mb-1">인구통계 데이터 누락 - 제한적 분석</h4>
                                <p class="text-sm text-yellow-700 mb-2">
                                    <strong>행안부 인구통계 데이터</strong>가 시스템에 준비되지 않아 정량적 분석이 제한됩니다.
                                </p>
                                <div class="grid grid-cols-2 gap-2 text-xs text-yellow-600 mb-2">
                                    <div>추정 흡연자 수 계산 불가</div>
                                    <div>등록률 분석 불가</div>
                                    <div>미충족 수요 계산 불가</div>
                                    <div>동별 취약군 순위 불가</div>
                                </div>
                                <p class="text-xs text-yellow-800 mt-2 font-medium">
                                    완전한 분석을 위해 서버의 <strong>data/자치구명/</strong> 폴더에 인구통계 파일을 준비해주세요.
                                </p>
                            </div>
                        </div>
                    </div>
                `;
            }
        } else if (warningContainer) {
            warningContainer.innerHTML = `
                <div class="bg-green-100 border-l-4 border-green-500 p-3 rounded">
                    <div class="flex items-center">
                        <span class="text-xl mr-2"></span>
                        <div class="text-sm text-green-800">
                            <strong>전체 데이터 로딩 완료</strong> - 정량적 근거 기반 분석이 가능합니다.
                        </div>
                    </div>
                </div>
            `;
        }

        const urgent = groups.filter(g => g.유형 === '즉시개입');
        const approach = groups.filter(g => g.유형 === '접근강화');
        const maintain = groups.filter(g => g.유형 === '유지관리');

        // 강화된 카드 렌더링 함수
        function renderVulnerableCard(g) {
            const hasPopData = g.추정흡연자 > 0;
            const urgencyClass = g.긴급도점수 > 100 ? 'red' : g.긴급도점수 > 50 ? 'orange' : 'yellow';

            let html = `<div class="border-l-4 border-${urgencyClass}-500 bg-white p-4 rounded shadow-sm mb-3">`;
            html += `<div class="flex justify-between items-start mb-2">`;
            html += `<h4 class="font-bold text-lg">${g.대상}</h4>`;
            html += `<span class="text-xs px-2 py-1 rounded bg-${urgencyClass}-100 text-${urgencyClass}-800">긴급도 ${g.긴급도점수}</span>`;
            html += `</div>`;

            if (hasPopData) {
                html += `<div class="grid grid-cols-2 gap-2 text-sm mb-3 bg-gray-50 p-3 rounded">`;
                html += `<div><span class="text-gray-600">추정 흡연자:</span> <strong class="text-blue-700">${g.추정흡연자.toLocaleString()}명</strong></div>`;
                html += `<div><span class="text-gray-600">현재 등록:</span> <strong class="${g.등록률 < 5 ? 'text-red-600' : 'text-green-600'}">${g.등록자수.toLocaleString()}명 (${g.등록률}%)</strong></div>`;
                html += `<div><span class="text-gray-600">미충족 수요:</span> <strong class="text-red-600">${(g.미충족수요 || 0).toLocaleString()}명</strong></div>`;
                html += `<div><span class="text-gray-600">등록 목표:</span> <strong class="text-indigo-600">${(g.등록목표 || 0).toLocaleString()}명 (10%)</strong></div>`;

                if (g.잠재등록가능) {
                    html += `<div class="col-span-2"><span class="text-gray-600">잠재 등록 가능:</span> <strong class="text-green-600">${g.잠재등록가능.toLocaleString()}명</strong>`;
                    html += ` <span class="text-xs text-gray-500">(금연시도율 ${g.금연시도율}%, 계획자율 ${g.금연계획율}%)</span></div>`;
                }
                html += `</div>`;
            }
            if (g.중간종결수) {
                html += '<div class="col-span-2"><span class="text-gray-600">중간종결 위험:</span> <strong class="text-red-600">' + g.중간종결수.toLocaleString() + '명</strong>';
                html += ' <span class="text-xs text-gray-500">(' + g.중간종결률 + '%)</span></div>';
            }
            html += '<div class="col-span-2"><span class="text-gray-600">예상 성공률:</span> <strong class="text-green-700">' + g.예상성공률 + '%</strong>';
            if (g.예상성공률 > 50) html += ' <span class="text-xs text-green-600">높음</span>';
            html += '</div>';

            // 개입 전략 표시
            if (g.개입전략) {
                const strategyColors = {
                    '표준프로그램': 'green',
                    '상담+보조제': 'blue',
                    '집중관리+보조제+행동요법': 'red'
                };
                const color = strategyColors[g.개입전략] || 'gray';
                html += `<div class="col-span-2"><span class="text-gray-600">권장 전략:</span> `;
                html += `<span class="text-xs px-2 py-1 rounded bg-${color}-100 text-${color}-800 font-medium">${g.개입전략}</span></div>`;
            }
            html += `</div>`;

            if (g.취약원인 && g.취약원인.length > 0) {
                html += `<div class="mb-3">`;
                html += `<h5 class="text-sm font-bold text-gray-700 mb-1">취약 원인:</h5>`;
                html += `<ul class="list-disc list-inside text-sm text-gray-600">`;
                g.취약원인.forEach(c => html += `<li>${c}</li>`);
                html += `</ul></div>`;
            }

            html += `<div class="bg-blue-50 p-3 rounded">`;
            html += `<h5 class="text-sm font-bold text-blue-800 mb-1">추천 접근 전략:</h5>`;
            html += `<ul class="list-disc list-inside text-sm text-blue-700">`;
            if (g.추천전략 && g.추천전략.length > 0) {
                g.추천전략.forEach(s => html += `<li>${s}</li>`);
            } else if (g.제언) {
                html += `<li>${g.제언}</li>`;
            }
            html += `</ul></div>`;

            html += `</div>`;
            return html;
        }

        document.getElementById('vulnerable-urgent').innerHTML = urgent.length > 0
            ? urgent.map(renderVulnerableCard).join('')
            : '<p class="text-gray-500 text-center py-8">즉시 개입이 필요한 취약군 없음</p>';

        document.getElementById('vulnerable-approach').innerHTML = approach.length > 0
            ? approach.map(renderVulnerableCard).join('')
            : '<p class="text-gray-500 text-center py-8">해당 그룹 없음</p>';

        document.getElementById('vulnerable-maintain').innerHTML = maintain.length > 0
            ? maintain.map(renderVulnerableCard).join('')
            : '<p class="text-gray-500 text-center py-8">유지관리 대상 없음</p>';

        // 전체 요약
        let summaryHtml = '<div class="mb-4 p-4 bg-blue-50 rounded-lg">';
        summaryHtml += '<h4 class="font-bold text-lg mb-2">분석 요약</h4>';
        summaryHtml += '<div class="grid grid-cols-3 gap-4 text-sm">';
        summaryHtml += '<div class="text-center"><div class="text-3xl font-bold text-red-600">' + urgent.length + '</div><div class="text-gray-600">즉시개입</div></div>';
        summaryHtml += '<div class="text-center"><div class="text-3xl font-bold text-yellow-600">' + approach.length + '</div><div class="text-gray-600">접근강화</div></div>';
        summaryHtml += '<div class="text-center"><div class="text-3xl font-bold text-green-600">' + maintain.length + '</div><div class="text-gray-600">유지관리</div></div>';
        summaryHtml += '</div></div>';

        summaryHtml += '<div class="space-y-3"><h4 class="font-bold text-lg mb-3">우선순위별 사업 제언 (긴급도 순)</h4>';
        groups.slice(0, 10).forEach((g, i) => {
            const colorMap = { '높음': 'red', '중간': 'yellow', '낮음': 'green' };
            const color = colorMap[g.우선순위] || 'gray';

            summaryHtml += `<div class="border-l-4 border-${color}-500 pl-4 py-3 bg-white rounded shadow-sm">`;
            summaryHtml += `<div class="flex items-start justify-between"><div class="flex-1">`;
            summaryHtml += `<div class="flex items-center gap-2 mb-1">`;
            summaryHtml += `<span class="font-bold text-lg">${i + 1}</span>`;
            summaryHtml += `<span class="font-bold">${g.대상}</span>`;
            summaryHtml += `<span class="text-xs px-2 py-1 rounded bg-${color}-100 text-${color}-800">${g.우선순위}</span>`;
            summaryHtml += `<span class="text-xs text-gray-500">긴급도: ${g.긴급도점수}</span></div>`;
            summaryHtml += `<div class="text-sm text-gray-700 mt-2">${g.제언}</div>`;

            if (g.추정흡연자 > 0) {
                if (g.등록목표) summaryHtml += '<span>목표: ' + g.등록목표 + '명</span>';
                summaryHtml += '</div>';
            }
            summaryHtml += '</div></div></div>';
        });
        summaryHtml += '</div>';

        document.getElementById('suggestions').innerHTML = summaryHtml;

        // 차트 렌더링
        await renderVulnerableCharts(groups, hasPopData);

        // 분기별 실행 계획 생성
        renderQuarterlyPlan(groups);

    } catch (error) {
        console.error('취약군 분석 실패:', error);
        document.getElementById('vulnerable-urgent').innerHTML =
            '<p class="text-red-500">데이터 로딩 실패. 서버 data/ 폴더에 모든 분석용 엑셀 파일이 정상적으로 존재하는지 확인하세요.</p>';
    }
}

// 취약군 차트 렌더링
async function renderVulnerableCharts(groups, hasPopData) {
    // 1. 취약군 유형별 분포 (원형 차트)
    const urgent = groups.filter(g => g.유형 === '즉시개입').length;
    const approach = groups.filter(g => g.유형 === '접근강화').length;
    const maintain = groups.filter(g => g.유형 === '유지관리').length;

    destroyChart('chart-vulnerable-distribution');
    chartInstances['chart-vulnerable-distribution'] = new Chart(
        document.getElementById('chart-vulnerable-distribution'), {
        type: 'doughnut',
        data: {
            labels: ['즉시개입', '접근강화', '유지관리'],
            datasets: [{
                data: [urgent, approach, maintain],
                backgroundColor: ['#C0392B', '#B86000', '#1E7E34'],
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                                position: 'bottom',
                                labels: {
                                    font: { size: 14, weight: 'bold' },
                                    padding: 20
                                }
                            },
                datalabels: {
                    color: '#fff',
                    font: { weight: 'bold', size: 16 },
                    formatter: (value, ctx) => {
                        const total = ctx.dataset.data.reduce((a, b) => a + b, 0);
                        const pct = ((value / total) * 100).toFixed(0);
                        return value + '개\n(' + pct + '%)';
                    }
                }
            }
        }
    });

    // 2. 동별 취약군 순위 (막대 차트) - 인구통계 데이터가 있을 때만
    if (hasPopData) {
        try {
            const response = await fetch('/api/analysis/dong-ranking');
            const result = await response.json();
            const rankings = result.dong_rankings || [];

            // 상위 10개 동만 표시
            const top10 = rankings.slice(0, 10);

            destroyChart('chart-dong-ranking');
            chartInstances['chart-dong-ranking'] = new Chart(
                document.getElementById('chart-dong-ranking'), {
                type: 'bar',
                data: {
                    labels: top10.map(d => d.동명),
                    datasets: [{
                        label: '취약도 점수',
                        data: top10.map(d => d.취약도점수),
                        backgroundColor: top10.map((_, i) => {
                            if (i < 3) return '#C0392B';  // 상위 3개 빨강
                            if (i < 7) return '#B86000';  // 4-7위 주황
                            return '#1E7E34';  // 8-10위 녹색
                        }),
                        borderWidth: 1
                    }]
                },
                options: {
                    indexAxis: 'y',
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        datalabels: {
                            color: '#fff',
                            font: { weight: 'bold', size: 11 },
                            anchor: 'end',
                            align: 'start',
                            formatter: (value) => Math.round(value)
                        },
                        tooltip: {
                            callbacks: {
                                afterLabel: (ctx) => {
                                    const d = top10[ctx.dataIndex];
                                    return [
                                        '추정 흡연자: ' + d.추정흡연자.toLocaleString() + '명',
                                        '등록률: ' + d.등록률 + '%',
                                        '미충족 수요: ' + d.미충족수요.toLocaleString() + '명'
                                    ];
                                }
                            }
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        x: {
                            beginAtZero: true,
                            title: { display: true, text: '취약도 점수' }
                        }
                    }
                }
            });
        } catch (error) {
            console.error('동별 순위 차트 렌더링 실패:', error);
        }
    } else {
        // 인구통계 데이터 없을 때 안내 메시지
        const canvas = document.getElementById('chart-dong-ranking');
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.font = '16px sans-serif';
        ctx.fillStyle = '#6B7280';
        ctx.textAlign = 'center';
        ctx.fillText('서버에 인구통계 데이터가 존재하면', canvas.width / 2, canvas.height / 2 - 20);
        ctx.fillText('동별 취약군 순위를 확인할 수 있습니다.', canvas.width / 2, canvas.height / 2 + 10);
    }

    // 3. 히트맵 렌더링
    if (hasPopData) {
        await renderHeatmap();
    }
}

// 히트맵 렌더링
async function renderHeatmap() {
    try {
        const response = await fetch('/api/analysis/heatmap');
        const result = await response.json();
        const data = result.heatmap_data || [];
        const ageGroups = result.age_groups || [];

        if (data.length === 0) {
            document.getElementById('heatmap-container').innerHTML =
                '<p class="text-gray-500 text-center py-4">히트맵 데이터가 없습니다.</p>';
            return;
        }

        // 최대값 계산 (색상 스케일링용)
        let maxValue = 0;
        data.forEach(row => {
            ageGroups.forEach(age => {
                const val = row[age] || 0;
                if (val > maxValue) maxValue = val;
            });
        });

        // 색상 함수
        function getHeatColor(value) {
            if (value === 0) return '#F0F2F7';  // bg-body
            const ratio = value / maxValue;
            if (ratio > 0.7) return '#C0392B';  // --danger
            if (ratio > 0.5) return '#B86000';  // --warning
            if (ratio > 0.3) return '#F2A630';  // amber
            if (ratio > 0.1) return '#1E7E34';  // --success
            return '#A8D5BA';  // 연녹색
        }

        // 테이블 생성
        let html = '<table class="w-full text-sm border-collapse">';
        html += '<thead><tr class="bg-gray-100">';
        html += '<th class="border p-2 font-bold sticky left-0 bg-gray-100 z-10">동명</th>';
        ageGroups.forEach(age => {
            html += '<th class="border p-2 font-bold text-center">' + age + '</th>';
        });
        html += '<th class="border p-2 font-bold text-center bg-blue-50">총점</th>';
        html += '</tr></thead><tbody>';

        data.forEach((row, idx) => {
            html += '<tr class="' + (idx % 2 === 0 ? 'bg-white' : 'bg-gray-50') + '">';
            html += '<td class="border p-2 font-medium sticky left-0 ' + (idx % 2 === 0 ? 'bg-white' : 'bg-gray-50') + ' z-10">' + row.동명 + '</td>';

            ageGroups.forEach(age => {
                const value = row[age] || 0;
                const bgColor = getHeatColor(value);
                const textColor = value > maxValue * 0.5 ? '#ffffff' : '#000000';
                html += '<td class="border p-2 text-center font-medium" style="background-color: ' + bgColor + '; color: ' + textColor + '">';
                html += value > 0 ? Math.round(value) : '-';
                html += '</td>';
            });

            const totalColor = getHeatColor(row.총취약도);
            const totalTextColor = row.총취약도 > maxValue * 0.5 ? '#ffffff' : '#000000';
            html += '<td class="border p-2 text-center font-bold bg-blue-100" style="background-color: ' + totalColor + '; color: ' + totalTextColor + '">';
            html += Math.round(row.총취약도);
            html += '</td>';

            html += '</tr>';
        });

        html += '</tbody></table>';

        // 범례 추가
        html += '<div class="mt-4 flex items-center justify-center gap-4 text-xs">';
        html += '<span class="font-medium">취약도:</span>';
        html += '<div class="flex items-center gap-1"><div class="w-4 h-4 rounded-sm" style="background-color: #A8D5BA"></div><span>낮음</span></div>';
        html += '<div class="flex items-center gap-1"><div class="w-4 h-4 rounded-sm" style="background-color: #1E7E34"></div></div>';
        html += '<div class="flex items-center gap-1"><div class="w-4 h-4 rounded-sm" style="background-color: #F2A630"></div></div>';
        html += '<div class="flex items-center gap-1"><div class="w-4 h-4 rounded-sm" style="background-color: #B86000"></div></div>';
        html += '<div class="flex items-center gap-1"><div class="w-4 h-4 rounded-sm" style="background-color: #C0392B"></div><span>높음</span></div>';
        html += '</div>';

        document.getElementById('heatmap-container').innerHTML = html;

    } catch (error) {
        console.error('히트맵 렌더링 실패:', error);
        document.getElementById('heatmap-container').innerHTML =
            '<p class="text-red-500 text-center py-4">히트맵 로딩 실패</p>';
    }
}

// 분기별 실행 계획 자동 생성
function renderQuarterlyPlan(groups) {
    if (!groups || groups.length === 0) {
        document.getElementById('quarterly-plan').innerHTML =
            '<p class="text-gray-500 col-span-4 text-center py-4">분석 데이터가 부족합니다.</p>';
        return;
    }

    // 상위 3개 취약군 추출
    const top3 = groups.slice(0, 3);

    const quarters = [
        {
            name: 'Q1 (1-3월)',
            color: 'blue',
            icon: '',
            title: '기반 구축 & 초기 홍보',
            tasks: [
                '취약군 대상 맞춤형 홍보 자료 제작',
                top3[0] ? `${top3[0].대상} 집중 홍보 캠페인` : '주요 취약군 홍보',
                '금연상담사 대상 교육 실시',
                '보조제 및 프로그램 자원 확보',
                `목표 등록: ${Math.round(groups.reduce((sum, g) => sum + (g.등록목표 || 0), 0) * 0.25)}명`
            ]
        },
        {
            name: 'Q2 (4-6월)',
            color: 'green',
            icon: '',
            title: '집중 등록 & 상담 개시',
            tasks: [
                top3[1] ? `${top3[1].대상} 찾아가는 상담 운영` : '찾아가는 상담 운영',
                '등록자 대상 1차 금연상담 완료',
                '보조제 배부 및 사용법 교육',
                '성공률 높은 그룹 우선 집중 관리',
                `목표 등록: ${Math.round(groups.reduce((sum, g) => sum + (g.등록목표 || 0), 0) * 0.35)}명`
            ]
        },
        {
            name: 'Q3 (7-9월)',
            color: 'orange',
            icon: '',
            title: '중간 점검 & 집중 관리',
            tasks: [
                top3[2] ? `${top3[2].대상} 추가 등록 유도` : '추가 등록 유도',
                '4주/6주 성공자 격려 및 관리',
                '중간종결 위험군 집중 상담',
                '보조제 재배부 및 행동요법 강화',
                `목표 등록: ${Math.round(groups.reduce((sum, g) => sum + (g.등록목표 || 0), 0) * 0.25)}명`
            ]
        },
        {
            name: 'Q4 (10-12월)',
            color: 'purple',
            icon: '',
            title: '성과 평가 & 차년도 준비',
            tasks: [
                '12주/6개월 성공자 최종 확인',
                '성공사례 발굴 및 홍보',
                '미등록 취약군 최종 접촉',
                '연간 성과 보고서 작성',
                '차년도 사업계획 수립'
            ]
        }
    ];

    let html = '';
    quarters.forEach(q => {
        html += `<div class="border-l-4 border-${q.color}-500 bg-${q.color}-50 p-4 rounded">`;
        html += `<div class="flex items-center gap-2 mb-3">`;
        html += `<span class="text-2xl">${q.icon}</span>`;
        html += `<div><div class="font-bold text-${q.color}-800">${q.name}</div>`;
        html += `<div class="text-xs text-${q.color}-700">${q.title}</div></div>`;
        html += `</div>`;
        html += `<ul class="space-y-1 text-sm">`;
        q.tasks.forEach(task => {
            html += `<li class="flex items-start gap-2">`;
            html += `<span class="text-${q.color}-600 mt-0.5">▸</span>`;
            html += `<span class="text-gray-700">${task}</span>`;
            html += `</li>`;
        });
        html += `</ul></div>`;
    });

    document.getElementById('quarterly-plan').innerHTML = html;
}