// 탭 전환
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
    document.getElementById(tabId).classList.remove('hidden');
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.remove('tab-active');
        btn.style.backgroundColor = '';
    });
    // tabId에 해당하는 .tab-btn을 직접 찾아 활성화
    // (event.currentTarget 사용 시 CI 버튼 등 비탭 요소에 tab-active가 붙는 버그 방지)
    const matchingBtn = document.querySelector(`.tab-btn[onclick="switchTab('${tabId}')"]`);
    if (matchingBtn) matchingBtn.classList.add('tab-active');

    // tab4 전환 시 분석 자동 실행 (SAS 데이터 로드 완료 후)
    if (tabId === 'tab4' && typeof renderTab4 === 'function') {
        renderTab4();
    }

    // 차트 리사이즈 (탭 전환 후 100ms 대기)
    setTimeout(() => {
        Object.values(chartInstances).forEach(chart => {
            if (chart && chart.resize) {
                chart.resize();
            }
        });
    }, 100);
}

// 토스트 알림 표시
function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icon = type === 'success' ? '✅ ' : '❌ ';
    toast.innerHTML = `
        <div class="flex items-center gap-2 text-sm">
            <span>${icon}</span>
            <span>${message}</span>
        </div>
        <button onclick="this.parentElement.style.animation='fadeOut 0.3s ease forwards'; setTimeout(() => this.parentElement.remove(), 300)" class="text-white hover:text-gray-200 ml-4 font-bold">✕</button>
    `;

    container.appendChild(toast);

    // 3.5초 후 자동 삭제
    setTimeout(() => {
        toast.style.animation = 'fadeOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
    }, 3500);
}

// 대시보드 렌더링
function renderDashboard() {
    if (typeof renderTab0 === 'function') renderTab0();
    if (globalData.registration) renderTab1();
    if (globalData.counseling) renderTab2();
    if (globalData.success_rate) renderTab3();
    // tab4는 SAS 원데이터 API를 사용하며, 탭 전환 시 자동 호출됨 (switchTab에서 처리)
    if (globalData.population) renderTab5Population();
    if (globalData.health_survey && globalData.registration) {
        renderTab5Vulnerable();
    } else {
        // 데이터가 없을 때 초기 메시지 표시
        if (typeof initializeTab5EmptyState === 'function') {
            initializeTab5EmptyState();
        }
    }
}