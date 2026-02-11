"""
Ringle AI English Learning Backend
메인 Lambda 핸들러 - 라우팅만 담당

리팩토링 후 구조:
├── lambda_function.py    # 이 파일 - 엔트리포인트
├── config.py             # 설정 및 상수
├── handlers/             # API 핸들러
│   ├── chat.py           # 대화/분석
│   ├── tts_stt.py        # 음성 처리
│   ├── session.py        # 세션 관리
│   ├── settings.py       # 사용자 설정
│   ├── memory.py         # 사용자 메모리
│   ├── pet.py            # 펫 관리
│   ├── tutor.py          # 커스텀 튜터
│   ├── scenario.py       # 대화 시나리오
│   ├── schedule.py       # 전화 예약
│   └── usage.py          # 사용량
├── utils/                # 유틸리티
│   ├── aws_clients.py    # AWS 클라이언트
│   ├── response.py       # 응답 헬퍼
│   ├── time_utils.py     # 시간 유틸
│   └── validation.py     # 입력 검증
└── prompts/              # AI 프롬프트
    ├── system.py         # 시스템 프롬프트
    ├── analysis.py       # 분석 프롬프트
    └── correction.py     # 교정 프롬프트
"""

import json
from utils.response import make_response, error_response
from handlers import ACTION_HANDLERS


def lambda_handler(event, context):
    """
    메인 Lambda 핸들러 - 딕셔너리 디스패치 패턴

    모든 API 요청을 받아 적절한 핸들러로 라우팅합니다.

    Request Body:
    {
        "action": "chat" | "tts" | "stt" | ... (34개 액션),
        "userId": "user-id",
        "deviceId": "device-id",
        ...기타 액션별 파라미터
    }
    """
    # CORS preflight 처리
    if event.get('httpMethod') == 'OPTIONS':
        return make_response(200, '')

    try:
        # 요청 본문 파싱
        body = json.loads(event.get('body', '{}'))
        action = body.get('action', 'chat')

        # 핸들러 조회 및 실행
        handler = ACTION_HANDLERS.get(action)
        if handler:
            return handler(body)

        # 알 수 없는 액션
        return error_response(f'Invalid action: {action}')

    except json.JSONDecodeError as e:
        print(f"JSON parse error: {str(e)}")
        return error_response('Invalid JSON in request body', 400)

    except Exception as e:
        print(f"Lambda handler error: {str(e)}")
        return error_response(str(e), 500)


# Lambda 직접 실행 테스트용
if __name__ == '__main__':
    # 테스트 이벤트
    test_event = {
        'httpMethod': 'POST',
        'body': json.dumps({
            'action': 'chat',
            'messages': [{'role': 'user', 'content': 'Hello!'}],
            'settings': {'accent': 'us', 'level': 'intermediate', 'topic': 'daily'}
        })
    }

    result = lambda_handler(test_event, None)
    print(json.dumps(result, indent=2, ensure_ascii=False))
