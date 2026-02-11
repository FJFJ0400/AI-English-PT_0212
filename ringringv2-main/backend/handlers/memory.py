"""
사용자 메모리 핸들러
User memory management handlers (cross-session memory)
"""

import json
import re

from config import CLAUDE_MODEL
from utils.aws_clients import get_dynamodb_table, get_bedrock
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import validate_required
from prompts.analysis import USER_INFO_EXTRACTION_PROMPT


def handle_save_user_memory(body):
    """사용자 메모리 저장 (기존 메모리와 병합)"""
    validation_error = validate_required(body, 'userId')
    if validation_error:
        return validation_error

    user_id = body.get('userId')
    new_memory = body.get('memory', {})

    try:
        table = get_dynamodb_table()
        now = get_now()

        # 기존 메모리 조회
        response = table.get_item(
            Key={'PK': f'USER#{user_id}', 'SK': 'MEMORY'}
        )
        existing_item = response.get('Item')
        existing_memory = existing_item.get('memory', {}) if existing_item else {}

        # 메모리 병합
        merged_memory = _merge_memory(existing_memory, new_memory)

        # 저장
        table.put_item(Item={
            'PK': f'USER#{user_id}',
            'SK': 'MEMORY',
            'type': 'USER_MEMORY',
            'userId': user_id,
            'memory': merged_memory,
            'updatedAt': now,
            'ttl': get_ttl() + (365 * 24 * 60 * 60)  # 1년 추가
        })

        print(f"[Memory] Saved for user {user_id[:8]}: {list(merged_memory.keys())}")

        return success_response({
            'success': True,
            'memory': merged_memory,
            'updatedAt': now
        })

    except Exception as e:
        print(f"Save user memory error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_user_memory(body):
    """사용자 메모리 조회"""
    validation_error = validate_required(body, 'userId')
    if validation_error:
        return validation_error

    user_id = body.get('userId')

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'USER#{user_id}', 'SK': 'MEMORY'}
        )

        item = response.get('Item')
        if item:
            return success_response({
                'success': True,
                'memory': item.get('memory', {}),
                'updatedAt': item.get('updatedAt')
            })

        return success_response({
            'success': True,
            'memory': {},
            'message': 'No memory found for this user'
        })

    except Exception as e:
        print(f"Get user memory error: {str(e)}")
        return error_response(str(e), 500)


def handle_extract_user_info(body):
    """대화에서 사용자 정보 추출 (AI 사용)"""
    validation_error = validate_required(body, 'userId', 'messages')
    if validation_error:
        return validation_error

    user_id = body.get('userId')
    messages = body.get('messages', [])

    if len(messages) < 2:
        return success_response({
            'success': True,
            'extracted': {},
            'message': 'Not enough conversation to extract info'
        })

    try:
        # 대화 내용 포맷팅
        conversation_text = _format_conversation_for_analysis(messages)

        # Claude로 정보 추출
        prompt = USER_INFO_EXTRACTION_PROMPT.format(conversation=conversation_text)

        response = get_bedrock().invoke_model(
            modelId=CLAUDE_MODEL,
            contentType='application/json',
            accept='application/json',
            body=json.dumps({
                'anthropic_version': 'bedrock-2023-05-31',
                'max_tokens': 1000,
                'messages': [{'role': 'user', 'content': prompt}]
            })
        )

        result = json.loads(response['body'].read())
        extracted_text = result['content'][0]['text']

        # JSON 파싱
        try:
            if '```json' in extracted_text:
                extracted_text = extracted_text.split('```json')[1].split('```')[0]
            elif '```' in extracted_text:
                extracted_text = extracted_text.split('```')[1].split('```')[0]

            extracted_info = json.loads(extracted_text.strip())
        except json.JSONDecodeError:
            print(f"[Memory] JSON parse failed: {extracted_text[:200]}")
            extracted_info = {}

        # null 값 필터링
        extracted_info = {
            k: v for k, v in extracted_info.items()
            if v is not None and v != [] and v != ''
        }

        print(f"[Memory] Extracted for {user_id[:8]}: {list(extracted_info.keys())}")

        # 추출된 정보가 있으면 자동 저장
        if extracted_info:
            save_body = {'userId': user_id, 'memory': extracted_info}
            handle_save_user_memory(save_body)

        return success_response({
            'success': True,
            'extracted': extracted_info
        })

    except Exception as e:
        print(f"Extract user info error: {str(e)}")
        return error_response(str(e), 500)


def _merge_memory(existing, new):
    """기존 메모리와 새 메모리 병합"""
    merged = existing.copy()

    for key, value in new.items():
        if value is None or value == '' or value == []:
            continue

        if key not in merged:
            merged[key] = value
        elif isinstance(value, list) and isinstance(merged[key], list):
            # 리스트: 중복 제거하며 합치기
            combined = merged[key] + [v for v in value if v not in merged[key]]
            merged[key] = combined[-20:]  # 최대 20개 유지
        else:
            # 단일 값: 새 값으로 대체
            merged[key] = value

    return merged


def _format_conversation_for_analysis(messages):
    """대화 메시지를 분석용 텍스트로 포맷"""
    lines = []
    for msg in messages:
        role = msg.get('role', 'user')
        content = msg.get('content', '')
        speaker = 'Student' if role == 'user' else 'Tutor'
        lines.append(f"{speaker}: {content}")
    return '\n'.join(lines)
