// 파일 업로드
async function uploadFile(type, file) {
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    const statusEl = document.getElementById('status-' + type);

    statusEl.innerHTML = '<span class="animate-pulse text-blue-500 font-bold">업로드 및 파싱 중...</span>';

    try {
        const response = await fetch('/upload/' + type, {
            method: 'POST',
            body: formData
        });
        const result = await response.json();

        if (response.ok) {
            statusEl.innerHTML = '<span class="text-green-500 font-bold">업로드 완료</span>';
            globalData[type] = result.data;
            if (typeof showToast === 'function') {
                showToast(result.message || '업로드 성공', 'success');
            }
            renderDashboard();
        } else {
            throw new Error(result.detail || '업로드 실패');
        }
    } catch (error) {
        statusEl.innerHTML = '<span class="text-red-500 font-bold">업로드 실패</span>';
        if (typeof showToast === 'function') {
            showToast(error.message, 'error');
        }
    }
}

// === 자치구 관리 함수 ===
async function loadDistrictList() {
    try {
        const response = await fetch('/api/districts');
        const result = await response.json();

        const select = document.getElementById('districtSelect');
        const statusDiv = document.getElementById('districtStatus');

        if (!result.districts || result.districts.length === 0) {
            statusDiv.textContent = '사용 가능한 자치구가 없습니다';
            statusDiv.classList.add('text-red-500');
            return;
        }

        // 드롭다운에 자치구 추가
        result.districts.forEach(district => {
            const option = document.createElement('option');
            option.value = district.name;
            option.textContent = district.name;

            // 완전한 데이터가 있는 경우 표시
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

// 서울시 전체 데이터 로드 (초기화면 기본값)
async function loadSeoulData() {
    const statusDiv = document.getElementById('districtStatus');
    try {
        if (statusDiv) {
            statusDiv.textContent = '서울시 데이터 로드 중...';
            statusDiv.className = '';
        }
        const response = await fetch('/api/data/서울시');
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const result = await response.json();

        if (result.data) {
            globalData.registration  = result.data.registration;
            globalData.counseling    = result.data.counseling;
            globalData.success_rate  = result.data.success_rate;
            globalData.health_survey = result.data.health_survey;
            globalData.population    = result.data.population;
        }

        if (statusDiv) {
            statusDiv.textContent = `${result.total || 25}개 자치구`;
            statusDiv.classList.add('text-green-600');
        }
        renderDashboard();
    } catch (error) {
        console.error('서울시 데이터 로드 실패:', error);
    }
}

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

        // 선택된 자치구 데이터 로드
        const response = await fetch(`/api/data/${districtName}`);

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const result = await response.json();

        // globalData 업데이트
        if (result.data) {
            globalData.registration = result.data.registration;
            globalData.counseling = result.data.counseling;
            globalData.success_rate = result.data.success_rate;
            globalData.health_survey = result.data.health_survey;
            globalData.population = result.data.population;
            console.log('globalData 업데이트 완료:', globalData);
        }

        statusDiv.textContent = `${districtName} 로드 완료`;
        statusDiv.classList.remove('text-blue-500', 'text-red-500');
        statusDiv.classList.add('text-green-600');

        // 모든 탭 새로고침 (데이터 미리 렌더링)
        console.log('모든 탭 렌더링 시작...');
        if (typeof renderTab0 === 'function') renderTab0();
        renderTab1();
        renderTab2();
        renderTab3();
        renderTab4();
        // Tab5는 두 개의 함수로 구성
        if (result.data.population) renderTab5Population();
        // renderTab5Vulnerable()은 자체적으로 API 호출하므로 항상 실행
        renderTab5Vulnerable();
        console.log('모든 탭 렌더링 완료');

        console.log('자치구 데이터 로드 완료:', districtName);

    } catch (error) {
        console.error('자치구 데이터 로드 실패:', error);
        statusDiv.textContent = '로드 실패';
        statusDiv.classList.remove('text-blue-500', 'text-green-600');
        statusDiv.classList.add('text-red-500');
        alert(`${districtName} 데이터 로드에 실패했습니다: ${error.message}`);
    }
}

function refreshCurrentTab(tabNumber) {
    // 각 탭별로 데이터 새로고침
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
            // renderTab5Vulnerable()은 자체적으로 API 호출하므로 항상 실행
            renderTab5Vulnerable();
            break;
    }
}