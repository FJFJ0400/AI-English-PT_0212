"""
세션 관리 핸들러
Session management handlers
"""

import json
from boto3.dynamodb.conditions import Key

from config import CLAUDE_MODEL
from utils.aws_clients import get_dynamodb_table, get_bedrock, get_anthropic_client
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import get_user_id


# ============================================
# 세션 요약 관련 함수
# ============================================

SESSION_SUMMARY_PROMPT = """다음 영어 대화를 분석하여 JSON 형식으로 요약해주세요.

대화:
{conversation}

다음 JSON 형식으로 응답해주세요:
{{
  "summary": "한글로 1-2문장 요약 (무슨 주제로 대화했는지)",
  "learned_expressions": ["새로 배운 영어 표현 1-3개"],
  "topics": ["대화 주제 키워드 1-2개"]
}}

JSON만 출력하세요:"""


def generate_session_summary(messages):
    """AI로 세션 요약 생성"""
    if not messages or len(messages) < 2:
        return None

    # 대화 텍스트 포맷팅
    conversation_lines = []
    for msg in messages[-20:]:  # 최근 20개 메시지만
        role = msg.get('role', 'user')
        content = msg.get('content', '')
        if content:
            speaker = 'User' if role == 'user' else 'AI'
            conversation_lines.append(f"{speaker}: {content}")

    conversation_text = "\n".join(conversation_lines)

    try:
        # Claude Direct API 사용 시도
        anthropic = get_anthropic_client()
        if anthropic:
            response = anthropic.messages.create(
                model="claude-sonnet-4-20250514",
                max_tokens=500,
                messages=[{
                    'role': 'user',
                    'content': SESSION_SUMMARY_PROMPT.format(conversation=conversation_text)
                }]
            )
            result_text = response.content[0].text
        else:
            # Bedrock 폴백
            bedrock = get_bedrock()
            response = bedrock.invoke_model(
                modelId=CLAUDE_MODEL,
                contentType='application/json',
                accept='application/json',
                body=json.dumps({
                    'anthropic_version': 'bedrock-2023-05-31',
                    'max_tokens': 500,
                    'messages': [{
                        'role': 'user',
                        'content': SESSION_SUMMARY_PROMPT.format(conversation=conversation_text)
                    }]
                })
            )
            result = json.loads(response['body'].read())
            result_text = result['content'][0]['text']

        # JSON 파싱
        if '```json' in result_text:
            result_text = result_text.split('```json')[1].split('```')[0]
        elif '```' in result_text:
            result_text = result_text.split('```')[1].split('```')[0]

        summary_data = json.loads(result_text.strip())
        return summary_data

    except Exception as e:
        print(f"[SessionSummary] Generation error: {str(e)}")
        return None


def save_session_summary(user_id, summary_data, session_meta):
    """세션 요약 저장 (최대 10개 유지)"""
    if not user_id or not summary_data:
        return False

    try:
        table = get_dynamodb_table()
        now = get_now()

        # 새 요약 저장
        table.put_item(Item={
            'PK': f'USER#{user_id}',
            'SK': f'SUMMARY#{now}',
            'type': 'SESSION_SUMMARY',
            'userId': user_id,
            'sessionId': session_meta.get('sessionId'),
            'summary': summary_data.get('summary', ''),
            'learnedExpressions': summary_data.get('learned_expressions', []),
            'topics': summary_data.get('topics', []),
            'tutorName': session_meta.get('tutorName'),
            'duration': session_meta.get('duration', 0),
            'turnCount': session_meta.get('turnCount', 0),
            'date': now[:10],  # YYYY-MM-DD
            'createdAt': now,
            'ttl': get_ttl() + (180 * 24 * 60 * 60)  # 6개월 추가 보관
        })

        # 오래된 요약 삭제 (10개 초과 시)
        _cleanup_old_summaries(user_id, table, keep_count=10)

        print(f"[SessionSummary] Saved for user {user_id[:8]}: {summary_data.get('summary', '')[:50]}")
        return True

    except Exception as e:
        print(f"[SessionSummary] Save error: {str(e)}")
        return False


def _cleanup_old_summaries(user_id, table, keep_count=10):
    """오래된 요약 삭제"""
    try:
        response = table.query(
            KeyConditionExpression=Key('PK').eq(f'USER#{user_id}') & Key('SK').begins_with('SUMMARY#'),
            ScanIndexForward=False  # 최신순
        )

        items = response.get('Items', [])
        if len(items) > keep_count:
            # 오래된 항목 삭제
            for item in items[keep_count:]:
                table.delete_item(Key={'PK': item['PK'], 'SK': item['SK']})
            print(f"[SessionSummary] Cleaned up {len(items) - keep_count} old summaries")

    except Exception as e:
        print(f"[SessionSummary] Cleanup error: {str(e)}")


def handle_get_session_summaries(body):
    """사용자의 최근 세션 요약 조회"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    limit = body.get('limit', 5)

    try:
        response = get_dynamodb_table().query(
            KeyConditionExpression=Key('PK').eq(f'USER#{user_id}') & Key('SK').begins_with('SUMMARY#'),
            ScanIndexForward=False,  # 최신순
            Limit=limit
        )

        summaries = []
        for item in response.get('Items', []):
            summaries.append({
                'date': item.get('date'),
                'summary': item.get('summary'),
                'learnedExpressions': item.get('learnedExpressions', []),
                'topics': item.get('topics', []),
                'tutorName': item.get('tutorName'),
                'duration': int(item.get('duration', 0)),  # Decimal -> int
                'turnCount': int(item.get('turnCount', 0))  # Decimal -> int
            })

        return success_response({
            'success': True,
            'summaries': summaries
        })

    except Exception as e:
        print(f"Get session summaries error: {str(e)}")
        return error_response(str(e), 500)


# ============================================
# 기존 세션 핸들러
# ============================================


def handle_start_session(body):
    """새 대화 세션 시작"""
    device_id = body.get('userId') or body.get('deviceId')
    session_id = body.get('sessionId')

    if not device_id or not session_id:
        return error_response('userId/deviceId and sessionId are required')

    settings = body.get('settings', {})
    tutor_name = body.get('tutorName', 'Gwen')

    try:
        now = get_now()
        get_dynamodb_table().put_item(Item={
            'PK': f'DEVICE#{device_id}',
            'SK': f'SESSION#{now}#{session_id}#META',
            'GSI1PK': f'SESSION#{session_id}',
            'GSI1SK': 'META',
            'type': 'SESSION_META',
            'deviceId': device_id,
            'sessionId': session_id,
            'tutorName': tutor_name,
            'topic': settings.get('topic', 'daily'),
            'accent': settings.get('accent', 'us'),
            'level': settings.get('level', 'intermediate'),
            'gender': settings.get('gender', 'female'),
            'settings': settings,
            'startedAt': now,
            'endedAt': None,
            'duration': 0,
            'turnCount': 0,
            'wordCount': 0,
            'status': 'active',
            'createdAt': now,
            'ttl': get_ttl()
        })
        return success_response({
            'success': True,
            'sessionId': session_id,
            'startedAt': now
        })
    except Exception as e:
        print(f"Start session error: {str(e)}")
        return error_response(str(e), 500)


def handle_end_session(body):
    """세션 종료 및 통계 업데이트"""
    device_id = body.get('userId') or body.get('deviceId')
    session_id = body.get('sessionId')

    if not device_id or not session_id:
        return error_response('userId/deviceId and sessionId are required')

    try:
        table = get_dynamodb_table()
        now = get_now()

        response = table.query(
            IndexName='GSI1',
            KeyConditionExpression='GSI1PK = :pk AND GSI1SK = :sk',
            ExpressionAttributeValues={
                ':pk': f'SESSION#{session_id}',
                ':sk': 'META'
            }
        )

        items = response.get('Items', [])
        if not items:
            return error_response('Session not found', 404)

        session_item = items[0]
        if session_item.get('deviceId') != device_id:
            return error_response('Access denied', 403)

        duration = body.get('duration', 0)
        turn_count = body.get('turnCount', 0)
        word_count = body.get('wordCount', 0)

        table.update_item(
            Key={'PK': session_item['PK'], 'SK': session_item['SK']},
            UpdateExpression='SET endedAt = :endedAt, #dur = :duration, turnCount = :turnCount, wordCount = :wordCount, #st = :status',
            ExpressionAttributeNames={'#dur': 'duration', '#st': 'status'},
            ExpressionAttributeValues={
                ':endedAt': now,
                ':duration': duration,
                ':turnCount': turn_count,
                ':wordCount': word_count,
                ':status': 'completed'
            }
        )

        # 세션 요약 생성 (4턴 이상인 경우)
        summary_generated = False
        messages = body.get('messages', [])
        if turn_count >= 4 and messages:
            try:
                summary_data = generate_session_summary(messages)
                if summary_data:
                    session_meta = {
                        'sessionId': session_id,
                        'tutorName': session_item.get('tutorName'),
                        'duration': duration,
                        'turnCount': turn_count
                    }
                    save_session_summary(device_id, summary_data, session_meta)
                    summary_generated = True
                    print(f"[EndSession] Summary generated for session {session_id}")
            except Exception as summary_err:
                print(f"[EndSession] Summary generation failed: {str(summary_err)}")

        return success_response({
            'success': True,
            'endedAt': now,
            'summaryGenerated': summary_generated
        })
    except Exception as e:
        print(f"End session error: {str(e)}")
        return error_response(str(e), 500)


def handle_save_message(body):
    """대화 메시지 저장"""
    device_id = get_user_id(body)
    session_id = body.get('sessionId')

    if not device_id or not session_id or not body.get('message'):
        return error_response('userId/deviceId, sessionId, and message are required')

    message = body.get('message', {})

    try:
        now = get_now()
        message_id = f'MSG#{now}'

        get_dynamodb_table().put_item(Item={
            'PK': f'DEVICE#{device_id}',
            'SK': f'SESSION#{session_id}#{message_id}',
            'GSI1PK': f'SESSION#{session_id}',
            'GSI1SK': message_id,
            'type': 'MESSAGE',
            'deviceId': device_id,
            'sessionId': session_id,
            'role': message.get('role', 'user'),
            'content': message.get('content', ''),
            'translation': message.get('translation'),
            'turnNumber': message.get('turnNumber', 0),
            'timestamp': now,
            'createdAt': now,
            'ttl': get_ttl()
        })
        return success_response({'success': True, 'messageId': message_id})
    except Exception as e:
        print(f"Save message error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_sessions(body):
    """사용자의 세션 목록 조회"""
    device_id = body.get('userId') or body.get('deviceId')
    if not device_id:
        return error_response('userId or deviceId is required')

    limit = body.get('limit', 10)
    last_key = body.get('lastKey')

    try:
        table = get_dynamodb_table()
        sessions = []
        current_key = last_key
        max_iterations = 10

        for _ in range(max_iterations):
            query_params = {
                'KeyConditionExpression': 'PK = :pk AND begins_with(SK, :sk_prefix)',
                'FilterExpression': '#type = :type_meta',
                'ExpressionAttributeNames': {'#type': 'type'},
                'ExpressionAttributeValues': {
                    ':pk': f'DEVICE#{device_id}',
                    ':sk_prefix': 'SESSION#',
                    ':type_meta': 'SESSION_META'
                },
                'Limit': 100,
                'ScanIndexForward': False
            }

            if current_key:
                query_params['ExclusiveStartKey'] = current_key

            response = table.query(**query_params)

            for item in response.get('Items', []):
                if item.get('type') == 'SESSION_META':
                    sessions.append({
                        'sessionId': item.get('sessionId'),
                        'tutorName': item.get('tutorName'),
                        'topic': item.get('topic', 'daily'),
                        'accent': item.get('accent', 'us'),
                        'level': item.get('level', 'intermediate'),
                        'startedAt': item.get('startedAt'),
                        'endedAt': item.get('endedAt'),
                        'duration': int(item.get('duration', 0)),
                        'turnCount': int(item.get('turnCount', 0)),
                        'wordCount': int(item.get('wordCount', 0)),
                        'status': item.get('status')
                    })
                    if len(sessions) >= limit:
                        break

            current_key = response.get('LastEvaluatedKey')

            if len(sessions) >= limit or not current_key:
                break

        sessions.sort(key=lambda x: x.get('startedAt', ''), reverse=True)
        sessions = sessions[:limit]

        return success_response({
            'sessions': sessions,
            'lastKey': current_key,
            'hasMore': current_key is not None
        })
    except Exception as e:
        print(f"Get sessions error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_session_detail(body):
    """특정 세션의 상세 정보 조회"""
    device_id = get_user_id(body)
    session_id = body.get('sessionId')

    if not device_id or not session_id:
        return error_response('userId/deviceId and sessionId are required')

    try:
        response = get_dynamodb_table().query(
            IndexName='GSI1',
            KeyConditionExpression='GSI1PK = :pk',
            ExpressionAttributeValues={':pk': f'SESSION#{session_id}'},
            ScanIndexForward=True
        )

        session_meta, messages = None, []
        for item in response.get('Items', []):
            if item.get('type') == 'SESSION_META':
                session_meta = {
                    'sessionId': item.get('sessionId'),
                    'tutorName': item.get('tutorName'),
                    'startedAt': item.get('startedAt'),
                    'endedAt': item.get('endedAt'),
                    'duration': int(item.get('duration', 0)),
                    'turnCount': int(item.get('turnCount', 0)),
                    'wordCount': int(item.get('wordCount', 0)),
                    'status': item.get('status')
                }
            elif item.get('type') == 'MESSAGE':
                messages.append({
                    'role': item.get('role'),
                    'content': item.get('content'),
                    'translation': item.get('translation'),
                    'timestamp': item.get('timestamp'),
                    'turnNumber': int(item.get('turnNumber', 0))
                })

        messages.sort(key=lambda x: x.get('turnNumber', 0))
        return success_response({'session': session_meta, 'messages': messages})
    except Exception as e:
        print(f"Get session detail error: {str(e)}")
        return error_response(str(e), 500)


def handle_delete_session(body):
    """세션 삭제"""
    device_id = get_user_id(body)
    session_id = body.get('sessionId')

    if not device_id or not session_id:
        return error_response('userId/deviceId and sessionId are required')

    try:
        table = get_dynamodb_table()

        response = table.query(
            IndexName='GSI1',
            KeyConditionExpression='GSI1PK = :pk',
            ExpressionAttributeValues={':pk': f'SESSION#{session_id}'}
        )

        items = response.get('Items', [])
        if not items:
            return error_response('Session not found', 404)

        meta_item = next((item for item in items if item.get('type') == 'SESSION_META'), None)
        if meta_item and meta_item.get('deviceId') != device_id:
            return error_response('Access denied', 403)

        with table.batch_writer() as batch:
            for item in items:
                batch.delete_item(Key={'PK': item['PK'], 'SK': item['SK']})

        return success_response({'success': True, 'deletedCount': len(items)})
    except Exception as e:
        print(f"Delete session error: {str(e)}")
        return error_response(str(e), 500)
