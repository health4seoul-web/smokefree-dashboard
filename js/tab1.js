function renderTab1() {
    const data = globalData.registration;
    if (!data) {
        console.log('등록현황 데이터 없음');
        return;
    }

    console.log('등록현황 데이터:', data);

    // KPI 계산
    const newReg = data.등록구분?.신규?.총계 || 0;
    const reReg = data.등록구분?.재등록?.총계 || 0;
    const total = newReg + reReg;

    console.log('신규:', newReg, '재등록:', reReg, '총계:', total);

    document.getElementById('kpi-total-reg').textContent = total.toLocaleString();

    // 신규/재등록 비율 (100% 스택 바)
    const newRatio = total > 0 ? ((newReg / total * 100).toFixed(1)) : 0;
    const reRegRatio = total > 0 ? ((reReg / total * 100).toFixed(1)) : 0;
    document.getElementById('kpi-new-ratio-display').innerHTML = `
        <div class="flex w-full h-[28px] rounded-[4px] overflow-hidden mb-2 text-white">
            <div style="background-color:#1355C1;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" style="width: 0%" id="bar-new">
                <span class="text-[12px] font-bold whitespace-nowrap opacity-0 transition-opacity duration-700 delay-500" id="bar-new-text">신규 ${newRatio}%</span>
            </div>
            <div style="background-color:#5B6476;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" style="width: 0%" id="bar-rereg">
                <div class="text-[10px] font-bold text-center leading-[1.1] opacity-0 transition-opacity duration-700 delay-500 whitespace-nowrap" id="bar-rereg-text">
                    <div class="mb-[1px]">재등록</div>
                    <div>${reRegRatio}%</div>
                </div>
            </div>
        </div>
        <div class="text-[11px] text-gray-500 tracking-tight">
            신규: ${newReg.toLocaleString()}명 <span class="text-gray-300 mx-1">|</span> 재등록: ${reReg.toLocaleString()}명
        </div>
    `;

    // 보건소/출장 비율 (100% 스택 바)
    const healthCenter = data.등록유형?.보건소?.총계 || 0;
    const outreach = data.등록유형?.출장?.총계 || 0;
    const typeTotal = healthCenter + outreach;
    const healthCenterRatio = typeTotal > 0 ? ((healthCenter / typeTotal * 100).toFixed(1)) : 0;
    const outreachRatio = typeTotal > 0 ? ((outreach / typeTotal * 100).toFixed(1)) : 0;
    document.getElementById('kpi-location-ratio-display').innerHTML = `
        <div class="flex w-full h-[28px] rounded-[4px] overflow-hidden mb-2 text-white">
            <div style="background-color:#1355C1;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" id="bar-hc">
                <span class="text-[12px] font-bold whitespace-nowrap opacity-0 transition-opacity duration-700 delay-500" id="bar-hc-text">보건소 ${healthCenterRatio}%</span>
            </div>
            <div style="background-color:#5B6476;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" id="bar-outreach">
                <div class="text-[10px] font-bold text-center leading-[1.1] opacity-0 transition-opacity duration-700 delay-500 whitespace-nowrap" id="bar-outreach-text">
                    <div class="mb-[1px]">출장</div>
                    <div>${outreachRatio}%</div>
                </div>
            </div>
        </div>
        <div class="text-[11px] text-gray-500 tracking-tight">
            보건소: ${healthCenter.toLocaleString()}명 <span class="text-gray-300 mx-1">|</span> 출장: ${outreach.toLocaleString()}명
        </div>
    `;

    // 성별 비율 (100% 스택 바)
    const maleCount = data.성별?.남?.총계 || 0;
    const femaleCount = data.성별?.여?.총계 || 0;
    const genderTotal = maleCount + femaleCount;
    const maleRatio = genderTotal > 0 ? (maleCount / genderTotal * 100).toFixed(1) : 0;
    const femaleRatio = genderTotal > 0 ? (femaleCount / genderTotal * 100).toFixed(1) : 0;

    document.getElementById('kpi-gender-ratio-display').innerHTML = `
        <div class="flex w-full h-[28px] rounded-[4px] overflow-hidden mb-2 text-white">
            <div style="background-color:#1355C1;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" id="bar-male">
                <span class="text-[12px] font-bold whitespace-nowrap opacity-0 transition-opacity duration-700 delay-500" id="bar-male-text">남성 ${maleRatio}%</span>
            </div>
            <div style="background-color:#0D7C8E;" class="flex items-center justify-center transition-all duration-1000 overflow-hidden relative" id="bar-female">
                <div class="text-[10px] font-bold text-center leading-[1.1] opacity-0 transition-opacity duration-700 delay-500 whitespace-nowrap" id="bar-female-text">
                    <div class="mb-[1px]">여성</div>
                    <div>${femaleRatio}%</div>
                </div>
            </div>
        </div>
        <div class="text-[11px] text-gray-500 tracking-tight">
            남성: ${maleCount.toLocaleString()}명 <span class="text-gray-300 mx-1">|</span> 여성: ${femaleCount.toLocaleString()}명
        </div>
    `;

    // 스택 바 애니메이션
    setTimeout(() => {
        const barNew = document.getElementById('bar-new');
        const barRereg = document.getElementById('bar-rereg');
        if (barNew) barNew.style.width = newRatio + '%';
        if (barRereg) barRereg.style.width = reRegRatio + '%';

        const barHc = document.getElementById('bar-hc');
        const barOutreach = document.getElementById('bar-outreach');
        if (barHc) barHc.style.width = healthCenterRatio + '%';
        if (barOutreach) barOutreach.style.width = outreachRatio + '%';

        const barMale = document.getElementById('bar-male');
        const barFemale = document.getElementById('bar-female');
        if (barMale) barMale.style.width = maleRatio + '%';
        if (barFemale) barFemale.style.width = femaleRatio + '%';

        ['bar-new-text', 'bar-rereg-text', 'bar-hc-text', 'bar-outreach-text', 'bar-male-text', 'bar-female-text'].forEach(id => {
            const el = document.getElementById(id);
            if (el) el.classList.remove('opacity-0');
        });
    }, 100);

    // 차트1: 연령대별
    if (data.연령) {
        destroyChart('chart-age-reg');
        const ages = Object.keys(data.연령);
        const values = ages.map(age => data.연령[age]?.총계 || 0);

        const ctx = document.getElementById('chart-age-reg');
        if (ctx) {
            chartInstances['chart-age-reg'] = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: ages,
                    datasets: [{
                        label: '등록자 수',
                        data: values,
                        backgroundColor: '#1355C1'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        datalabels: {
                            display: true,
                            anchor: 'end',
                            align: 'end',
                            anchor: 'end',
                            offset: 4,
                            clamp: true,
                            color: '#1355C1',
                            font: { weight: 'bold', size: 14 },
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
                            beginAtZero: true
                        }
                    }
                }
            });
        } else {
            console.error('chart-age-reg element not found');
        }
    }

    // 차트2: 등록경로 TOP5
    if (data.등록경로) {
        destroyChart('chart-route');
        const routes = Object.entries(data.등록경로)
            .map(([key, val]) => ({ name: key, count: val.총계 || 0 }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 5);

        const ctx = document.getElementById('chart-route');
        if (ctx) {
            chartInstances['chart-route'] = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: routes.map(r => r.name),
                    datasets: [{
                        label: '등록자 수',
                        data: routes.map(r => r.count),
                        backgroundColor: '#0D7C8E'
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
                            align: 'right',
                            color: '#0D7C8E',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value, context) => {
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = ((value / total) * 100).toFixed(1);
                                return percentage + '%';
                            }
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        x: {
                            beginAtZero: true
                        }
                    }
                }
            });
        } else {
            console.error('chart-route element not found');
        }
    }

    // 차트3: 직업군
    if (data.직업) {
        destroyChart('chart-job');
        const jobs = Object.entries(data.직업).map(([key, val]) => ({ name: key, count: val.총계 || 0 }));

        const ctx = document.getElementById('chart-job');
        if (ctx) {
            chartInstances['chart-job'] = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: jobs.map(j => j.name),
                    datasets: [{
                        label: '등록자 수',
                        data: jobs.map(j => j.count),
                        backgroundColor: '#5E35B1'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        datalabels: {
                            display: true,
                            anchor: 'end',
                            align: 'end',
                            anchor: 'end',
                            offset: 4,
                            clamp: true,
                            color: '#5E35B1',
                            font: { weight: 'bold', size: 14 },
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
                            beginAtZero: true
                        }
                    }
                }
            });
        } else {
            console.error('chart-job element not found');
        }
    }

    // 차트4: 성별 도넛
    if (data.성별) {
        destroyChart('chart-gender');

        const ctx = document.getElementById('chart-gender');
        if (ctx) {
            chartInstances['chart-gender'] = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['남성', '여성'],
                    datasets: [{
                        data: [maleCount, femaleCount],
                        backgroundColor: ['#1355C1', '#0D7C8E']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        datalabels: {
                            display: true,
                            color: '#fff',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value, context) => {
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = ((value / total) * 100).toFixed(1);
                                return percentage + '%';
                            }
                        }
                    }
                }
            });
        } else {
            console.error('chart-gender element not found');
        }
    }

    // 차트5: 금연지지자
    console.log('금연지지자 데이터:', data.금연지지자);
    if (data.금연지지자) {
        destroyChart('chart-supporter');
        const supporters = Object.entries(data.금연지지자)
            .map(([key, val]) => ({ name: key, count: val.총계 || 0 }))
            .filter(s => s.count > 0 && !s.name.includes('소계'));  // 0인 항목 및 "소계" 제외

        console.log('금연지지자 처리된 데이터:', supporters);

        const ctx = document.getElementById('chart-supporter');
        if (ctx && supporters.length > 0) {
            chartInstances['chart-supporter'] = new Chart(ctx, {
                type: 'pie',
                data: {
                    labels: supporters.map(s => s.name),
                    datasets: [{
                        data: supporters.map(s => s.count),
                        backgroundColor: ['#1355C1', '#0D7C8E', '#F2A630', '#C0392B', '#5E35B1', '#2E7D32']
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    layout: {
                        padding: {
                            top: 20,
                            bottom: 20
                        }
                    },
                    plugins: {
                        datalabels: {
                            display: function (context) {
                                const dataset = context.dataset;
                                const count = dataset.data.length;
                                const value = dataset.data[context.dataIndex];
                                const sum = dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = (value / sum) * 100;
                                // 5% 미만인 조각은 라벨 겹침 방지를 위해 텍스트 숨김 처리
                                return percentage >= 5;
                            },
                            color: '#fff',
                            align: 'center',
                            anchor: 'center',
                            font: { weight: 'bold', size: 14 },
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
    }

    // 차트6: 종결유형
    console.log('종결유형 데이터:', data.종결유형);
    if (data.종결유형) {
        destroyChart('chart-closure');
        const closures = Object.entries(data.종결유형)
            .map(([key, val]) => ({ name: key, count: val.총계 || 0 }))
            .filter(c => c.count > 0);  // 0인 항목 제외

        console.log('종결유형 처리된 데이터:', closures);

        const ctx = document.getElementById('chart-closure');
        if (ctx && closures.length > 0) {
            chartInstances['chart-closure'] = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: closures.map(c => c.name),
                    datasets: [{
                        label: '건수',
                        data: closures.map(c => c.count),
                        backgroundColor: '#C0392B'
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: { display: false },
                        datalabels: {
                            display: true,
                            anchor: 'end',
                            align: 'end',
                            anchor: 'end',
                            offset: 4,
                            clamp: true,
                            color: '#C0392B',
                            font: { weight: 'bold', size: 14 },
                            formatter: (value, context) => {
                                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                                const percentage = ((value / total) * 100).toFixed(1);
                                return percentage + '%';
                            }
                        }
                    },
                    layout: { padding: { top: 30, right: 20, left: 10, bottom: 10 } },
                    scales: {
                        y: { beginAtZero: true }
                    }
                }
            });
        }
    }
}