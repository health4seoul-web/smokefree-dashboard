/**
 * Tab5: 취약군 분석 & 사업 제언 (v2 재설계)
 *
 * 핵심 개념:
 * - 다차원 복합 스코어링 (연령/직업/소득/동 4개 축)
 * - 5개 부분점수 가중합 → 0~100 취약도 점수
 * - 통계 신뢰도 필터링 (n<30 또는 cv>30 배제)
 * - 데이터 기반 자동 인사이트 생성
 */

// ═══════════════════════════════════════════════════════════════
// 전역 상태
// ═══════════════════════════════════════════════════════════════
let tab5State = {
    district: null,          // 현재 자치구명
    dataBundle: null,        // {data, analyze, stdRates}
    scores: null,            // {age, job, income, dong}
    dimension: 'age',        // 현재 차원 탭
    seoulAvgSmoking: 14.0,   // 서울시 평균 현재흡연율 (기본값)
};

// 상수
const AGE_KEYS = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
const REG_AGE_MAP = {
    '19-29세': '19-29세',
    '30-39세': '30-39세',
    '40-49세': '40-49세',
    '50-59세': '50-59세',
    '60-69세': '60-69세',
    '70이상': '70세이상',
};
const JOB_KEYS = ['전문행정관리', '사무직', '판매서비스직', '기능단순노무직', '기타'];
const REG_JOB_MAP = {
    '전문행정관리': '전문가',
    '사무직': '사무직',
    '판매서비스직': '서비스직',
    '기능단순노무직': '기타',
    '기타': '기타',
};
const INCOME_KEYS = ['100만미만', '100-200만', '200-300만', '300-400만', '400만이상'];

// 스코어링 가중치
const WEIGHTS = {
    smoking: 0.30,
    gap: 0.25,
    dropout: 0.15,
    failure: 0.15,
    scale: 0.15,
};

// ═══════════════════════════════════════════════════════════════
// 유틸
// ═══════════════════════════════════════════════════════════════
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function safeNum(v, fallback = 0) { return (v == null || isNaN(v)) ? fallback : Number(v); }
function fmt(n, decimals = 0) {
    if (n == null || isNaN(n)) return '-';
    return Number(n).toLocaleString(undefined, { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
}
function fmtPct(n, decimals = 1) {
    if (n == null || isNaN(n)) return '-';
    return Number(n).toFixed(decimals) + '%';
}

// min-max 정규화 (0~100)
function minMaxNormalize(values) {
    const nums = values.filter(v => v != null && !isNaN(v));
    if (nums.length === 0) return values.map(() => 0);
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    if (max === min) return values.map(() => 50);
    return values.map(v => (v == null || isNaN(v)) ? 0 : ((v - min) / (max - min)) * 100);
}

// ═══════════════════════════════════════════════════════════════
// 데이터 로딩
// ═══════════════════════════════════════════════════════════════
async function loadTab5Data(districtName) {
    const [data, analyze, stdRates] = await Promise.all([
        fetchJSON(`${STATIC_BASE}/data/${districtName}.json`),
        fetchJSON(`${STATIC_BASE}/health-survey/analyze/${districtName}.json`).catch(() => null),
        fetchJSON(`${STATIC_BASE}/health-survey/standardized_rates.json`).catch(() => null),
    ]);

    // 서울시 선택 시: population이 강남구 데이터로 잘못되어 있으므로
    // 25개 자치구 population을 클라이언트에서 합산
    if (districtName === '서울시') {
        try {
            const districtsList = await fetchJSON(`${STATIC_BASE}/districts.json`);
            const guNames = (districtsList.districts || [])
                .map(d => d.name)
                .filter(n => n !== '서울시');

            // 각 자치구 파일 로드 (병렬)
            const guDataList = await Promise.all(
                guNames.map(name =>
                    fetchJSON(`${STATIC_BASE}/data/${name}.json`).catch(() => null)
                )
            );

            // population 합산
            const seoulTotal = aggregateSeoulPopulation(guDataList, guNames);
            if (seoulTotal) {
                data.population = seoulTotal;
            }
        } catch (e) {
            console.warn('서울시 population 합산 실패:', e);
        }
    }

    return { data, analyze, stdRates };
}

/** 25개 자치구 데이터를 받아 서울시 전체 population 집계 객체 생성 */
function aggregateSeoulPopulation(guDataList, guNames) {
    const AGE_FIELDS = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상'];
    const SIMPLE_FIELDS = ['총인구', '남', '여', '0-18세', '19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70세이상', '흡연주요연령(19-69세)', '추정흡연자_전체', '추정흡연자_남성', '추정흡연자_여성'];

    // 서울시 전체 집계 오브젝트
    const seoulTotal = {
        '총인구': 0, '남': 0, '여': 0, '0-18세': 0,
        '19-29세': 0, '30-39세': 0, '40-49세': 0, '50-59세': 0, '60-69세': 0, '70세이상': 0,
        '흡연주요연령(19-69세)': 0, '고령화율': 0, '남성비율': 0,
        '추정흡연자_전체': 0, '추정흡연자_남성': 0, '추정흡연자_여성': 0,
        '연령대별_추정흡연자': {},
    };
    AGE_FIELDS.forEach(a => {
        seoulTotal['연령대별_추정흡연자'][a] = {
            '인구': 0, '남성인구': 0, '여성인구': 0,
            '추정흡연자_전체': 0, '추정흡연자_남성': 0, '추정흡연자_여성': 0,
            '적용흡연율_전체': 0, '적용흡연율_남성': 0, '적용흡연율_여성': 0,
        };
    });

    // 동/자치구별 population 매핑 (동별 차트용)
    const aggregatedData = {};

    let count = 0;
    guDataList.forEach((guData, idx) => {
        if (!guData || !guData.population) return;
        const guName = guNames[idx];
        const guTotalKey = `${guData.population.gu_name}_전체`;
        const guTotal = guData.population.data?.[guTotalKey];
        if (!guTotal) return;
        count++;

        // 단순 합산 가능한 필드
        SIMPLE_FIELDS.forEach(f => {
            seoulTotal[f] = (seoulTotal[f] || 0) + safeNum(guTotal[f]);
        });

        // 연령대별 추정 흡연자 합산
        const ageDetail = guTotal['연령대별_추정흡연자'] || {};
        AGE_FIELDS.forEach(a => {
            const src = ageDetail[a] || {};
            const dst = seoulTotal['연령대별_추정흡연자'][a];
            dst['인구'] += safeNum(src['인구']);
            dst['남성인구'] += safeNum(src['남성인구']);
            dst['여성인구'] += safeNum(src['여성인구']);
            dst['추정흡연자_전체'] += safeNum(src['추정흡연자_전체']);
            dst['추정흡연자_남성'] += safeNum(src['추정흡연자_남성']);
            dst['추정흡연자_여성'] += safeNum(src['추정흡연자_여성']);
        });

        // 자치구 단위 데이터를 서울시 하위 그룹으로 저장 (동별 탭 대체)
        aggregatedData[guName] = {
            ...guTotal,
            _isDistrict: true,
        };
    });

    // 비율 계산
    if (seoulTotal['총인구'] > 0) {
        seoulTotal['고령화율'] = Math.round(seoulTotal['70세이상'] / seoulTotal['총인구'] * 1000) / 10;
        seoulTotal['남성비율'] = Math.round(seoulTotal['남'] / seoulTotal['총인구'] * 1000) / 10;
    }

    // 연령대별 적용흡연율 재계산 (가중 평균)
    AGE_FIELDS.forEach(a => {
        const d = seoulTotal['연령대별_추정흡연자'][a];
        if (d['인구'] > 0) d['적용흡연율_전체'] = Math.round(d['추정흡연자_전체'] / d['인구'] * 1000) / 10;
        if (d['남성인구'] > 0) d['적용흡연율_남성'] = Math.round(d['추정흡연자_남성'] / d['남성인구'] * 1000) / 10;
        if (d['여성인구'] > 0) d['적용흡연율_여성'] = Math.round(d['추정흡연자_여성'] / d['여성인구'] * 1000) / 10;
    });

    if (count === 0) return null;

    // aggregatedData에 서울시_전체도 포함
    aggregatedData['서울시_전체'] = seoulTotal;

    return {
        gu_name: '서울시',
        data: aggregatedData,
    };
}

// ═══════════════════════════════════════════════════════════════
// 스코어링 엔진
// ═══════════════════════════════════════════════════════════════

/** 서울시 평균 현재흡연율 추출 */
function getSeoulAvgSmoking(stdRates) {
    try {
        return stdRates?.seoul?.['현재흡연율']?.['전체']?.crude_rate || 14.0;
    } catch { return 14.0; }
}

/** 부분점수 계산 (0~100) */
function partial_Smoking(smokingRate, seoulAvg) {
    if (smokingRate == null || isNaN(smokingRate)) return 0;
    return clamp(smokingRate / seoulAvg * 50, 0, 100);
}
function partial_Gap(registrationRate) {
    // 현실적 목표 등록률 5% 기준 (서울시 평균 ~3%, 구당 연간 ~1,400명 수용 가능)
    if (registrationRate == null || isNaN(registrationRate)) return 50;
    return clamp((1 - registrationRate / 5) * 100, 0, 100);
}
function partial_Dropout(dropoutRate) {
    if (dropoutRate == null || isNaN(dropoutRate)) return 0;
    return clamp(dropoutRate / 50 * 100, 0, 100);
}
function partial_Failure(successRate) {
    if (successRate == null || isNaN(successRate)) return 50;
    return clamp(100 - successRate, 0, 100);
}
function partial_Scale(scaleNorm) {
    // 이미 0~100으로 정규화된 값
    return clamp(scaleNorm, 0, 100);
}

/** 종합 점수 */
function composeScore(p) {
    return (
        WEIGHTS.smoking  * (p.smoking  ?? 0) +
        WEIGHTS.gap      * (p.gap      ?? 0) +
        WEIGHTS.dropout  * (p.dropout  ?? 0) +
        WEIGHTS.failure  * (p.failure  ?? 0) +
        WEIGHTS.scale    * (p.scale    ?? 0)
    );
}

// ─────────────────────────────────────────────────────────────
// 연령대 스코어링
// ─────────────────────────────────────────────────────────────
function computeAgeScores({ data, analyze }, seoulAvg) {
    const health = data.health_survey || {};
    const reg = data.registration || {};
    const success = data.success_rate || {};
    const popData = data.population?.data || {};
    const guName = data.population?.gu_name;
    const guTotal = guName ? (popData[`${guName}_전체`] || {}) : {};
    const ageEstSmoker = guTotal['연령대별_추정흡연자'] || {};

    // 흡연율 원천: analyze의 by_age 우선, 없으면 health_survey
    const analyzeSmoking = analyze?.['현재흡연율']?.['전체']?.by_age || {};
    const fallbackSmoking = health['현재흡연율'] || {};

    // 1차 scale 계산용 원시값
    const estimatedArr = AGE_KEYS.map(k => ageEstSmoker[k]?.['추정흡연자_전체'] ?? null);
    const scaleNormArr = minMaxNormalize(estimatedArr);

    const groups = AGE_KEYS.map((ageKey, i) => {
        // 흡연율
        let smokingRate = null;
        let n = null, cv = null;
        const ageData = analyzeSmoking[ageKey]?.['전체'];
        if (ageData && ageData.proportion != null) {
            smokingRate = ageData.proportion;
            n = ageData.n;
            cv = ageData.cv;
        } else if (fallbackSmoking[ageKey]?.['전체_%'] != null) {
            smokingRate = fallbackSmoking[ageKey]['전체_%'];
        }

        // 등록자 수 (연령 매핑)
        const regAgeKey = REG_AGE_MAP[ageKey] || ageKey;
        const regRow = reg['연령']?.[regAgeKey] || {};
        const registered = safeNum(regRow['총계']);
        const dropouts = safeNum(regRow['중간종결']);
        const dropoutRate = registered > 0 ? (dropouts / registered * 100) : 0;

        // 추정 흡연자
        const estimated = safeNum(estimatedArr[i]);
        const registrationRate = estimated > 0 ? (registered / estimated * 100) : 0;

        // 6개월 성공률
        const successRate = safeNum(success[ageKey]?.['6개월']?.['성공률'], null);

        // 부분 점수
        const partials = {
            smoking: partial_Smoking(smokingRate, seoulAvg),
            gap: estimated > 0 ? partial_Gap(registrationRate) : 50,
            dropout: partial_Dropout(dropoutRate),
            failure: partial_Failure(successRate),
            scale: partial_Scale(scaleNormArr[i]),
        };
        const score = composeScore(partials);

        return {
            axis: 'age',
            key: ageKey,
            name: `${ageKey}`,
            score,
            partials,
            metrics: {
                smokingRate,
                registered,
                estimated,
                registrationRate,
                dropoutRate,
                dropouts,
                successRate,
                n, cv,
            },
            lowN: (n != null && n < 30) || (cv != null && cv > 30),
        };
    });

    return groups;
}

// ─────────────────────────────────────────────────────────────
// 직업 스코어링
// ─────────────────────────────────────────────────────────────
function computeJobScores({ data, analyze }, seoulAvg) {
    const reg = data.registration || {};
    const analyzeSmoking = analyze?.['현재흡연율']?.['전체']?.by_job || {};
    const healthJob = data.health_survey?.['현재흡연율'] || {};

    // 직업별 "총인구"는 알 수 없으므로 등록자 수 기반 scale 사용
    const registeredArr = JOB_KEYS.map(k => {
        const regKey = REG_JOB_MAP[k] || k;
        return safeNum(reg['직업']?.[regKey]?.['총계']);
    });
    const scaleNormArr = minMaxNormalize(registeredArr);

    return JOB_KEYS.map((jobKey, i) => {
        let smokingRate = null, n = null, cv = null;
        const jobData = analyzeSmoking[jobKey];
        if (jobData && jobData.proportion != null) {
            smokingRate = jobData.proportion;
            n = jobData.n;
            cv = jobData.cv;
        } else if (healthJob[jobKey]?.['전체_%'] != null) {
            smokingRate = healthJob[jobKey]['전체_%'];
        }

        const registered = registeredArr[i];
        const dropouts = safeNum(reg['직업']?.[REG_JOB_MAP[jobKey]]?.['중간종결']);
        const dropoutRate = registered > 0 ? (dropouts / registered * 100) : 0;

        // 직업별 추정 흡연자·등록률은 모집단 인구를 알 수 없어 NULL
        const partials = {
            smoking: partial_Smoking(smokingRate, seoulAvg),
            gap: 50,  // 미측정 → 중간값
            dropout: partial_Dropout(dropoutRate),
            failure: 50,  // 직업별 성공률 데이터 없음
            scale: partial_Scale(scaleNormArr[i]),
        };
        const score = composeScore(partials);

        return {
            axis: 'job',
            key: jobKey,
            name: jobKey,
            score,
            partials,
            metrics: {
                smokingRate,
                registered,
                dropouts,
                dropoutRate,
                n, cv,
            },
            lowN: (n != null && n < 30) || (cv != null && cv > 30),
        };
    });
}

// ─────────────────────────────────────────────────────────────
// 소득 스코어링
// ─────────────────────────────────────────────────────────────
function computeIncomeScores({ data, analyze }, seoulAvg) {
    const analyzeSmoking = analyze?.['현재흡연율']?.['전체']?.by_income || {};
    const healthInc = data.health_survey?.['현재흡연율'] || {};

    // 소득별 n을 scale로 활용 (표본 수를 규모 proxy로)
    const nArr = INCOME_KEYS.map(k => safeNum(analyzeSmoking[k]?.n));
    const scaleNormArr = minMaxNormalize(nArr);

    return INCOME_KEYS.map((incKey, i) => {
        let smokingRate = null, n = null, cv = null;
        const incData = analyzeSmoking[incKey];
        if (incData && incData.proportion != null) {
            smokingRate = incData.proportion;
            n = incData.n;
            cv = incData.cv;
        } else if (healthInc[incKey]?.['전체_%'] != null) {
            smokingRate = healthInc[incKey]['전체_%'];
        }

        const partials = {
            smoking: partial_Smoking(smokingRate, seoulAvg),
            gap: 50,
            dropout: 0,
            failure: 50,
            scale: partial_Scale(scaleNormArr[i]),
        };
        const score = composeScore(partials);

        return {
            axis: 'income',
            key: incKey,
            name: incKey,
            score,
            partials,
            metrics: {
                smokingRate,
                n, cv,
            },
            lowN: (n != null && n < 30) || (cv != null && cv > 30),
        };
    });
}

// ─────────────────────────────────────────────────────────────
// 동별 스코어링 (자치구 선택 시)
// ─────────────────────────────────────────────────────────────
function computeDongScores({ data }, seoulAvg) {
    const popData = data.population?.data || {};
    const guName = data.population?.gu_name;
    if (!guName) return [];
    const guTotalKey = `${guName}_전체`;
    const guTotal = popData[guTotalKey] || {};
    const guPopulation = safeNum(guTotal['총인구'], 1);
    const totalRegistered = safeNum(data.registration?.['전체']?.['총계']);

    const dongs = Object.entries(popData)
        .filter(([name]) => name !== guTotalKey)
        .map(([name, dong]) => {
            const population = safeNum(dong['총인구']);
            const estimated = safeNum(dong['추정흡연자_전체']);
            // 동별 등록자는 인구 비율로 단순 배분 (동별 실데이터 없음)
            const estimatedRegistered = guPopulation > 0
                ? Math.round(totalRegistered * population / guPopulation)
                : 0;
            const registrationRate = estimated > 0
                ? (estimatedRegistered / estimated * 100)
                : 0;
            return {
                name,
                population,
                estimated,
                estimatedRegistered,
                registrationRate,
                elderly: safeNum(dong['고령화율']),
                ageDetail: dong['연령대별_추정흡연자'] || {},
            };
        });

    const estimatedArr = dongs.map(d => d.estimated);
    const scaleNormArr = minMaxNormalize(estimatedArr);

    return dongs.map((d, i) => {
        // 동별 흡연율은 자치구 평균으로 대체
        const guSmokingRate = safeNum(data.health_survey?.['현재흡연율']?.['전체']?.['전체_%'], seoulAvg);

        const partials = {
            smoking: partial_Smoking(guSmokingRate, seoulAvg),
            gap: partial_Gap(d.registrationRate),
            dropout: 0,
            failure: 50,
            scale: partial_Scale(scaleNormArr[i]),
        };
        const score = composeScore(partials);

        return {
            axis: 'dong',
            key: d.name,
            name: d.name,
            score,
            partials,
            metrics: {
                population: d.population,
                estimated: d.estimated,
                estimatedRegistered: d.estimatedRegistered,
                registrationRate: d.registrationRate,
                elderly: d.elderly,
                smokingRate: guSmokingRate,
                ageDetail: d.ageDetail,
            },
            lowN: false,
        };
    });
}

// ─────────────────────────────────────────────────────────────
// 서울시 모드: 자치구별 스코어링
// ─────────────────────────────────────────────────────────────
function computeDistrictScoresForSeoul(stdRates, seoulAvg) {
    if (!stdRates?.districts?.['현재흡연율']) return [];
    const districts = Object.entries(stdRates.districts['현재흡연율']);

    const rates = districts.map(([code, d]) => safeNum(d['전체']?.crude_rate));
    const scaleArr = minMaxNormalize(rates);

    return districts.map(([code, d], i) => {
        const stdRate = safeNum(d['전체']?.std_rate);
        const crudeRate = safeNum(d['전체']?.crude_rate);
        const n = safeNum(d['전체']?.n);

        const partials = {
            smoking: partial_Smoking(stdRate, seoulAvg),
            gap: 50,
            dropout: 0,
            failure: 50,
            scale: partial_Scale(scaleArr[i]),
        };
        const score = composeScore(partials);

        return {
            axis: 'district',
            key: code,
            name: d.name || code,
            score,
            partials,
            metrics: {
                stdRate, crudeRate, n,
            },
            lowN: n < 100,
        };
    });
}

// ═══════════════════════════════════════════════════════════════
// 메인 렌더 플로우
// ═══════════════════════════════════════════════════════════════
async function renderTab5Vulnerable() {
    try {
        const districtName = document.getElementById('districtSelect')?.value || '서울시';
        tab5State.district = districtName;

        // 데이터 로드
        const bundle = await loadTab5Data(districtName);
        tab5State.dataBundle = bundle;
        tab5State.seoulAvgSmoking = getSeoulAvgSmoking(bundle.stdRates);

        // 스코어링
        const scores = {
            age: computeAgeScores(bundle, tab5State.seoulAvgSmoking),
            job: computeJobScores(bundle, tab5State.seoulAvgSmoking),
            income: computeIncomeScores(bundle, tab5State.seoulAvgSmoking),
            dong: [],
        };

        if (districtName === '서울시') {
            // 서울시 선택 시: 동별 대신 자치구별 비교
            scores.dong = computeDistrictScoresForSeoul(bundle.stdRates, tab5State.seoulAvgSmoking);
        } else {
            scores.dong = computeDongScores(bundle, tab5State.seoulAvgSmoking);
        }

        tab5State.scores = scores;

        // [1] KPI 스트립
        renderKPIStrip(bundle, scores, districtName);

        // [2] TOP5 카드
        renderTop5Cards(scores);

        // [3] 차원별 차트
        renderDimensionChart(tab5State.dimension);

        // [3-1] 히트맵 (동별 탭일 때만 + 자치구 선택시)
        renderHeatmapIfNeeded();

        // [4] 인사이트
        renderInsights(bundle, scores, districtName);

    } catch (error) {
        console.error('Tab5 렌더링 실패:', error);
        const kpi = document.getElementById('tab5-kpi-strip');
        if (kpi) kpi.innerHTML = '<p class="text-red-500 col-span-5">데이터 로딩 실패: ' + error.message + '</p>';
    }
}

// ─────────────────────────────────────────────────────────────
// [1] KPI 스트립
// ─────────────────────────────────────────────────────────────
function renderKPIStrip(bundle, scores, districtName) {
    const { data } = bundle;
    const popData = data.population?.data || {};
    const guName = data.population?.gu_name;
    const guTotal = guName ? (popData[`${guName}_전체`] || {}) : {};

    // 1. 추정 흡연자
    const estimatedSmokers = safeNum(guTotal['추정흡연자_전체']);

    // 2. 총 등록자
    const totalRegistered = safeNum(data.registration?.['전체']?.['총계']);

    // 3. 등록률
    const registrationRate = estimatedSmokers > 0
        ? (totalRegistered / estimatedSmokers * 100)
        : 0;

    // 4. 6개월 성공률
    const successRate = safeNum(data.success_rate?.['전체']?.['6개월']?.['성공률']);

    // 5. 고위험 그룹 수 (점수 70 이상)
    const allGroups = [...scores.age, ...scores.job, ...scores.income, ...scores.dong];
    const highRiskCount = allGroups.filter(g => g.score >= 70 && !g.lowN).length;

    const cells = [
        {
            label: '추정 흡연자',
            value: fmt(estimatedSmokers),
            unit: '명',
            sub: districtName + ' 19세 이상',
        },
        {
            label: '총 등록자',
            value: fmt(totalRegistered),
            unit: '명',
            sub: '금연사업 등록 기준',
        },
        {
            label: '등록률',
            value: fmtPct(registrationRate, 1).replace('%', ''),
            unit: '%',
            sub: '추정 흡연자 대비',
        },
        {
            label: '6개월 성공률',
            value: fmtPct(successRate, 1).replace('%', ''),
            unit: '%',
            sub: '등록자 대비 6개월 유지',
        },
        {
            label: '고위험 그룹',
            value: fmt(highRiskCount),
            unit: '개',
            sub: '취약도 점수 70 이상',
        },
    ];

    const container = document.getElementById('tab5-kpi-strip');
    if (!container) return;
    container.innerHTML = cells.map(c => `
        <div class="kpi-strip__cell">
            <div class="kpi-strip__header">
                <div class="kpi-strip__label">${c.label}</div>
            </div>
            <div class="kpi-strip__body">
                <div class="kpi-strip__value">${c.value}<span class="kpi-strip__unit">${c.unit}</span></div>
                <div class="kpi-strip__sub">${c.sub}</div>
            </div>
        </div>
    `).join('');
}

// ─────────────────────────────────────────────────────────────
// [2] TOP5 카드
// ─────────────────────────────────────────────────────────────
function renderTop5Cards(scores) {
    // 모든 차원 통합 후 lowN 제외, 점수 내림차순
    const allGroups = [
        ...scores.age.map(g => ({ ...g, axisLabel: '연령대' })),
        ...scores.job.map(g => ({ ...g, axisLabel: '직업' })),
        ...scores.income.map(g => ({ ...g, axisLabel: '소득' })),
        ...scores.dong.map(g => ({ ...g, axisLabel: g.axis === 'district' ? '자치구' : '동' })),
    ]
    .filter(g => !g.lowN && g.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 5);

    const partialLabels = {
        smoking: '흡연율',
        gap: '미충족',
        dropout: '중도이탈',
        failure: '성공저조',
        scale: '규모',
    };

    const container = document.getElementById('tab5-top5-cards');
    if (!container) return;

    if (allGroups.length === 0) {
        container.innerHTML = '<p class="text-gray-500 col-span-5 text-center py-8">분석 가능한 그룹이 없습니다.</p>';
        return;
    }

    container.innerHTML = allGroups.map((g, idx) => {
        const lvlClass = `vuln-card--lvl${idx + 1}`;
        const partials = Object.entries(partialLabels).map(([k, label]) => {
            const v = g.partials[k] || 0;
            return `
                <div class="vuln-card__partial">
                    <span class="vuln-card__partial-label">${label}</span>
                    <div class="vuln-card__partial-bar"><div class="vuln-card__partial-fill" style="width:${clamp(v, 0, 100)}%"></div></div>
                    <span class="vuln-card__partial-value">${Math.round(v)}</span>
                </div>`;
        }).join('');

        // 메타 정보 (축별 차별화)
        let metaHtml = '';
        const m = g.metrics;
        if (g.axis === 'age') {
            metaHtml = `
                <strong>${fmt(m.registered)}</strong>명 등록 /
                추정 <strong>${fmt(m.estimated)}</strong>명
                (등록률 ${fmtPct(m.registrationRate, 1)})<br>
                흡연율 ${fmtPct(m.smokingRate)}, 중간종결 ${fmtPct(m.dropoutRate)}
            `;
        } else if (g.axis === 'job') {
            metaHtml = `
                <strong>${fmt(m.registered)}</strong>명 등록<br>
                흡연율 ${fmtPct(m.smokingRate)}
                ${m.n ? ` · N=${fmt(m.n)}` : ''}
            `;
        } else if (g.axis === 'income') {
            metaHtml = `
                흡연율 ${fmtPct(m.smokingRate)}
                ${m.n ? ` · N=${fmt(m.n)}` : ''}
            `;
        } else if (g.axis === 'dong') {
            metaHtml = `
                인구 <strong>${fmt(m.population)}</strong>명 /
                추정 <strong>${fmt(m.estimated)}</strong>명<br>
                등록 약 ${fmt(m.estimatedRegistered)}명 (${fmtPct(m.registrationRate, 1)})
            `;
        } else if (g.axis === 'district') {
            metaHtml = `
                표준화 흡연율 <strong>${fmtPct(m.stdRate)}</strong><br>
                조율 ${fmtPct(m.crudeRate)} · N=${fmt(m.n)}
            `;
        }

        return `
            <div class="vuln-card ${lvlClass}">
                <span class="vuln-card__rank">TOP ${idx + 1} · ${g.axisLabel}</span>
                <div class="vuln-card__title">${g.name}</div>
                <div class="vuln-card__score">
                    <span class="vuln-card__score-value">${Math.round(g.score)}</span>
                    <span class="vuln-card__score-unit">/ 100</span>
                </div>
                <div class="vuln-card__partials">${partials}</div>
                <div class="vuln-card__meta">${metaHtml}</div>
            </div>
        `;
    }).join('');
}

// ─────────────────────────────────────────────────────────────
// [3] 차원별 차트
// ─────────────────────────────────────────────────────────────
function switchDimension(dim) {
    tab5State.dimension = dim;
    document.querySelectorAll('.dim-tab').forEach(btn => {
        btn.classList.toggle('is-active', btn.dataset.dim === dim);
    });
    renderDimensionChart(dim);
    renderHeatmapIfNeeded();
}

function renderDimensionChart(dim) {
    const scores = tab5State.scores;
    if (!scores) return;
    const groups = scores[dim] || [];

    // 제목
    const titleMap = {
        age: '연령대별 취약도',
        job: '직업군별 취약도',
        income: '소득구간별 취약도',
        dong: tab5State.district === '서울시' ? '자치구별 취약도' : '행정동별 취약도',
    };
    const titleEl = document.getElementById('tab5-dim-title');
    if (titleEl) titleEl.textContent = titleMap[dim] || '차원별 취약도';

    destroyChart('chart-dimension');

    // 점수 내림차순
    const sorted = [...groups].sort((a, b) => b.score - a.score);
    // 동/자치구는 상위 15개만
    const display = (dim === 'dong') ? sorted.slice(0, 15) : sorted;

    if (display.length === 0) {
        return;
    }

    const labels = display.map(g => g.name + (g.lowN ? ' *' : ''));
    const scoreData = display.map(g => Math.round(g.score * 10) / 10);

    // 부분 점수별 색상
    const partialDatasets = [
        { key: 'smoking', label: '흡연율',   color: '#C0392B' },
        { key: 'gap',     label: '미충족',   color: '#E06C00' },
        { key: 'dropout', label: '중도이탈', color: '#B86000' },
        { key: 'failure', label: '성공저조', color: '#8A5A00' },
        { key: 'scale',   label: '규모',     color: '#1355C1' },
    ];

    // 가중 적용된 부분 점수 stacked
    const weightMap = WEIGHTS;
    const datasets = partialDatasets.map(pd => ({
        label: pd.label,
        data: display.map(g => Math.round((g.partials[pd.key] || 0) * weightMap[pd.key] * 10) / 10),
        backgroundColor: pd.color,
        borderWidth: 0,
        stack: 'total',
    }));

    const ctx = document.getElementById('chart-dimension');
    if (!ctx) return;

    chartInstances['chart-dimension'] = new Chart(ctx, {
        type: 'bar',
        data: { labels, datasets },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    align: 'end',
                    labels: { boxWidth: 12, font: { size: 11, weight: '600' }, padding: 12 },
                },
                datalabels: { display: false },
                tooltip: {
                    callbacks: {
                        title: (items) => {
                            const idx = items[0]?.dataIndex;
                            const g = display[idx];
                            if (!g) return '';
                            return g.name + ' (종합 ' + Math.round(g.score) + '점)';
                        },
                        label: (item) => {
                            const raw = item.raw;
                            return `${item.dataset.label}: ${raw}점 (기여도)`;
                        },
                        afterBody: (items) => {
                            const idx = items[0]?.dataIndex;
                            const g = display[idx];
                            if (!g) return '';
                            const lines = [];
                            const m = g.metrics;
                            if (g.axis === 'age') {
                                lines.push(`등록 ${fmt(m.registered)}명 / 추정 ${fmt(m.estimated)}명`);
                                lines.push(`등록률 ${fmtPct(m.registrationRate, 1)} · 흡연율 ${fmtPct(m.smokingRate)}`);
                            } else if (g.axis === 'job') {
                                lines.push(`등록 ${fmt(m.registered)}명 · 흡연율 ${fmtPct(m.smokingRate)}`);
                            } else if (g.axis === 'income') {
                                lines.push(`흡연율 ${fmtPct(m.smokingRate)} · N=${fmt(m.n)}`);
                            } else if (g.axis === 'dong') {
                                lines.push(`인구 ${fmt(m.population)}명 / 추정 ${fmt(m.estimated)}명`);
                                lines.push(`등록률(추정) ${fmtPct(m.registrationRate, 1)}`);
                            } else if (g.axis === 'district') {
                                lines.push(`표준화 흡연율 ${fmtPct(m.stdRate)} · N=${fmt(m.n)}`);
                            }
                            if (g.lowN) lines.push('※ 표본 부족 (n<30 또는 cv>30)');
                            return lines;
                        }
                    }
                }
            },
            layout: { padding: { top: 10, right: 30, left: 10, bottom: 10 } },
            scales: {
                x: {
                    beginAtZero: true,
                    max: 100,
                    stacked: true,
                    title: { display: true, text: '취약도 종합 점수 (0~100)', font: { size: 11 } },
                    grid: { color: 'rgba(0,0,0,0.06)' },
                    ticks: { font: { size: 11 } },
                },
                y: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { font: { size: 11, weight: '500' } },
                },
            },
        },
    });
}

// ─────────────────────────────────────────────────────────────
// [3-1] 히트맵 (동별 + 자치구 선택 시)
// ─────────────────────────────────────────────────────────────
function renderHeatmapIfNeeded() {
    const panel = document.getElementById('tab5-heatmap-panel');
    if (!panel) return;

    const showHeatmap = tab5State.dimension === 'dong' && tab5State.district !== '서울시';
    panel.classList.toggle('hidden', !showHeatmap);
    if (!showHeatmap) return;

    renderDongAgeHeatmap();
}

function renderDongAgeHeatmap() {
    const scores = tab5State.scores?.dong || [];
    if (scores.length === 0) return;

    // 상위 15개 동
    // 히트맵은 전체 동 표시 (합계 정합성 보장)
    const sorted = [...scores].sort((a, b) => b.score - a.score);

    // 최대값 계산 (정규화용)
    let maxVal = 0;
    sorted.forEach(d => {
        AGE_KEYS.forEach(ag => {
            const v = safeNum(d.metrics.ageDetail?.[ag]?.['추정흡연자_전체']);
            if (v > maxVal) maxVal = v;
        });
    });
    if (maxVal === 0) maxVal = 1;

    function getColor(v) {
        if (v === 0) return '#F0F2F7';
        const ratio = v / maxVal;
        if (ratio > 0.75) return '#C0392B';
        if (ratio > 0.55) return '#E06C00';
        if (ratio > 0.35) return '#F2A630';
        if (ratio > 0.15) return '#7BC06B';
        return '#C8E4C1';
    }

    let html = '<table class="w-full text-sm border-collapse">';
    html += '<thead><tr><th class="border p-2 font-bold sticky left-0 bg-white z-10 text-left">행정동</th>';
    AGE_KEYS.forEach(ag => html += `<th class="border p-2 text-center font-bold">${ag}</th>`);
    html += '<th class="border p-2 text-center font-bold" style="background:#F0F4FA">합계</th></tr></thead><tbody>';

    sorted.forEach(d => {
        html += `<tr><td class="border p-2 font-medium sticky left-0 bg-white z-10">${d.name}</td>`;
        let rowTotal = 0;
        AGE_KEYS.forEach(ag => {
            const v = safeNum(d.metrics.ageDetail?.[ag]?.['추정흡연자_전체']);
            rowTotal += v;
            const bg = getColor(v);
            const textColor = (v / maxVal) > 0.55 ? '#ffffff' : '#1A2642';
            html += `<td class="border p-2 text-center font-medium" style="background:${bg};color:${textColor}">${v > 0 ? fmt(v) : '-'}</td>`;
        });
        html += `<td class="border p-2 text-center font-bold" style="background:#EEF1F8">${fmt(rowTotal)}</td></tr>`;
    });
    html += '</tbody></table>';

    // 범례
    html += '<div class="mt-3 flex items-center gap-3 text-xs text-gray-600 flex-wrap">';
    html += '<span class="font-medium">추정 흡연자 수:</span>';
    [
        ['#C8E4C1', '매우 낮음'],
        ['#7BC06B', '낮음'],
        ['#F2A630', '중간'],
        ['#E06C00', '높음'],
        ['#C0392B', '매우 높음'],
    ].forEach(([color, label]) => {
        html += `<div class="flex items-center gap-1"><div style="width:16px;height:16px;background:${color};border-radius:2px"></div><span>${label}</span></div>`;
    });
    html += '</div>';

    document.getElementById('heatmap-container').innerHTML = html;
}

// ─────────────────────────────────────────────────────────────
// [4] 인사이트 자동 생성
// ─────────────────────────────────────────────────────────────
// 현실 기준 상수
// - 서울시 25개 자치구 연간 총 등록자 약 35,000명 → 구당 평균 약 1,400명
// - 현실적 증가 목표: 현재 대비 20~30% 증가
// - 구 단위 연간 수용 역량: 1,000~2,000명 수준
const AVG_DISTRICT_ANNUAL_REG = 1400;

/** 현실적 등록 증가 목표 계산 (현재 등록자 기반) */
function realisticTarget(currentReg, estimated) {
    // 현재 등록자의 25% 증가를 기본 목표로, 최소 50명 최대 500명 증가
    const increase = Math.max(50, Math.min(500, Math.round(currentReg * 0.25)));
    return { increase, target: currentReg + increase };
}

const INSIGHT_TEMPLATES = [
    // 1. 연령대 고흡연률
    {
        priority: 'urgent',
        match: ({ scores }) => {
            const target = scores.age.filter(g => !g.lowN && g.metrics.smokingRate != null)
                .sort((a, b) => b.metrics.smokingRate - a.metrics.smokingRate)[0];
            if (!target || target.metrics.smokingRate < 20) return null;
            return target;
        },
        render: (g, ctx) => {
            const rt = realisticTarget(g.metrics.registered, g.metrics.estimated);
            return {
                title: `${g.name} 흡연율 ${fmtPct(g.metrics.smokingRate)} — ${ctx.district} 최고`,
                body: `서울평균(${fmtPct(ctx.seoulAvg)}) 대비 ${g.metrics.smokingRate > ctx.seoulAvg ? '+' : ''}${(g.metrics.smokingRate - ctx.seoulAvg).toFixed(1)}%p 높음. 현재 등록 ${fmt(g.metrics.registered)}명 / 추정 흡연자 ${fmt(g.metrics.estimated)}명 (등록률 ${fmtPct(g.metrics.registrationRate, 1)}).`,
                action: `해당 연령층 대상 찾아가는 상담 배치. 연간 ${fmt(rt.increase)}명 추가 등록 목표 설정 권장 (현재 대비 25% 증가).`,
            };
        },
    },
    // 2. 저등록률 연령대
    {
        priority: 'urgent',
        match: ({ scores }) => {
            const candidates = scores.age.filter(g => g.metrics.estimated > 100 && g.metrics.registrationRate < 3);
            candidates.sort((a, b) => b.metrics.estimated - a.metrics.estimated);
            return candidates[0] || null;
        },
        render: (g, ctx) => {
            const rt = realisticTarget(g.metrics.registered, g.metrics.estimated);
            const totalReg = safeNum(ctx.bundle.data.registration?.['전체']?.['총계']);
            return {
                title: `${g.name} 등록률 ${fmtPct(g.metrics.registrationRate, 1)} — 사업 접근 미흡`,
                body: `추정 흡연자 ${fmt(g.metrics.estimated)}명 중 ${fmt(g.metrics.registered)}명만 등록. 해당 연령 금연클리닉 이용이 저조한 상황.`,
                action: `연간 ${fmt(rt.increase)}명 추가 등록 목표 (→ 총 ${fmt(rt.target)}명). 구 전체 등록 역량(${fmt(totalReg)}명/년) 내에서 해당 연령층 비중 확대 필요.`,
            };
        },
    },
    // 3. 중간종결률 높은 연령
    {
        priority: 'warn',
        match: ({ scores }) => {
            return scores.age.filter(g => g.metrics.registered > 50 && g.metrics.dropoutRate > 35)
                .sort((a, b) => b.metrics.dropoutRate - a.metrics.dropoutRate)[0] || null;
        },
        render: (g) => {
            const preventable = Math.round(g.metrics.dropouts * 0.2); // 이탈자의 20% 유지 가능 추정
            return {
                title: `${g.name} 중간종결률 ${fmtPct(g.metrics.dropoutRate)}`,
                body: `${fmt(g.metrics.registered)}명 등록자 중 ${fmt(g.metrics.dropouts)}명이 중간 이탈. 6개월 성공률은 ${fmtPct(g.metrics.successRate)}.`,
                action: `사후관리 강화로 이탈자 약 ${fmt(preventable)}명(20%) 추가 유지 가능. 4주 시점 전화상담·문자알림 집중 배치 권장.`,
            };
        },
    },
    // 4. 기능단순노무직 고흡연
    {
        priority: 'warn',
        match: ({ scores }) => {
            const g = scores.job.find(x => x.key === '기능단순노무직' && !x.lowN);
            if (!g || g.metrics.smokingRate == null || g.metrics.smokingRate < 20) return null;
            return g;
        },
        render: (g, ctx) => {
            const registered = g.metrics.registered || 0;
            return {
                title: `기능단순노무직 흡연율 ${fmtPct(g.metrics.smokingRate)}`,
                body: `직업군 중 최고 수준 (현재 등록 ${fmt(registered)}명). 건설·물류 등 현장 근로자가 주요 대상이나 사업장 접근이 어려운 그룹.`,
                action: `사업장 출장 상담(주 1~2회, 점심시간 활용), 인근 건설현장·물류센터 협약 추진 검토.`,
            };
        },
    },
    // 5. 저소득층 고흡연
    {
        priority: 'warn',
        match: ({ scores }) => {
            const low = scores.income.find(x => x.key === '100만미만' && !x.lowN);
            if (!low || low.metrics.smokingRate == null || low.metrics.smokingRate < 18) return null;
            return low;
        },
        render: (g) => ({
            title: `월소득 100만 미만 흡연율 ${fmtPct(g.metrics.smokingRate)}`,
            body: `저소득층 고흡연 경향 확인. 보건소 금연클리닉 무료 서비스 인지도가 낮을 가능성.`,
            action: `주민센터·복지관 연계 홍보, 보조제 무상 지원 안내 강화. 찾아가는 동주민센터 사업과 연계 가능.`,
        }),
    },
    // 6. TOP 취약 동
    {
        priority: 'urgent',
        match: ({ scores, district }) => {
            if (district === '서울시') return null;
            const top = [...scores.dong].sort((a, b) => b.score - a.score)[0];
            if (!top) return null;
            return top;
        },
        render: (g, ctx) => {
            const totalReg = safeNum(ctx.bundle.data.registration?.['전체']?.['총계']);
            const dongShare = g.metrics.population > 0
                ? Math.round(totalReg * g.metrics.population / safeNum(ctx.bundle.data.population?.data?.[`${ctx.bundle.data.population?.gu_name}_전체`]?.['총인구'], 1))
                : 0;
            return {
                title: `${g.name} 취약도 ${Math.round(g.score)}점 — 자치구 내 최우선`,
                body: `인구 ${fmt(g.metrics.population)}명, 추정 흡연자 ${fmt(g.metrics.estimated)}명, 등록(추정) 약 ${fmt(g.metrics.estimatedRegistered)}명 (${fmtPct(g.metrics.registrationRate, 1)}). 고령화율 ${fmtPct(g.metrics.elderly)}.`,
                action: `해당 동 주민센터·경로당 연계 월 2~3회 출장 상담 배치 권장.`,
            };
        },
    },
    // 7. 서울시 모드: 자치구 비교
    {
        priority: 'info',
        match: ({ scores, district }) => {
            if (district !== '서울시') return null;
            const top = [...scores.dong].sort((a, b) => b.score - a.score)[0];
            return top;
        },
        render: (g) => ({
            title: `${g.name} — 서울시 내 취약도 1위`,
            body: `연령표준화 흡연율 ${fmtPct(g.metrics.stdRate)} (서울 평균 대비 상위). 조율 ${fmtPct(g.metrics.crudeRate)}, 표본 N=${fmt(g.metrics.n)}.`,
            action: `해당 자치구 대상 맞춤형 사업 강화 및 우수사례 벤치마킹 필요.`,
        }),
    },
    // 8. 전반적 성공률 낮음
    {
        priority: 'warn',
        match: ({ bundle }) => {
            const sr = safeNum(bundle.data.success_rate?.['전체']?.['6개월']?.['성공률']);
            if (sr === 0 || sr >= 35) return null;
            const sr4w = safeNum(bundle.data.success_rate?.['전체']?.['4주']?.['성공률']);
            return { sr, sr4w };
        },
        render: ({ sr, sr4w }) => ({
            title: `전체 6개월 성공률 ${fmtPct(sr)} — 개선 필요`,
            body: `4주 성공률 ${fmtPct(sr4w)} → 6개월 ${fmtPct(sr)}로 ${(sr4w - sr).toFixed(1)}%p 하락. 초기 금연 유지자가 장기 이탈하는 구간 집중 관리 필요.`,
            action: `12주~6개월 구간 추적 상담 횟수 확대 (월 1회 → 격주). 보조제 재처방 적극 검토.`,
        }),
    },
    // 9. 보조제·행동요법 사용률
    {
        priority: 'info',
        match: ({ bundle }) => {
            const sup = safeNum(bundle.data.counseling?.['보조제사용률']);
            const beh = safeNum(bundle.data.counseling?.['행동요법사용률']);
            if (sup === 0 && beh === 0) return null;
            if (sup >= 60 && beh >= 60) return null;
            return { sup, beh };
        },
        render: ({ sup, beh }) => ({
            title: `보조제·행동요법 활용도 점검`,
            body: `보조제 사용률 ${fmtPct(sup)}, 행동요법 사용률 ${fmtPct(beh)}. 근거 기반 개입도구 활용 여지 있음.`,
            action: `상담사 대상 보조제 처방 교육 실시, 행동요법 매뉴얼 보급 및 프로토콜 표준화 권장.`,
        }),
    },
    // 10. 고등록률 (긍정 인사이트)
    {
        priority: 'info',
        match: ({ scores }) => {
            const best = scores.age.filter(g => g.metrics.registrationRate > 5)
                .sort((a, b) => b.metrics.registrationRate - a.metrics.registrationRate)[0];
            return best || null;
        },
        render: (g) => ({
            title: `${g.name} 등록률 ${fmtPct(g.metrics.registrationRate, 1)} — 우수 사례`,
            body: `해당 연령층의 금연클리닉 이용률이 상대적으로 높음. 접근 전략이 효과적으로 작동 중.`,
            action: `이 연령층의 홍보·접근 방식을 저등록률 그룹에 벤치마킹 적용 검토.`,
        }),
    },
];

function renderInsights(bundle, scores, district) {
    const ctx = {
        bundle,
        scores,
        district,
        seoulAvg: tab5State.seoulAvgSmoking,
    };

    const results = [];
    for (const tpl of INSIGHT_TEMPLATES) {
        try {
            const matched = tpl.match(ctx);
            if (matched) {
                const rendered = tpl.render(matched, ctx);
                results.push({ priority: tpl.priority, ...rendered });
            }
        } catch (e) {
            console.warn('Insight template error:', e);
        }
    }

    // 우선순위 정렬 (urgent > warn > info)
    const priOrder = { urgent: 0, warn: 1, info: 2 };
    results.sort((a, b) => (priOrder[a.priority] ?? 3) - (priOrder[b.priority] ?? 3));
    const top = results.slice(0, 7);

    const container = document.getElementById('tab5-insights');
    if (!container) return;

    if (top.length === 0) {
        container.innerHTML = '<p class="text-gray-500 text-center py-4">생성된 인사이트가 없습니다.</p>';
        return;
    }

    container.innerHTML = top.map((r, i) => `
        <div class="insight-item insight-item--${r.priority}">
            <div class="insight-item__num">${i + 1}</div>
            <div class="insight-item__body">
                <div class="insight-item__title">${r.title}</div>
                <div>${r.body}</div>
                <div class="insight-item__action">▸ ${r.action}</div>
            </div>
        </div>
    `).join('');
}

// ═══════════════════════════════════════════════════════════════
// Legacy compatibility stubs
// ═══════════════════════════════════════════════════════════════
function initializeTab5EmptyState() {
    // 새 Tab5는 항상 데이터가 있는 자치구를 로드하므로 empty state 불필요
}

function renderTab5Population() {
    // 인구 피라미드는 Tab0으로 이관, 여기서는 no-op
}

function renderPopulationPyramid() {
    // Legacy stub
}
