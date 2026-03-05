document.addEventListener('DOMContentLoaded', async function () {
    // 자치구 목록 로드
    await loadDistrictList();

    // 초기 활성 탭 설정
    switchTab('tab0');

    // 서울시 전체 데이터를 초기화면에 자동 로드
    await loadSeoulData();
});