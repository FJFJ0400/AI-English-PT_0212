"""
전화 예약 핸들러
Call scheduling handlers
"""

import uuid
from datetime import datetime, timedelta

from boto3.dynamodb.conditions import Key, Attr
from utils.aws_clients import get_dynamodb_table
from utils.response import success_response, error_response
from utils.validation import get_user_id


def handle_schedule_call(body):
    """전화 예약 저장"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    scheduled_at = body.get('scheduledAt')
    if not scheduled_at:
        return error_response('scheduledAt is required')

    table = get_dynamodb_table()
    schedule_id = str(uuid.uuid4())
    now = datetime.utcnow()

    # TTL: 예약 시간 + 1일 후 자동 삭제
    try:
        scheduled_time = datetime.fromisoformat(scheduled_at.replace('Z', '+00:00'))
        ttl = int((scheduled_time + timedelta(days=1)).timestamp())
    except:
        ttl = int((now + timedelta(days=7)).timestamp())

    item = {
        'PK': f'USER#{user_id}',
        'SK': f'CALL_SCHEDULE#{scheduled_at}#{schedule_id}',
        'type': 'CALL_SCHEDULE',
        'scheduleId': schedule_id,
        'userId': user_id,
        'scheduledAt': scheduled_at,
        'status': 'pending',  # pending, completed, cancelled
        'createdAt': now.isoformat(),
        'ttl': ttl
    }

    try:
        table.put_item(Item=item)
        return success_response({
            'success': True,
            'scheduleId': schedule_id,
            'scheduledAt': scheduled_at
        })
    except Exception as e:
        print(f"Schedule call error: {str(e)}")
        return error_response(f'Failed to schedule call: {str(e)}', 500)


def handle_get_scheduled_calls(body):
    """예약된 전화 목록 조회 (pending 상태만)"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    table = get_dynamodb_table()

    try:
        response = table.query(
            KeyConditionExpression=Key('PK').eq(f'USER#{user_id}') & Key('SK').begins_with('CALL_SCHEDULE#'),
            FilterExpression=Attr('status').eq('pending'),
            ScanIndexForward=True  # 시간순 정렬
        )

        schedules = response.get('Items', [])

        # 과거 예약은 필터링
        now = datetime.utcnow().isoformat()
        active_schedules = [s for s in schedules if s.get('scheduledAt', '') >= now]

        return success_response({
            'success': True,
            'schedules': active_schedules
        })
    except Exception as e:
        print(f"Get scheduled calls error: {str(e)}")
        return error_response(f'Failed to get scheduled calls: {str(e)}', 500)


def handle_cancel_scheduled_call(body):
    """전화 예약 취소"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    schedule_id = body.get('scheduleId')
    scheduled_at = body.get('scheduledAt')

    if not schedule_id or not scheduled_at:
        return error_response('scheduleId and scheduledAt are required')

    table = get_dynamodb_table()

    try:
        table.update_item(
            Key={
                'PK': f'USER#{user_id}',
                'SK': f'CALL_SCHEDULE#{scheduled_at}#{schedule_id}'
            },
            UpdateExpression='SET #status = :status',
            ExpressionAttributeNames={'#status': 'status'},
            ExpressionAttributeValues={':status': 'cancelled'}
        )
        return success_response({
            'success': True,
            'cancelled': True,
            'scheduleId': schedule_id
        })
    except Exception as e:
        print(f"Cancel scheduled call error: {str(e)}")
        return error_response(f'Failed to cancel scheduled call: {str(e)}', 500)
