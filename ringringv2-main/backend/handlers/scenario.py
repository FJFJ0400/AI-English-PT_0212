"""
맞춤 대화 시나리오 핸들러
Custom conversation scenario handlers
"""

import time

from utils.aws_clients import get_dynamodb_table
from utils.response import success_response, error_response
from utils.time_utils import get_now, get_ttl
from utils.validation import get_user_id


def handle_save_custom_scenario(body):
    """맞춤 대화 시나리오 저장"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    scenario = body.get('scenario', {})
    if not scenario.get('content'):
        return error_response('scenario.content is required')

    scenario_id = body.get('scenarioId') or f"scenario_{int(time.time() * 1000)}"
    now = get_now()

    table = get_dynamodb_table()

    item = {
        'PK': f'USER#{user_id}',
        'SK': f'SCENARIO#{scenario_id}',
        'scenarioId': scenario_id,
        'title': scenario.get('title', '맞춤 대화'),
        'content': scenario.get('content', ''),
        'category': scenario.get('category', 'custom'),
        'createdAt': scenario.get('createdAt') or now,
        'updatedAt': now,
        'usageCount': scenario.get('usageCount', 0),
        'ttl': get_ttl()
    }

    try:
        table.put_item(Item=item)
        return success_response({
            'success': True,
            'scenario': {
                'scenarioId': scenario_id,
                'title': item['title'],
                'content': item['content'],
                'category': item['category'],
                'createdAt': item['createdAt'],
                'updatedAt': item['updatedAt']
            }
        })
    except Exception as e:
        print(f"Save scenario error: {str(e)}")
        return error_response(f'Failed to save scenario: {str(e)}', 500)


def handle_get_custom_scenarios(body):
    """사용자의 맞춤 대화 시나리오 목록 조회"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    table = get_dynamodb_table()

    try:
        response = table.query(
            KeyConditionExpression='PK = :pk AND begins_with(SK, :sk_prefix)',
            ExpressionAttributeValues={
                ':pk': f'USER#{user_id}',
                ':sk_prefix': 'SCENARIO#'
            },
            ScanIndexForward=False  # 최신순
        )

        scenarios = []
        for item in response.get('Items', []):
            scenarios.append({
                'scenarioId': item.get('scenarioId'),
                'title': item.get('title'),
                'content': item.get('content'),
                'category': item.get('category', 'custom'),
                'createdAt': item.get('createdAt'),
                'updatedAt': item.get('updatedAt'),
                'usageCount': item.get('usageCount', 0)
            })

        return success_response({
            'success': True,
            'scenarios': scenarios,
            'count': len(scenarios)
        })
    except Exception as e:
        print(f"Get scenarios error: {str(e)}")
        return error_response(f'Failed to get scenarios: {str(e)}', 500)


def handle_delete_custom_scenario(body):
    """맞춤 대화 시나리오 삭제"""
    user_id = get_user_id(body)
    if not user_id:
        return error_response('userId is required')

    scenario_id = body.get('scenarioId')
    if not scenario_id:
        return error_response('scenarioId is required')

    table = get_dynamodb_table()

    try:
        table.delete_item(
            Key={
                'PK': f'USER#{user_id}',
                'SK': f'SCENARIO#{scenario_id}'
            }
        )
        return success_response({
            'success': True,
            'deleted': True,
            'scenarioId': scenario_id
        })
    except Exception as e:
        print(f"Delete scenario error: {str(e)}")
        return error_response(f'Failed to delete scenario: {str(e)}', 500)
