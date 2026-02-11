"""
AWS 클라이언트 관리 (지연 로딩)
AWS client management with lazy loading
"""

import boto3
from config import AWS_REGION, DYNAMODB_TABLE

# 클라이언트 캐시
_clients = {}

# ElevenLabs API 키 캐시
_elevenlabs_api_key = None


def get_bedrock():
    """Bedrock 클라이언트 반환"""
    if 'bedrock' not in _clients:
        _clients['bedrock'] = boto3.client('bedrock-runtime', region_name=AWS_REGION)
    return _clients['bedrock']


def get_polly():
    """Polly 클라이언트 반환"""
    if 'polly' not in _clients:
        _clients['polly'] = boto3.client('polly', region_name=AWS_REGION)
    return _clients['polly']


def get_transcribe():
    """Transcribe 클라이언트 반환"""
    if 'transcribe' not in _clients:
        _clients['transcribe'] = boto3.client('transcribe', region_name=AWS_REGION)
    return _clients['transcribe']


def get_translate():
    """Translate 클라이언트 반환"""
    if 'translate' not in _clients:
        _clients['translate'] = boto3.client('translate', region_name=AWS_REGION)
    return _clients['translate']


def get_s3():
    """S3 클라이언트 반환"""
    if 's3' not in _clients:
        _clients['s3'] = boto3.client('s3', region_name=AWS_REGION)
    return _clients['s3']


def get_dynamodb_table():
    """DynamoDB 테이블 객체 반환"""
    if 'table' not in _clients:
        dynamodb = boto3.resource('dynamodb', region_name=AWS_REGION)
        _clients['table'] = dynamodb.Table(DYNAMODB_TABLE)
    return _clients['table']


def get_secretsmanager():
    """Secrets Manager 클라이언트 반환"""
    if 'secretsmanager' not in _clients:
        _clients['secretsmanager'] = boto3.client('secretsmanager', region_name=AWS_REGION)
    return _clients['secretsmanager']


def get_elevenlabs_api_key():
    """ElevenLabs API 키를 Secrets Manager에서 가져오기 (캐싱)"""
    global _elevenlabs_api_key
    if _elevenlabs_api_key:
        return _elevenlabs_api_key
    try:
        sm = get_secretsmanager()
        response = sm.get_secret_value(SecretId='ElevenLabs/ApiKey')
        _elevenlabs_api_key = response['SecretString']
        return _elevenlabs_api_key
    except Exception as e:
        print(f"Failed to get ElevenLabs API key: {e}")
        return None


def get_anthropic_client():
    """Anthropic 클라이언트 반환 (Claude Direct API)"""
    if 'anthropic' in _clients:
        return _clients['anthropic']

    try:
        # Secrets Manager에서 API 키 가져오기
        sm = get_secretsmanager()
        response = sm.get_secret_value(SecretId='Anthropic/ApiKey')
        api_key = response['SecretString']

        import anthropic
        _clients['anthropic'] = anthropic.Anthropic(api_key=api_key)
        return _clients['anthropic']
    except Exception as e:
        print(f"[Anthropic] Failed to initialize client: {e}")
        return None
