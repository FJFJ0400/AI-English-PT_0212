"""
사용자 설정 핸들러
User settings handlers
"""

from utils.aws_clients import get_dynamodb_table
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import get_user_id


def handle_save_settings(body):
    """사용자 맞춤설정 저장"""
    device_id = get_user_id(body)
    if not device_id:
        return error_response('userId or deviceId is required')

    settings = body.get('settings', {})

    try:
        now = get_now()
        get_dynamodb_table().put_item(Item={
            'PK': f'DEVICE#{device_id}',
            'SK': 'SETTINGS',
            'type': 'USER_SETTINGS',
            'deviceId': device_id,
            'settings': settings,
            'updatedAt': now,
            'createdAt': now,
            'ttl': get_ttl()
        })
        return success_response({
            'success': True,
            'settings': settings,
            'updatedAt': now
        })
    except Exception as e:
        print(f"Save settings error: {str(e)}")
        return error_response(str(e), 500)


def handle_get_settings(body):
    """사용자 맞춤설정 조회"""
    device_id = get_user_id(body)
    if not device_id:
        return error_response('userId or deviceId is required')

    try:
        response = get_dynamodb_table().get_item(
            Key={'PK': f'DEVICE#{device_id}', 'SK': 'SETTINGS'}
        )
        item = response.get('Item')

        if item:
            return success_response({
                'success': True,
                'settings': item.get('settings', {}),
                'updatedAt': item.get('updatedAt')
            })
        return success_response({
            'success': True,
            'settings': None,
            'message': 'No settings found for this device'
        })
    except Exception as e:
        print(f"Get settings error: {str(e)}")
        return error_response(str(e), 500)
