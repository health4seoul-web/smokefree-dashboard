function renderTab0() {
    console.log('renderTab0 호출, globalData:', globalData);

    // ① 섹션 제목 동적 업데이트
    const titleEl = document.getElementById('overview-section-title');
    const districtSelect = document.getElementById('districtSelect');
    if (titleEl) {
        const district = districtSelect?.value;
        titleEl.textContent = district ? `${district} 종합 요약` : '서울시 종합 요약';
    }

    // 데이터 존재 여부 확인
    const hasData = globalData.registration || globalData.counseling || globalData.success_rate || globalData.health_survey;

    if (!hasData) {
        document.getElementById('overview-empty-state').classList.remove('hidden');
        document.getElementById('overview-kpi-container').classList.add('hidden');
        return;
    }

    document.getElementById('overview-empty-state').classList.add('hidden');
    document.getElementById('overview-kpi-container').classList.remove('hidden');

    // ② 등록·상담 현황
    if (globalData.registration) {
        const newReg = globalData.registration.등록구분?.신규?.총계 || 0;
        const reReg  = globalData.registration.등록구분?.재등록?.총계 || 0;
        const total  = newReg + reReg;
        document.getElementById('ov-kpi-reg-count').textContent = total.toLocaleString();
        if (total > 0) {
            document.getElementById('ov-kpi-reg-detail').textContent =
                `신규 ${((newReg / total) * 100).toFixed(1)}% / 재등록 ${((reReg / total) * 100).toFixed(1)}%`;
        }
    } else {
        document.getElementById('ov-kpi-reg-count').textContent = '-';
        document.getElementById('ov-kpi-reg-detail').textContent = '';
    }

    if (globalData.counseling) {
        document.getElementById('ov-kpi-counsel-count').textContent =
            (globalData.counseling.총상담횟수 || 0).toLocaleString();
        document.getElementById('ov-kpi-avg-counsel').textContent =
            parseFloat(globalData.counseling['1인당평균상담횟수'] || 0).toFixed(1);
        document.getElementById('ov-kpi-behavior-rate').textContent =
            parseFloat(globalData.counseling.행동요법사용률 || 0).toFixed(1);
    } else {
        ['ov-kpi-counsel-count', 'ov-kpi-avg-counsel', 'ov-kpi-behavior-rate'].forEach(id => {
            document.getElementById(id).textContent = '-';
        });
    }

    // ③ 금연 성공률 (4주·6주·12주·6개월)
    if (globalData.success_rate?.전체) {
        const periods = {
            '4주':  'ov-kpi-rate-4w',
            '6주':  'ov-kpi-rate-6w',
            '12주': 'ov-kpi-rate-12w',
            '6개월': 'ov-kpi-success-rate'
        };
        Object.entries(periods).forEach(([p, id]) => {
            const rate = globalData.success_rate.전체[p]?.성공률 || 0;
            document.getElementById(id).textContent = rate.toFixed(1);
        });
        // 6개월 상세 (성공자 / 경과자)
        const s = globalData.success_rate.전체['6개월'] || {};
        const detailEl = document.getElementById('ov-kpi-success-detail');
        if (s.성공자 && s.경과자) {
            detailEl.textContent = `${s.성공자.toLocaleString()}명 / ${s.경과자.toLocaleString()}명`;
        } else {
            detailEl.textContent = '';
        }
    } else {
        ['ov-kpi-rate-4w', 'ov-kpi-rate-6w', 'ov-kpi-rate-12w', 'ov-kpi-success-rate'].forEach(id => {
            document.getElementById(id).textContent = '-';
        });
        document.getElementById('ov-kpi-success-detail').textContent = '';
    }

    // ④ 지역사회 건강지표
    if (globalData.health_survey) {
        const hs = globalData.health_survey;
        const map = {
            '현재흡연율':          'ov-kpi-smoking-rate',
            '금연시도율':          'ov-kpi-quit-attempt',
            '1개월내금연계획률':   'ov-kpi-quit-plan',
            '궐련형전자담배흡연율': 'ov-kpi-ecig-rate',
        };
        Object.entries(map).forEach(([key, id]) => {
            const val = hs[key]?.전체?.['전체_%'];
            document.getElementById(id).textContent = val != null ? val.toFixed(1) : '-';
        });
    } else {
        ['ov-kpi-smoking-rate', 'ov-kpi-quit-attempt', 'ov-kpi-quit-plan', 'ov-kpi-ecig-rate'].forEach(id => {
            document.getElementById(id).textContent = '-';
        });
    }
}
