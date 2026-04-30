// ═══════════════════════════════════════════════════════════════
// 정적 JSON 기반 API 레이어
// 기존 FastAPI 서버 대신 사전계산된 JSON 파일을 직접 fetch
// ═══════════════════════════════════════════════════════════════

const STATIC_BASE = 'static';

// JSON 캐시 (같은 파일 중복 로드 방지)
const _jsonCache = {};

async function fetchJSON(path) {
    if (_jsonCache[path]) return _jsonCache[path];
    const cacheBust = path + (path.includes('?') ? '&' : '?') + '_t=' + Date.now();
    const resp = await fetch(cacheBust);
    if (!resp.ok) throw new Error(`HTTP ${resp.status}: ${path}`);
    const data = await resp.json();
    _jsonCache[path] = data;
    return data;
}

// ─── 자치구 목록 로드 ───
async function loadDistrictList() {
    try {
        const result = await fetchJSON(`${STATIC_BASE}/districts.json`);
        const select = document.getElementById('districtSelect');
        const statusDiv = document.getElementById('districtStatus');

        if (!result.districts || result.districts.length === 0) {
            statusDiv.textContent = '사용 가능한 자치구가 없습니다';
            statusDiv.classList.add('text-red-500');
            return;
        }

        result.districts.forEach(district => {
            const option = document.createElement('option');
            option.value = district.name;
            option.textContent = district.name;

            if (district.complete) {
                option.textContent += ' (선택됨)';
            } else {
                option.textContent += ' (일부 데이터 누락)';
                option.classList.add('text-gray-400');
            }
            select.appendChild(option);
        });

        statusDiv.textContent = `${result.total}개 자치구`;
        statusDiv.classList.add('text-green-600');

    } catch (error) {
        console.error('자치구 목록 로드 실패:', error);
        document.getElementById('districtStatus').textContent = '로드 실패';
        document.getElementById('districtStatus').classList.add('text-red-500');
    }
}

// ─── 서울시 전체 데이터 로드 (초기화면 기본값) ───
async function loadSeoulData() {
    const statusDiv = document.getElementById('districtStatus');
    try {
        if (statusDiv) {
            statusDiv.textContent = '서울시 데이터 로드 중...';
            statusDiv.className = '';
        }

        const data = await fetchJSON(`${STATIC_BASE}/data/서울시.json`);

        if (data) {
            globalData.registration  = data.registration;
            globalData.counseling    = data.counseling;
            globalData.success_rate  = data.success_rate;
            globalData.health_survey = data.health_survey;
            globalData.population    = data.population;
        }

        if (statusDiv) {
            statusDiv.textContent = `25개 자치구`;
            statusDiv.classList.add('text-green-600');
        }
        renderDashboard();
    } catch (error) {
        console.error('서울시 데이터 로드 실패:', error);
    }
}

// ─── 자치구 변경 핸들러 ───
async function handleDistrictChange() {
    const select = document.getElementById('districtSelect');
    const districtName = select.value;
    const statusDiv = document.getElementById('districtStatus');

    // 선택 해제 시 → 서울시 전체 데이터로 복귀
    if (!districtName) {
        await loadSeoulData();
        return;
    }

    try {
        statusDiv.textContent = '데이터 로드 중...';
        statusDiv.classList.remove('text-red-500', 'text-green-600');
        statusDiv.classList.add('text-blue-500');

        // 정적 JSON 로드
        const data = await fetchJSON(`${STATIC_BASE}/data/${districtName}.json`);

        // globalData 업데이트
        if (data) {
            globalData.registration  = data.registration;
            globalData.counseling    = data.counseling;
            globalData.success_rate  = data.success_rate;
            globalData.health_survey = data.health_survey;
            globalData.population    = data.population;
            console.log('globalData 업데이트 완료:', globalData);
        }

        statusDiv.textContent = `${districtName} 로드 완료`;
        statusDiv.classList.remove('text-blue-500', 'text-red-500');
        statusDiv.classList.add('text-green-600');

        // 모든 탭 새로고침
        console.log('모든 탭 렌더링 시작...');
        if (typeof renderTab0 === 'function') renderTab0();
        renderTab1();
        renderTab2();
        renderTab3();
        renderTab4();
        if (data.population) renderTab5Population();
        renderTab5Vulnerable();
        console.log('모든 탭 렌더링 완료');

    } catch (error) {
        console.error('자치구 데이터 로드 실패:', error);
        statusDiv.textContent = '로드 실패';
        statusDiv.classList.remove('text-blue-500', 'text-green-600');
        statusDiv.classList.add('text-red-500');
        alert(`${districtName} 데이터 로드에 실패했습니다: ${error.message}`);
    }
}

function refreshCurrentTab(tabNumber) {
    switch (tabNumber) {
        case '0':
            if (typeof renderTab0 === 'function') renderTab0();
            break;
        case '1':
            renderTab1();
            break;
        case '2':
            renderTab2();
            break;
        case '3':
            renderTab3();
            break;
        case '4':
            renderTab4();
            break;
        case '5':
            if (globalData.population) renderTab5Population();
            renderTab5Vulnerable();
            break;
    }
}
