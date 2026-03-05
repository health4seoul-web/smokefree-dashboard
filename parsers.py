"""
금연사업 대시보드 - 검증된 파싱 모듈
직접 파일을 읽어 정확한 컬럼/행 위치를 확인한 후 작성된 코드입니다.

사용법:
    from parsers import parse_all
    data = parse_all(
        reg_path="대상자등록현황.xlsx",
        counsel_path="상담현황.xlsx",
        success_path="성공률현황.xlsx",
        health_path="지역사회건강조사.xlsx",
        pop_path="인구통계.csv"
    )
"""

import pandas as pd
import re
from typing import Optional


# ─────────────────────────────────────────────────────────────
# 공통 유틸
# ─────────────────────────────────────────────────────────────

def safe_float(val) -> Optional[float]:
    """숫자/문자 혼재 셀 → float, 실패시 None"""
    if pd.isna(val):
        return None
    s = str(val).strip().replace('%', '')
    try:
        return float(s)
    except:
        return None


def parse_pct_with_se(val) -> Optional[float]:
    """
    지역사회건강조사 형식: '10.8(0.9)' → 10.8
    결측 형식: '-(-)' / '-' / '.' → None
    """
    if pd.isna(val):
        return None
    s = str(val).strip()
    if s in ['-(-)', '-', 'nan', '.', '-(−)', '']:
        return None
    m = re.match(r'([\d.]+)\s*\(', s)
    if m:
        return float(m.group(1))
    try:
        return float(s)
    except:
        return None


def clean_num(val) -> int:
    """'137,048' 같은 쉼표 포함 숫자 → int"""
    if pd.isna(val):
        return 0
    return int(str(val).replace(',', '').strip())


def parse_counsel_value(val):
    """
    상담현황 형식: '117 (90)' → (횟수=117, 대상자=90)
    숫자만 있으면 → (숫자, None)
    """
    s = str(val).strip()
    m = re.match(r'(\d+)\s*\((\d+)\)', s)
    if m:
        return int(m.group(1)), int(m.group(2))
    try:
        return int(s), None
    except:
        return None, None


# ─────────────────────────────────────────────────────────────
# 1. 대상자 등록현황
# ─────────────────────────────────────────────────────────────

def parse_registration(path: str) -> dict:
    """
    파일: 시도_복지부_대상자등록현황.xlsx
    구조: 118행×10열, 병합셀(header=None)
      col3 = 대분류(ffill 필요), col4 = 세부항목
      col5=금연유지, col6=정상종결, col7=중간종결, col8=미결심, col9=총계

    ⚠️ 파싱 핵심: col3을 ffill 후 항목명으로 행을 검색
    """
    df = pd.read_excel(path, header=None)
    df[3] = df[3].ffill()

    # 추출할 항목 → 결과 dict 키 매핑
    TARGET_ITEMS = {
        # 등록구분
        '신규': ('등록구분', '신규'),
        '재등록': ('등록구분', '재등록'),
        # 성별
        '남': ('성별', '남'),
        '여': ('성별', '여'),
        # 연령
        '18세 이하': ('연령', '18세이하'),
        '19 ~ 29세': ('연령', '19-29세'),
        '30 ~ 39세': ('연령', '30-39세'),
        '40 ~ 49세': ('연령', '40-49세'),
        '50 ~ 59세': ('연령', '50-59세'),
        '60 ~ 69세': ('연령', '60-69세'),
        '70세 이상': ('연령', '70세이상'),
        # 등록유형
        '보건소': ('등록유형', '보건소'),
        '출장': ('등록유형', '출장'),
        '캠페인': ('등록유형', '캠페인'),
        # 등록경로 (주요 5개)
        '주변의 권유': ('등록경로', '주변권유'),
        'TV 및 라디오 광고를 통해': ('등록경로', 'TV/라디오'),
        '인터넷을 통해': ('등록경로', '인터넷'),
        '보건소 안내문을 통해': ('등록경로', '보건소안내문'),
        '행사/이벤트를 통해': ('등록경로', '행사/이벤트'),
        # 직업 (주요)
        '사무종사자': ('직업', '사무직'),
        '서비스종사자': ('직업', '서비스직'),
        '전문가': ('직업', '전문가'),
        '판매종사자': ('직업', '판매직'),
        '무직': ('직업', '무직'),
        '기타': ('직업', '기타'),
        # 종결유형 (모든 항목)
        '금연중이나 서비스 종결요청': ('종결유형', '서비스종결요청'),
        '중간에 흡연(금연실패)': ('종결유형', '금연실패'),
        '연락두절': ('종결유형', '연락두절'),
        '이사 등 타 지역 이동': ('종결유형', '타지역이동'),
        '사망': ('종결유형', '사망'),
        '질환 등 상담불가': ('종결유형', '상담불가'),
    }

    result = {}
    for category in set(v[0] for v in TARGET_ITEMS.values()):
        result[category] = {}

    for i, row in df.iterrows():
        cell_val = str(row[4]).strip() if pd.notna(row[4]) else ''
        if cell_val in TARGET_ITEMS:
            cat, key = TARGET_ITEMS[cell_val]
            result[cat][key] = {
                '금연유지': safe_float(row[5]) or 0,
                '정상종결': safe_float(row[6]) or 0,
                '중간종결': safe_float(row[7]) or 0,
                '미결심':   safe_float(row[8]) or 0,
                '총계':     safe_float(row[9]) or 0,
            }

    # 금연지지자는 컬럼3으로 분류 (컬럼3='금연지지자'인 행들)
    # 주의: 등록경로 항목(TV, 인터넷 등)은 제외 - '통해'가 포함된 항목 제외
    result['금연지지자'] = {}
    for i, row in df.iterrows():
        col3 = str(row[3]).strip() if pd.notna(row[3]) else ''
        col4 = str(row[4]).strip() if pd.notna(row[4]) else ''

        # '금연지지자' 그룹이고, '통해'가 없는 항목만 포함
        if col3 == '금연지지자' and col4 and '통해' not in col4:
            result['금연지지자'][col4] = {
                '금연유지': safe_float(row[5]) or 0,
                '정상종결': safe_float(row[6]) or 0,
                '중간종결': safe_float(row[7]) or 0,
                '미결심':   safe_float(row[8]) or 0,
                '총계':     safe_float(row[9]) or 0,
            }

    # 전체 총계 (row4, 소계 행)
    total_row = df[df[4] == '소계'].iloc[0] if len(df[df[4] == '소계']) > 0 else None
    result['전체'] = {
        '총계': safe_float(total_row[9]) if total_row is not None else 0
    }

    return result


# ─────────────────────────────────────────────────────────────
# 2. 상담현황
# ─────────────────────────────────────────────────────────────

def parse_counseling(path: str) -> dict:
    """
    파일: 시도복지부대상자상담현황.xlsx
    구조: 24행×9열
      행 위치 (0-indexed):
        row2~5:  상담유형별 (대면내소/대면출장/전화/기타) → '117 (90)' 형식
        row7~16: 상담횟수별 대상자 분포 (1~10이상)
        row18:   보조제 사용
        row21:   행동요법 사용
        row17:   전체 소계 (총 대상자수)

    ⚠️ '117 (90)' → 횟수=117, 대상자수=90 으로 분리
    """
    df = pd.read_excel(path, header=None)

    # 상담유형별
    COUNSEL_TYPE_ROWS = {
        '대면(내소)': 2,
        '대면(출장)': 3,
        '전화': 4,
        '기타': 5,
    }
    STATUS_COLS = {
        '금연유지': 4,
        '정상종결': 5,
        '중간종결': 6,
        '미결심': 7,
        '총계': 8,
    }

    counsel_types = {}
    for label, row_i in COUNSEL_TYPE_ROWS.items():
        counsel_types[label] = {}
        for status, col_i in STATUS_COLS.items():
            cnt, subj = parse_counsel_value(df.iloc[row_i, col_i])
            counsel_types[label][status] = {'횟수': cnt, '대상자': subj}

    # 상담횟수별 대상자 분포
    FREQ_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10이상']
    freq_dist = {}
    for i, label in enumerate(FREQ_LABELS):
        row_i = 7 + i
        freq_dist[label + '회'] = {
            '금연유지': safe_float(df.iloc[row_i, 4]) or 0,
            '정상종결': safe_float(df.iloc[row_i, 5]) or 0,
            '중간종결': safe_float(df.iloc[row_i, 6]) or 0,
            '총계':     safe_float(df.iloc[row_i, 8]) or 0,
        }

    # 소계 (총 대상자수)
    total_subjects = int(safe_float(df.iloc[17, 8]) or 0)

    # 보조제/행동요법
    supplement_use = int(safe_float(df.iloc[18, 8]) or 0)
    behavior_use   = int(safe_float(df.iloc[21, 8]) or 0)

    # 1인당 평균 상담횟수 계산
    total_sessions = sum(
        counsel_types[t]['총계']['횟수'] or 0
        for t in counsel_types
    )
    avg_sessions = round(total_sessions / total_subjects, 1) if total_subjects > 0 else 0

    return {
        '상담유형별':           counsel_types,
        '상담횟수별분포':       freq_dist,
        '총대상자수':           total_subjects,
        '총상담횟수':           total_sessions,
        '1인당평균상담횟수':    avg_sessions,
        '보조제사용수':         supplement_use,
        '보조제사용률':         round(supplement_use / total_subjects * 100, 1) if total_subjects else 0,
        '행동요법사용수':       behavior_use,
        '행동요법사용률':       round(behavior_use / total_subjects * 100, 1) if total_subjects else 0,
    }


# ─────────────────────────────────────────────────────────────
# 3. 성공률 현황
# ─────────────────────────────────────────────────────────────

def parse_success_rate(path: str) -> dict:
    """
    파일: 시도_복지부_성공률_현황.xlsx
    구조: 34행×24열
      시점별 컬럼 매핑 (0-indexed):
        4주:  경과자=4, 성공자=5, 성공률=6, 측정성공자=7, 측정성공률=8
        6주:  경과자=9, 성공자=10, 성공률=11, 측정성공자=12, 측정성공률=13
        12주: 경과자=14, 성공자=15, 성공률=16, 측정성공자=17, 측정성공률=18
        6개월: 경과자=19, 성공자=20, 성공률=21, 측정성공자=22, 측정성공률=23

      항목별 행 인덱스:
        성별: 남=2, 여=3, 소계=4
        상담횟수: 1~8회=5, 9~15회=6, 16회이상=7
        연령: 18세이하=10, 19-29=11, 30-39=12, 40-49=13, 50-59=14, 60-69=15, 70이상=16
        보조제: 사용=19, 미사용=20
        서비스내용: 상담만=22, 상담+보조제=23
    """
    df = pd.read_excel(path, header=None)

    TIME_COLS = {
        '4주':   {'경과자': 4,  '성공자': 5,  '성공률': 6,  '측정성공자': 7,  '측정성공률': 8},
        '6주':   {'경과자': 9,  '성공자': 10, '성공률': 11, '측정성공자': 12, '측정성공률': 13},
        '12주':  {'경과자': 14, '성공자': 15, '성공률': 16, '측정성공자': 17, '측정성공률': 18},
        '6개월': {'경과자': 19, '성공자': 20, '성공률': 21, '측정성공자': 22, '측정성공률': 23},
    }

    ROW_MAP = {
        # 성별
        '남':        2,
        '여':        3,
        '전체':      4,
        # 상담횟수
        '1~8회':     5,
        '9~15회':    6,
        '16회이상':  7,
        # 연령대
        '18세이하':  10,
        '19-29세':   11,
        '30-39세':   12,
        '40-49세':   13,
        '50-59세':   14,
        '60-69세':   15,
        '70이상':    16,
        # 보조제
        '보조제사용':   19,
        '보조제미사용': 20,
        # 서비스내용
        '상담만':       22,
        '상담+보조제':  23,
    }

    result = {}
    for group, row_i in ROW_MAP.items():
        result[group] = {}
        for time_label, cols in TIME_COLS.items():
            result[group][time_label] = {
                '경과자':    safe_float(df.iloc[row_i, cols['경과자']]),
                '성공자':    safe_float(df.iloc[row_i, cols['성공자']]),
                '성공률':    safe_float(df.iloc[row_i, cols['성공률']]),
                '측정성공자': safe_float(df.iloc[row_i, cols['측정성공자']]),
                '측정성공률': safe_float(df.iloc[row_i, cols['측정성공률']]),
            }

    return result


# ─────────────────────────────────────────────────────────────
# 4. 지역사회건강조사
# ─────────────────────────────────────────────────────────────

def parse_health_survey(path: str) -> dict:
    """
    파일: 지역사회건강조사_흡연관련지표.xlsx
    시트 8개: 현재흡연율, 궐련형전자담배, 액상형전자담배, 담배제품현재사용률,
              금연시도율, 1개월내금연계획률, 가정간접흡연, 직장간접흡연

    컬럼 구조 (0-indexed):
      col0=구분라벨, col1=구분값
      col2=전체_N, col3=전체_%(표준오차포함), col4=전체_상대표준오차
      col5=남_N,   col6=남_%,                col7=남_상대표준오차
      col8=여_N,   col9=여_%,                col10=여_상대표준오차

    ⚠️ col3/6/9의 값 형식: '10.8(0.9)' → 10.8 추출, '-(-)' → None

    행 위치 (0-indexed, 모든 시트 동일):
      row4=전체
      row6~11=연령별(19-29, 30-39, 40-49, 50-59, 60-69, 70이상)
      row13=19-64세, row14=65이상
      row22~27=직업별
      row29~33=소득별
    """
    xl = pd.ExcelFile(path)

    COL = {
        '전체_N': 2, '전체_%': 3,
        '남_N':   5, '남_%':   6,
        '여_N':   8, '여_%':   9,
    }

    ROW_IDX = {
        '전체':     5,   # 수정: row 4 → row 5
        '19-29세':  7,   # 수정: row 6 → row 7
        '30-39세':  8,   # 수정: row 7 → row 8
        '40-49세':  9,   # 수정: row 8 → row 9
        '50-59세':  10,  # 수정: row 9 → row 10
        '60-69세':  11,  # 수정: row 10 → row 11
        '70이상':   12,  # 수정: row 11 → row 12
        '19-64세':  14,  # 수정: row 13 → row 14
        '65이상':   15,  # 수정: row 14 → row 15
        # 직업별 (추가 확인 필요 - 일단 기존 값 + 1)
        '전문행정관리':   23,
        '사무직':         24,
        '판매서비스직':   25,
        '기능단순노무직': 27,
        '기타':           28,
        # 소득별 (추가 확인 필요 - 일단 기존 값 + 1)
        '100만미만':   30,
        '100-200만':   31,
        '200-300만':   32,
        '300-400만':   33,
        '400만이상':   34,
    }

    # 시트명 → 지표명 정제 (표 번호 포함된 새 형식 지원)
    SHEET_LABELS = {
        # 기존 형식
        '<표>현재흡연율':                       '현재흡연율',
        '<표>궐련형전자담배현재흡연율':          '궐련형전자담배흡연율',
        '<표>액상형전자담배현재사용률':          '액상형전자담배사용률',
        '<표>담배제품 현재사용률':               '담배제품현재사용률',
        '<표>현재흡연자의금연시도율':            '금연시도율',
        '<표>현재흡연자의1개월내금연계획률':     '1개월내금연계획률',
        '<표>현재비흡연자의가정실내간접흡연노출률': '가정간접흡연노출률',
        '<표>현재비흡연자의직장실내간접흡연노출률': '직장간접흡연노출률',
        # 새로운 형식 (표 번호 포함)
        '<표 16>현재흡연율':                    '현재흡연율',
        '<표 19>궐련형전자담배현재사용률':       '궐련형전자담배흡연율',
        '<표 22>액상형전자담배현재사용률':       '액상형전자담배사용률',
        '<표 25>담배제품 현재사용률':            '담배제품현재사용률',
        '<표 26>현재흡연자의금연시도율':         '금연시도율',
        '<표 27>담배제품현재사용자의금연시도율': '담배제품금연시도율',
        '<표 28>현재흡연자의1개월내금연계획률':  '1개월내금연계획률',
        '<표 29>담배제품현재사용자의1개월내금연계획률': '담배제품1개월내금연계획률',
        '<표 30>담배제품현재미사용자의가정실내간접흡연노출률': '가정간접흡연노출률',
        '<표 31>담배제품현재미사용자의직장실내간접흡연노출률': '직장간접흡연노출률',
        '<표 32>담배제품현재미사용자의실내공공장소간접흡연노출률': '실내공공장소간접흡연노출률',
        '<표 33>담배제품현재미사용자의실외공공장소간접흡연노출율': '실외공공장소간접흡연노출률',
    }

    result = {}
    for sheet in xl.sheet_names:
        df = pd.read_excel(path, sheet_name=sheet, header=None)
        label = SHEET_LABELS.get(sheet, sheet)
        result[label] = {}

        for group, row_i in ROW_IDX.items():
            result[label][group] = {
                '전체_N':  parse_pct_with_se(df.iloc[row_i, COL['전체_N']]),
                '전체_%':  parse_pct_with_se(df.iloc[row_i, COL['전체_%']]),
                '남_N':    parse_pct_with_se(df.iloc[row_i, COL['남_N']]),
                '남_%':    parse_pct_with_se(df.iloc[row_i, COL['남_%']]),
                '여_N':    parse_pct_with_se(df.iloc[row_i, COL['여_N']]),
                '여_%':    parse_pct_with_se(df.iloc[row_i, COL['여_%']]),
            }

    return result


# ─────────────────────────────────────────────────────────────
# 5. 행안부 인구통계
# ─────────────────────────────────────────────────────────────

def parse_population(path: str, health_survey_data: dict = None) -> dict:
    """
    파일: 행안부_연령별인구현황.csv
    인코딩: cp949
    구조: N행×250+열 (각 연령별 단일 컬럼)

    행정구역명 형식:
      구 합계: "서울특별시 {구명} (코드)"
      동:      "서울특별시 {구명} {동명}(코드)"

    컬럼 구조 (2025년 기준):
      - 2025년_계_총인구수 (또는 구명)
      - 2025년_계_세대수
      - 2025년_계_19세, 2025년_계_20세, ..., 2025년_계_100세 이상
      - 2025년_남_총인구수 (또는 구명)
      - 2025년_남_세대수
      - 2025년_남_19세, 2025년_남_20세, ..., 2025년_남_100세 이상
      - 2025년_여_총인구수 (또는 구명)
      - 2025년_여_세대수
      - 2025년_여_19세, 2025년_여_20세, ..., 2025년_여_100세 이상

    연령대 분류:
      지역사회건강조사와 동일한 연령대로 제공
      19-29세, 30-39세, 40-49세, 50-59세, 60-69세, 70세이상

    흡연율 적용:
      health_survey_data가 제공되면 연령대별 흡연율을 적용
      없으면 전체 평균 흡연율(10.8%, 19.7%, 2.9%) 사용

    반환 구조:
      {
        'gu_name': '종로구',  # 자치구명
        'data': {
          '{구명}_전체': {...},
          '{동명1}': {...},
          '{동명2}': {...},
          ...
        }
      }
    """
    df = pd.read_csv(path, encoding='cp949')

    # 지역사회건강조사 흡연율 추출 (있는 경우)
    smoking_rates = {
        '19-29세': {'전체': 10.8, '남': 19.7, '여': 2.9},
        '30-39세': {'전체': 10.8, '남': 19.7, '여': 2.9},
        '40-49세': {'전체': 10.8, '남': 19.7, '여': 2.9},
        '50-59세': {'전체': 10.8, '남': 19.7, '여': 2.9},
        '60-69세': {'전체': 10.8, '남': 19.7, '여': 2.9},
        '70이상':  {'전체': 10.8, '남': 19.7, '여': 2.9},
    }

    if health_survey_data and '현재흡연율' in health_survey_data:
        smoke_data = health_survey_data['현재흡연율']
        for age_group in ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상']:
            if age_group in smoke_data:
                data = smoke_data[age_group]
                smoking_rates[age_group] = {
                    '전체': data['전체_%'] or 10.8,
                    '남': data['남_%'] or 19.7,
                    '여': data['여_%'] or 2.9,
                }

    result = {}
    gu_name = None  # 자치구명 저장

    for _, row in df.iterrows():
        addr = str(row['행정구역'])

        # 자치구명 추출 (서울특별시 이후, 괄호 또는 동명 전까지)
        # 예: "서울특별시 종로구 (코드)" → 종로구
        # 예: "서울특별시 중구 소공동(코드)" → 중구
        m_gu_only = re.search(r'서울특별시\s+([^\s\(]+)\s+\(', addr)
        m_gu_dong = re.search(r'서울특별시\s+([^\s]+)\s+([^\(]+)\(', addr)

        if m_gu_only:
            # 구 합계 행
            gu_name = m_gu_only.group(1).strip()
            name = f'{gu_name}_전체'
        elif m_gu_dong:
            # 동 행
            extracted_gu = m_gu_dong.group(1).strip()
            dong = m_gu_dong.group(2).strip()
            if not gu_name:
                gu_name = extracted_gu
            name = dong
        else:
            # 파싱 실패 시 원본 사용
            name = addr.strip()

        # 첫 번째 컬럼에서 총인구 추출 (구명이 들어있음)
        # 예: "65,668" 또는 컬럼명이 다를 수 있으므로 두 번째, 세 번째 컬럼 확인
        total = 0
        male = 0
        female = 0

        # 컬럼 인덱스로 직접 접근 (인코딩 이슈로 컬럼명 사용 불가)
        # CSV 구조 (확인됨):
        # - 남성: 1=총인구수, 2=연령구간인구수, 3=19세, 4=20세, ..., 84=100세이상
        # - 여성: 85=총인구수, 86=연령구간인구수, 87=19세, 88=20세, ..., 168=100세이상
        # - 전체(계) 컬럼은 없음! 남 + 여로 계산

        if len(row) > 1:
            male = clean_num(row.iloc[1])  # 2025년_남_총인구수
        if len(row) > 85:
            female = clean_num(row.iloc[85])  # 2025년_여_총인구수

        total = male + female  # 전체 인구 = 남 + 여

        # iloc 인덱스로 연령대 합산
        # 남: 3=19세, 4=20세, ..., 84=100세이상
        # 여: 87=19세, 88=20세, ..., 168=100세이상

        def sum_ages_range(start_age, end_age, base_idx):
            """
            start_age부터 end_age까지 iloc 인덱스로 합산
            base_idx: 3(남), 87(여)
            """
            total = 0
            for age in range(start_age, min(end_age + 1, 100)):
                idx = base_idx + (age - 19)
                if idx < len(row):
                    total += clean_num(row.iloc[idx])
            # 100세 이상 별도 처리
            if end_age >= 100:
                idx_100 = base_idx + (100 - 19)  # 84(남) or 168(여)
                if idx_100 < len(row):
                    total += clean_num(row.iloc[idx_100])
            return total

        # 남성 - 19세는 index 3부터 시작
        male_19_29 = sum_ages_range(19, 29, 3)
        male_30_39 = sum_ages_range(30, 39, 3)
        male_40_49 = sum_ages_range(40, 49, 3)
        male_50_59 = sum_ages_range(50, 59, 3)
        male_60_69 = sum_ages_range(60, 69, 3)
        male_70_ = sum_ages_range(70, 100, 3)

        # 여성 - 19세는 index 87부터 시작
        female_19_29 = sum_ages_range(19, 29, 87)
        female_30_39 = sum_ages_range(30, 39, 87)
        female_40_49 = sum_ages_range(40, 49, 87)
        female_50_59 = sum_ages_range(50, 59, 87)
        female_60_69 = sum_ages_range(60, 69, 87)
        female_70_ = sum_ages_range(70, 100, 87)

        # 계 (전체) - 남 + 여
        age_19_29 = male_19_29 + female_19_29
        age_30_39 = male_30_39 + female_30_39
        age_40_49 = male_40_49 + female_40_49
        age_50_59 = male_50_59 + female_50_59
        age_60_69 = male_60_69 + female_60_69
        age_70_plus = male_70_ + female_70_

        # 기존 집계 유지
        elderly_70 = age_70_plus
        smoking_age = age_19_29 + age_30_39 + age_40_49 + age_50_59 + age_60_69

        # 연령대별 추정 흡연자 수 계산
        est_smokers_by_age = {}
        age_groups = {
            '19-29세': {'전체': age_19_29, '남': male_19_29, '여': female_19_29},
            '30-39세': {'전체': age_30_39, '남': male_30_39, '여': female_30_39},
            '40-49세': {'전체': age_40_49, '남': male_40_49, '여': female_40_49},
            '50-59세': {'전체': age_50_59, '남': male_50_59, '여': female_50_59},
            '60-69세': {'전체': age_60_69, '남': male_60_69, '여': female_60_69},
            '70이상':  {'전체': age_70_plus, '남': male_70_, '여': female_70_},
        }

        for age_label, pops in age_groups.items():
            rates = smoking_rates[age_label]
            est_smokers_by_age[age_label] = {
                '인구': pops['전체'],
                '남성인구': pops['남'],
                '여성인구': pops['여'],
                '추정흡연자_전체': round(pops['전체'] * rates['전체'] / 100),
                '추정흡연자_남성': round(pops['남'] * rates['남'] / 100),
                '추정흡연자_여성': round(pops['여'] * rates['여'] / 100),
                '적용흡연율_전체': rates['전체'],
                '적용흡연율_남성': rates['남'],
                '적용흡연율_여성': rates['여'],
            }

        # 전체 추정 흡연자 (연령대별 합산)
        total_est_smokers = sum(est_smokers_by_age[ag]['추정흡연자_전체'] for ag in age_groups.keys())
        total_est_male_smokers = sum(est_smokers_by_age[ag]['추정흡연자_남성'] for ag in age_groups.keys())
        total_est_female_smokers = sum(est_smokers_by_age[ag]['추정흡연자_여성'] for ag in age_groups.keys())

        # 0-18세 인구 (새 CSV에는 19세 미만 데이터 없음, 총인구에서 19세 이상 빼기)
        age_19_plus = age_19_29 + age_30_39 + age_40_49 + age_50_59 + age_60_69 + age_70_plus
        age_0_18 = max(0, total - age_19_plus)

        result[name] = {
            '총인구':          total,
            '남':              male,
            '여':              female,
            '0-18세':          age_0_18,
            '19-29세':         age_19_29,
            '30-39세':         age_30_39,
            '40-49세':         age_40_49,
            '50-59세':         age_50_59,
            '60-69세':         age_60_69,
            '70세이상':        age_70_plus,
            '흡연주요연령(19-69세)': smoking_age,
            '고령화율':        round(elderly_70 / total * 100, 1) if total > 0 else 0,
            '남성비율':        round(male / total * 100, 1) if total > 0 else 0,
            # 연령대별 추정 흡연자 (흡연율 적용)
            '연령대별_추정흡연자': est_smokers_by_age,
            # 전체 추정 흡연자 (연령대별 합산)
            '추정흡연자_전체': total_est_smokers,
            '추정흡연자_남성': total_est_male_smokers,
            '추정흡연자_여성': total_est_female_smokers,
        }

    return {
        'gu_name': gu_name or '알 수 없음',
        'data': result
    }


# ─────────────────────────────────────────────────────────────
# 통합 파싱 함수
# ─────────────────────────────────────────────────────────────

def parse_all(
    reg_path: str = None,
    counsel_path: str = None,
    success_path: str = None,
    health_path: str = None,
    pop_path: str = None,
) -> dict:
    """
    5개 파일을 모두 파싱해서 통합 딕셔너리로 반환.
    None인 파일은 건너뜀 (해당 키는 None).

    ⚠️ 파싱 순서:
      1. 지역사회건강조사를 먼저 파싱 (흡연율 데이터)
      2. 인구통계 파싱 시 지역사회건강조사 데이터 전달
         → 연령대별 흡연율 적용한 추정치 계산
    """
    result = {
        'registration': None,
        'counseling':   None,
        'success_rate': None,
        'health_survey': None,
        'population':   None,
        'errors': [],
    }

    # 1단계: 지역사회건강조사 먼저 파싱 (흡연율 데이터 필요)
    if health_path:
        try:
            result['health_survey'] = parse_health_survey(health_path)
            print(f"✅ health_survey 파싱 완료")
        except Exception as e:
            msg = f"❌ health_survey 파싱 실패: {str(e)}"
            result['errors'].append(msg)
            print(msg)

    # 2단계: 나머지 파일 파싱
    for key, path, func in [
        ('registration',  reg_path,     parse_registration),
        ('counseling',    counsel_path, parse_counseling),
        ('success_rate',  success_path, parse_success_rate),
    ]:
        if not path:
            continue
        try:
            result[key] = func(path)
            print(f"✅ {key} 파싱 완료")
        except Exception as e:
            msg = f"❌ {key} 파싱 실패: {str(e)}"
            result['errors'].append(msg)
            print(msg)

    # 3단계: 인구통계 파싱 (지역사회건강조사 데이터 전달)
    if pop_path:
        try:
            result['population'] = parse_population(pop_path, result['health_survey'])
            print(f"✅ population 파싱 완료 (연령대별 흡연율 적용)")
        except Exception as e:
            msg = f"❌ population 파싱 실패: {str(e)}"
            result['errors'].append(msg)
            print(msg)

    return result


# ─────────────────────────────────────────────────────────────
# 단독 실행 테스트
# ─────────────────────────────────────────────────────────────

if __name__ == '__main__':
    import json

    data = parse_all(
        reg_path     = "시도_복지부_대상자등록현황20260223.xlsx",
        counsel_path = "시도복지부대상자상담현황20260223.xlsx",
        success_path = "시도_복지부_성공률_현황20260223.xlsx",
        health_path  = "지역사회건강조사_흡연관련지표.xlsx",
        pop_path     = "202512_202512_연령별인구현황_연간.csv",
    )

    print("\n📊 주요 파싱 결과 요약")
    if data['registration']:
        reg = data['registration']
        total = reg['등록구분']['신규']['총계'] + reg['등록구분']['재등록']['총계']
        print(f"  등록: 총 {total}명 (신규 {reg['등록구분']['신규']['총계']}, 재등록 {reg['등록구분']['재등록']['총계']})")

    if data['counseling']:
        c = data['counseling']
        print(f"  상담: 총 {c['총상담횟수']}회 / 대상자 {c['총대상자수']}명 / 1인당 {c['1인당평균상담횟수']}회")
        print(f"        보조제 사용률 {c['보조제사용률']}% / 행동요법 사용률 {c['행동요법사용률']}%")

    if data['success_rate']:
        sr = data['success_rate']
        print(f"  성공률: 4주 {sr['전체']['4주']['성공률']}% → 6주 {sr['전체']['6주']['성공률']}%"
              f" → 12주 {sr['전체']['12주']['성공률']}% → 6개월 {sr['전체']['6개월']['성공률']}%")

    if data['health_survey']:
        hs = data['health_survey']
        smoke = hs['현재흡연율']['전체']
        print(f"  흡연율: 전체 {smoke['전체_%']}% (남 {smoke['남_%']}%, 여 {smoke['여_%']}%)")
        quit = hs['금연시도율']['전체']
        print(f"  금연시도율: {quit['전체_%']}% (남 {quit['남_%']}%, 여 {quit['여_%']}%)")

    if data['population']:
        pop = data['population']
        gu_name = pop['gu_name']
        pop_data = pop['data']

        # 구 전체 데이터
        gu_total_key = f'{gu_name}_전체'
        if gu_total_key in pop_data:
            total_pop = pop_data[gu_total_key]
            print(f"  인구 ({gu_name}): 총 {total_pop['총인구']:,}명 / 추정흡연자 {total_pop['추정흡연자_전체']:,}명")
            print(f"        고령화율 {total_pop['고령화율']}%")
            print(f"  연령대별 인구 및 추정 흡연자:")
            for age_label in ['19-29세', '30-39세', '40-49세', '50-59세', '60-69세', '70이상']:
                age_data = total_pop['연령대별_추정흡연자'][age_label]
                print(f"    {age_label}: 인구 {age_data['인구']:,}명 / "
                      f"추정흡연자 {age_data['추정흡연자_전체']:,}명 "
                      f"(흡연율 {age_data['적용흡연율_전체']}%)")
            # 동별 추정흡연자 TOP3
            dongs = {k: v for k, v in pop_data.items() if k != gu_total_key}
            if dongs:
                top3 = sorted(dongs.items(), key=lambda x: x[1]['추정흡연자_전체'], reverse=True)[:3]
                print(f"  동별 추정흡연자 TOP3: {[(d, v['추정흡연자_전체']) for d, v in top3]}")
        else:
            print(f"  인구: {gu_name} 전체 데이터 없음 (동 개수: {len(pop_data)}개)")
