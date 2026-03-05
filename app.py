# -*- coding: utf-8 -*-
"""
금연사업 지역현황 분석 웹 대시보드
FastAPI Backend
"""

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.responses import HTMLResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
import pandas as pd
import os
import json
from pathlib import Path
from typing import Optional

from parsers import (
    parse_registration,
    parse_counseling,
    parse_success_rate,
    parse_health_survey,
    parse_population
)

app = FastAPI(title="금연사업 지역현황 분석 대시보드")

# CORS 설정
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.middleware("http")
async def add_cache_control_header(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
    response.headers["Pragma"] = "no-cache"
    response.headers["Expires"] = "0"
    return response

# 정적 파일 서빙 추가 (JS 모듈화)
if Path("js").exists():
    app.mount("/js", StaticFiles(directory="js"), name="js")

# 데이터 디렉토리 (자치구별 폴더 구조)
DATA_DIR = Path("data")
DATA_DIR.mkdir(exist_ok=True)

# 업로드 디렉토리 (임시)
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# 파일명 매핑
FILE_MAPPING = {
    "registration": "대상자등록현황.xlsx",
    "counseling": "상담현황.xlsx",
    "success_rate": "성공률현황.xlsx",
    "health_survey": "지역사회건강조사.xlsx",
    "population": "인구통계.csv"
}

# 자치구별 데이터 캐시
# 구조: {자치구명: {파일타입: 파싱된_데이터}}
district_data_cache = {}

# 단일 파일 업로드 및 레거시 헬스체크용 임시 저장소
data_store = {
    "registration": None,
    "counseling": None,
    "success_rate": None,
    "health_survey": None,
    "population": None
}

# 현재 선택된 자치구 (기본값)
current_district = None


@app.get("/", response_class=HTMLResponse)
async def read_root():
    """메인 페이지 제공"""
    html_path = Path("index.html")
    if html_path.exists():
        return html_path.read_text(encoding='utf-8')
    return """
    <html>
        <head><title>금연사업 대시보드</title></head>
        <body>
            <h1>index.html 파일이 없습니다</h1>
            <p>index.html을 동일 디렉토리에 생성해주세요.</p>
        </body>
    </html>
    """


@app.get("/updated_script.js", response_class=Response)
async def read_script():
    """JavaScript 파일 제공"""
    js_path = Path("updated_script.js")
    if js_path.exists():
        headers = {
            "Cache-Control": "no-cache, no-store, must-revalidate",
            "Pragma": "no-cache",
            "Expires": "0"
        }
        return Response(content=js_path.read_text(encoding='utf-8'), media_type="application/javascript", headers=headers)
    raise HTTPException(status_code=404, detail="Script not found")


@app.get("/api/districts")
async def get_districts():
    """사용 가능한 자치구 목록 반환"""
    try:
        districts = []

        # data 폴더 내 하위 폴더 목록 가져오기
        if DATA_DIR.exists():
            for item in DATA_DIR.iterdir():
                if item.is_dir():
                    # 필수 파일이 모두 있는지 확인
                    required_files = [
                        item / FILE_MAPPING["registration"],
                        item / FILE_MAPPING["health_survey"]
                    ]

                    # 최소 2개 필수 파일이 있는 경우만 포함
                    if all(f.exists() for f in required_files):
                        # 각 파일의 존재 여부 체크
                        file_status = {}
                        for key, filename in FILE_MAPPING.items():
                            file_status[key] = (item / filename).exists()

                        districts.append({
                            "name": item.name,
                            "path": str(item),
                            "files": file_status,
                            "complete": all(file_status.values())
                        })

        # 자치구명으로 정렬
        districts.sort(key=lambda x: x["name"])

        return JSONResponse({
            "districts": districts,
            "total": len(districts)
        })

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"자치구 목록 조회 실패: {str(e)}")


@app.get("/api/data/{district}")
async def load_district_data(district: str):
    """특정 자치구의 데이터 로드"""
    global current_district

    try:
        district_path = DATA_DIR / district

        if not district_path.exists() or not district_path.is_dir():
            raise HTTPException(status_code=404, detail=f"자치구 '{district}' 데이터를 찾을 수 없습니다")

        # 캐시 확인
        if district in district_data_cache:
            current_district = district
            return JSONResponse({
                "district": district,
                "data": district_data_cache[district],
                "cached": True
            })

        # 데이터 파싱
        data = {
            "registration": None,
            "counseling": None,
            "success_rate": None,
            "health_survey": None,
            "population": None
        }

        errors = []

        # 각 파일 파싱
        for key, filename in FILE_MAPPING.items():
            file_path = district_path / filename

            if file_path.exists():
                try:
                    if key == "registration":
                        data[key] = parse_registration(str(file_path))
                    elif key == "counseling":
                        data[key] = parse_counseling(str(file_path))
                    elif key == "success_rate":
                        data[key] = parse_success_rate(str(file_path))
                    elif key == "health_survey":
                        data[key] = parse_health_survey(str(file_path))
                    elif key == "population":
                        # 인구통계는 건강조사 데이터 필요
                        data[key] = parse_population(str(file_path), data.get("health_survey"))

                    print(f"[OK] {district}/{filename} 파싱 완료")

                except Exception as e:
                    error_msg = f"{filename} 파싱 실패: {str(e)}"
                    errors.append(error_msg)
                    print(f"[ERROR] {error_msg}")

        # 캐시에 저장
        district_data_cache[district] = data
        current_district = district

        return JSONResponse({
            "district": district,
            "data": data,
            "cached": False,
            "errors": errors if errors else None
        })

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"데이터 로드 실패: {str(e)}")


@app.post("/upload/registration")
async def upload_registration(file: UploadFile = File(...)):
    """대상자등록현황.xlsx 업로드"""
    try:
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)

        # 파싱 (경로 전달로 변경)
        data_store["registration"] = parse_registration(str(file_path))

        return JSONResponse({
            "status": "success",
            "message": f"등록현황 업로드 완료",
            "data": data_store["registration"]
        })

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"파싱 실패: {str(e)}")


@app.post("/upload/counseling")
async def upload_counseling(file: UploadFile = File(...)):
    """상담현황.xlsx 업로드"""
    try:
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)

        # 파싱 (경로 전달로 변경)
        data_store["counseling"] = parse_counseling(str(file_path))

        return JSONResponse({
            "status": "success",
            "message": f"상담현황 업로드 완료",
            "data": data_store["counseling"]
        })

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"파싱 실패: {str(e)}")


@app.post("/upload/success_rate")
async def upload_success_rate(file: UploadFile = File(...)):
    """성공률현황.xlsx 업로드"""
    try:
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)

        # 파싱 (경로 전달로 변경)
        data_store["success_rate"] = parse_success_rate(str(file_path))

        return JSONResponse({
            "status": "success",
            "message": f"성공률현황 업로드 완료",
            "data": data_store["success_rate"]
        })

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"파싱 실패: {str(e)}")


@app.post("/upload/health_survey")
async def upload_health_survey(file: UploadFile = File(...)):
    """지역사회건강조사.xlsx 업로드"""
    try:
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)

        # 파싱
        data_store["health_survey"] = parse_health_survey(str(file_path))

        return JSONResponse({
            "status": "success",
            "message": f"건강조사 업로드 완료 (8개 시트)",
            "data": data_store["health_survey"]
        })

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"파싱 실패: {str(e)}")


@app.post("/upload/population")
async def upload_population(file: UploadFile = File(...)):
    """행안부 인구통계.csv 업로드"""
    try:
        file_path = UPLOAD_DIR / file.filename
        with open(file_path, "wb") as buffer:
            content = await file.read()
            buffer.write(content)

        # 파싱 (지역사회건강조사 데이터 전달)
        data_store["population"] = parse_population(
            str(file_path),
            health_survey_data=data_store.get("health_survey")
        )

        return JSONResponse({
            "status": "success",
            "message": f"인구통계 업로드 완료 (연령대별 흡연율 적용)",
            "data": data_store["population"]
        })

    except Exception as e:
        raise HTTPException(status_code=400, detail=f"파싱 실패: {str(e)}")


@app.get("/api/data")
async def get_all_data():
    """전체 데이터 조회 - 현재 선택된 자치구 데이터 반환"""
    if not current_district or current_district not in district_data_cache:
        # 자치구가 선택되지 않은 경우 빈 데이터 반환
        return JSONResponse({
            "district": None,
            "registration": None,
            "counseling": None,
            "success_rate": None,
            "health_survey": None,
            "population": None
        })

    data = district_data_cache[current_district]
    return JSONResponse({
        "district": current_district,
        "registration": data.get("registration"),
        "counseling": data.get("counseling"),
        "success_rate": data.get("success_rate"),
        "health_survey": data.get("health_survey"),
        "population": data.get("population")
    })


@app.get("/api/analysis/vulnerable")
async def analyze_vulnerable():
    """취약군 분석 API - 강화 버전"""
    try:
        # 현재 선택된 자치구 데이터 사용 또는 업로드된 데이터 풀백
        if current_district and current_district in district_data_cache:
            data_source = district_data_cache[current_district]
        else:
            data_source = data_store

        if not data_source.get("health_survey") or not data_source.get("registration"):
            raise HTTPException(status_code=400, detail="건강조사 및 등록현황 데이터가 필요합니다")

        health = data_source["health_survey"]
        registration = data_source["registration"]
        population = data_source.get("population")
        success_rate = data_source.get("success_rate")

        vulnerable_groups = []
        has_population_data = False

        # 인구 데이터 추출
        pop_data = None
        gu_total = None
        if population and 'data' in population:
            pop_data = population['data']
            gu_name = population.get('gu_name', '')
            gu_total_key = f"{gu_name}_전체"
            gu_total = pop_data.get(gu_total_key, {})
            has_population_data = True

        # 연령대 매핑
        age_map = {
            '19-29세': '19-29세',
            '30-39세': '30-39세',
            '40-49세': '40-49세',
            '50-59세': '50-59세',
            '60-69세': '60-69세',
            '70이상': '70세이상'
        }

        # [분석1] 흡연율 높은데 등록 적은 그룹 (미충족 수요) - 정량적 근거 강화
        if "현재흡연율" in health:
            smoking = health["현재흡연율"]

            for hs_age, reg_age in age_map.items():
                if hs_age in smoking and '연령' in registration:
                    smoking_rate = smoking[hs_age].get('전체_%') or 0
                    reg_data = registration['연령'].get(reg_age, {})
                    reg_count = reg_data.get('총계', 0)

                    # 인구통계 기반 추정 흡연자 계산
                    estimated_smokers = 0
                    age_population = 0
                    registration_rate = 0
                    unmet_demand = 0
                    target_enrollment = 0

                    if gu_total and '연령대별_추정흡연자' in gu_total:
                        age_smoker_data = gu_total['연령대별_추정흡연자'].get(hs_age, {})
                        estimated_smokers = age_smoker_data.get('추정흡연자_전체', 0)
                        age_population = age_smoker_data.get('인구', 0)

                        if estimated_smokers > 0:
                            registration_rate = (reg_count / estimated_smokers * 100)
                            unmet_demand = estimated_smokers - reg_count
                            target_enrollment = int(estimated_smokers * 0.1)  # 10% 목표

                    # 성공률 데이터 추출
                    expected_success_rate = 45.0  # 기본값
                    if success_rate and hs_age in success_rate:
                        sr_data = success_rate[hs_age].get('6개월', {})
                        expected_success_rate = sr_data.get('성공률') or 45.0

                    # 취약군 판정 기준: 흡연율 15% 이상 AND (등록률 5% 미만 OR 등록자 30명 미만)
                    if smoking_rate > 15 and (registration_rate < 5 or reg_count < 30):
                        # 성공률 기반 개입 전략 차별화
                        if expected_success_rate >= 55:
                            strategy = f"{hs_age} 대상 표준 금연프로그램 운영 (성공률 높음: {expected_success_rate}%)"
                            intervention = "표준프로그램"
                        elif expected_success_rate >= 45:
                            strategy = f"{hs_age} 대상 금연상담 + 보조제 병행 권장 (성공률 중간: {expected_success_rate}%)"
                            intervention = "상담+보조제"
                        else:
                            strategy = f"{hs_age} 대상 집중 금연관리 + 보조제 + 행동요법 필수 (성공률 낮음: {expected_success_rate}%)"
                            intervention = "집중관리+보조제+행동요법"

                        vulnerable_groups.append({
                            "유형": "즉시개입",
                            "대상": f"{hs_age} 연령층",
                            "흡연율": round(smoking_rate, 1),
                            "등록자수": int(reg_count),
                            "추정흡연자": int(estimated_smokers),
                            "등록률": round(registration_rate, 1),
                            "미충족수요": int(unmet_demand),
                            "등록목표": target_enrollment,
                            "예상성공률": round(expected_success_rate, 1),
                            "개입전략": intervention,
                            "우선순위": "높음",
                            "긴급도점수": round((100 - registration_rate) + (smoking_rate * 2), 1),
                            "제언": strategy
                        })

            # 직업별 분석
            job_keywords = ['사무직', '판매서비스직', '기능단순노무직']
            for job_key in job_keywords:
                if job_key in smoking:
                    smoking_rate = smoking[job_key].get('전체_%') or 0
                    if smoking_rate and smoking_rate > 20:
                        vulnerable_groups.append({
                            "유형": "접근강화",
                            "대상": f"{job_key} 직업군",
                            "흡연율": round(smoking_rate, 1),
                            "등록자수": 0,
                            "추정흡연자": 0,
                            "등록률": 0,
                            "미충족수요": 0,
                            "등록목표": 0,
                            "예상성공률": 45.0,
                            "우선순위": "중간",
                            "긴급도점수": round(smoking_rate * 2, 1),
                            "제언": f"{job_key} 대상 사업장 방문 금연 프로그램 운영"
                        })

        # [분석2] 금연시도율 높은데 미등록 (잠재 수요)
        if "금연시도율" in health:
            attempt = health["금연시도율"]

            for hs_age, reg_age in age_map.items():
                if hs_age in attempt and '연령' in registration:
                    attempt_rate = attempt[hs_age].get('전체_%') or 0
                    reg_data = registration['연령'].get(reg_age, {})
                    reg_count = reg_data.get('총계', 0)

                    if attempt_rate and attempt_rate > 30:
                        estimated_smokers = 0
                        if gu_total and '연령대별_추정흡연자' in gu_total:
                            age_smoker_data = gu_total['연령대별_추정흡연자'].get(hs_age, {})
                            estimated_smokers = age_smoker_data.get('추정흡연자_전체', 0)

                        potential_enrollees = int(estimated_smokers * attempt_rate / 100) if estimated_smokers else 0

                        vulnerable_groups.append({
                            "유형": "접근강화",
                            "대상": f"{hs_age} (금연의지군)",
                            "금연시도율": round(attempt_rate, 1),
                            "등록자수": int(reg_count),
                            "추정흡연자": int(estimated_smokers),
                            "잠재등록가능": potential_enrollees,
                            "등록률": round((reg_count / estimated_smokers * 100), 1) if estimated_smokers else 0,
                            "예상성공률": 55.0,  # 의지군은 성공률 높음
                            "우선순위": "높음",
                            "긴급도점수": round(attempt_rate * 2, 1),
                            "제언": f"금연 의지 있는 {hs_age} 대상 집중 홍보 캠페인 (잠재 등록 {potential_enrollees}명)"
                        })

        # [분석3] 등록했으나 중간종결 많은 그룹 (유지관리)
        if "연령" in registration:
            for age_group, statuses in registration["연령"].items():
                dropout = statuses.get("중간종결", 0)
                total = statuses.get("총계", 1)
                dropout_rate = (dropout / total * 100) if total > 0 else 0

                if dropout_rate > 30:
                    vulnerable_groups.append({
                        "유형": "유지관리",
                        "대상": f"{age_group} 중간종결 위험군",
                        "중간종결률": round(dropout_rate, 1),
                        "중간종결수": int(dropout),
                        "등록자수": int(total),
                        "추정흡연자": 0,
                        "예상성공률": round(100 - dropout_rate, 1),
                        "우선순위": "중간",
                        "긴급도점수": round(dropout_rate, 1),
                        "제언": f"{age_group} 대상 전화/문자 사후관리 강화 및 동기부여 상담 ({int(dropout)}명 이탈 위험)"
                    })

        # 긴급도 점수로 정렬 (높은 순)
        vulnerable_groups.sort(key=lambda x: x.get("긴급도점수", 0), reverse=True)

        return JSONResponse({
            "vulnerable_groups": vulnerable_groups[:15],  # 상위 15개로 확대
            "total_count": len(vulnerable_groups),
            "has_population_data": population is not None,
            "has_success_data": success_rate is not None
        })

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"분석 실패: {str(e)}")


@app.get("/api/analysis/dong-ranking")
async def analyze_dong_ranking():
    """동별 취약군 순위 분석 API"""
    try:
        # 현재 선택된 자치구 데이터 사용 또는 업로드된 데이터 풀백
        if current_district and current_district in district_data_cache:
            data_source = district_data_cache[current_district]
        else:
            data_source = data_store

        if not data_source.get("population") or not data_source.get("registration"):
            raise HTTPException(status_code=400, detail="인구통계 및 등록현황 데이터가 필요합니다")

        population = data_source["population"]
        registration = data_source["registration"]

        if not population or 'data' not in population:
            raise HTTPException(status_code=400, detail="인구통계 데이터 형식 오류")

        pop_data = population['data']
        gu_name = population.get('gu_name', '')
        gu_total_key = f"{gu_name}_전체"

        dong_rankings = []

        # 동별 분석
        for dong_name, dong_pop in pop_data.items():
            if dong_name == gu_total_key:
                continue  # 구 전체는 제외

            # 동별 추정 흡연자 합계
            total_estimated_smokers = dong_pop.get('추정흡연자_전체', 0)

            # 등록 데이터는 전체 합산 (동별 데이터가 없으므로 비율로 추정)
            # 실제 시스템에서는 동별 등록 데이터를 가져와야 함
            # 여기서는 간단히 인구 비율로 추정
            gu_total = pop_data.get(gu_total_key, {})
            gu_population = gu_total.get('총인구', 1)
            dong_population = dong_pop.get('총인구', 0)

            if gu_population > 0 and '전체' in registration:
                total_registered = registration['전체'].get('총계', 0)
                estimated_registered = int(total_registered * dong_population / gu_population)
            else:
                estimated_registered = 0

            # 등록률 계산
            registration_rate = (estimated_registered / total_estimated_smokers * 100) if total_estimated_smokers > 0 else 0
            unmet_demand = total_estimated_smokers - estimated_registered
            target_enrollment = int(total_estimated_smokers * 0.1)  # 10% 목표

            # 취약도 점수 계산 (미충족 수요 + 등록률 역산)
            vulnerability_score = unmet_demand + (100 - registration_rate) * 10

            dong_rankings.append({
                "동명": dong_name,
                "총인구": dong_pop.get('총인구', 0),
                "추정흡연자": int(total_estimated_smokers),
                "추정등록자": estimated_registered,
                "등록률": round(registration_rate, 1),
                "미충족수요": int(unmet_demand),
                "등록목표": target_enrollment,
                "취약도점수": round(vulnerability_score, 1),
                "고령화율": dong_pop.get('고령화율', 0),
                "남성비율": dong_pop.get('남성비율', 0)
            })

        # 취약도 점수로 정렬 (높은 순)
        dong_rankings.sort(key=lambda x: x["취약도점수"], reverse=True)

        return JSONResponse({
            "gu_name": gu_name,
            "dong_rankings": dong_rankings,
            "total_dongs": len(dong_rankings)
        })

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"동별 순위 분석 실패: {str(e)}")


@app.get("/api/analysis/heatmap")
async def analyze_heatmap():
    """동별×연령대별 취약도 히트맵 데이터 API"""
    try:
        # 현재 선택된 자치구 데이터 사용 또는 업로드된 데이터 풀백
        if current_district and current_district in district_data_cache:
            data_source = district_data_cache[current_district]
        else:
            data_source = data_store

        if not data_source.get("population") or not data_source.get("health_survey"):
            raise HTTPException(status_code=400, detail="인구통계 및 건강조사 데이터가 필요합니다")

        population = data_source["population"]
        health = data_source["health_survey"]

        if not population or 'data' not in population:
            raise HTTPException(status_code=400, detail="인구통계 데이터 형식 오류")

        pop_data = population['data']
        gu_name = population.get('gu_name', '')
        gu_total_key = f"{gu_name}_전체"

        age_groups = ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상']
        heatmap_data = []

        # 동별 루프
        for dong_name, dong_pop in pop_data.items():
            if dong_name == gu_total_key:
                continue

            dong_row = {"동명": dong_name}

            # 연령대별 취약도 계산
            if '연령대별_추정흡연자' in dong_pop:
                age_smokers = dong_pop['연령대별_추정흡연자']

                for age in age_groups:
                    if age in age_smokers:
                        estimated = age_smokers[age].get('추정흡연자_전체', 0)
                        smoking_rate = age_smokers[age].get('적용흡연율_전체', 0)

                        # 취약도 점수: 추정 흡연자 수 + 흡연율 가중치
                        vulnerability = estimated + (smoking_rate * 10)
                        dong_row[age] = round(vulnerability, 1)
                    else:
                        dong_row[age] = 0
            else:
                for age in age_groups:
                    dong_row[age] = 0

            heatmap_data.append(dong_row)

        # 취약도 점수로 정렬 (전체 연령대 합계 기준)
        for row in heatmap_data:
            row['총취약도'] = sum(row.get(age, 0) for age in age_groups)

        heatmap_data.sort(key=lambda x: x['총취약도'], reverse=True)

        return JSONResponse({
            "gu_name": gu_name,
            "age_groups": age_groups,
            "heatmap_data": heatmap_data[:15],  # 상위 15개 동만
            "total_dongs": len(heatmap_data)
        })

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"히트맵 분석 실패: {str(e)}")


@app.get("/health")
async def health_check():
    """헬스체크"""
    return {"status": "healthy", "data_loaded": {k: v is not None for k, v in data_store.items()}}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
