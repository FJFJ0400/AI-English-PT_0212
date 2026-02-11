"""
AWS client management with lazy loading and sane timeouts.
"""

import boto3
from botocore.config import Config

from config import (
    AWS_REGION,
    DYNAMODB_TABLE,
    ELEVENLABS_API_KEY_SECRET_ID,
    ANTHROPIC_API_KEY_SECRET_ID
)


_clients = {}
_elevenlabs_api_key = None

_DEFAULT_CLIENT_CONFIG = Config(
    region_name=AWS_REGION,
    retries={'max_attempts': 3, 'mode': 'standard'},
    connect_timeout=3,
    read_timeout=15,
    max_pool_connections=32,
    tcp_keepalive=True
)

_BEDROCK_CLIENT_CONFIG = Config(
    region_name=AWS_REGION,
    retries={'max_attempts': 3, 'mode': 'standard'},
    connect_timeout=3,
    read_timeout=30,
    max_pool_connections=32,
    tcp_keepalive=True
)


def _client(service_name, config=None):
    if service_name not in _clients:
        _clients[service_name] = boto3.client(
            service_name,
            region_name=AWS_REGION,
            config=config or _DEFAULT_CLIENT_CONFIG
        )
    return _clients[service_name]


def get_bedrock():
    """Return Bedrock runtime client."""
    return _client('bedrock-runtime', config=_BEDROCK_CLIENT_CONFIG)


def get_polly():
    """Return Polly client."""
    return _client('polly')


def get_transcribe():
    """Return Transcribe client."""
    return _client('transcribe')


def get_translate():
    """Return Translate client."""
    return _client('translate')


def get_s3():
    """Return S3 client."""
    return _client('s3')


def get_dynamodb_table():
    """Return DynamoDB table resource object."""
    if 'table' not in _clients:
        dynamodb = boto3.resource('dynamodb', region_name=AWS_REGION)
        _clients['table'] = dynamodb.Table(DYNAMODB_TABLE)
    return _clients['table']


def get_secretsmanager():
    """Return Secrets Manager client."""
    return _client('secretsmanager')


def _extract_secret_value(response):
    if 'SecretString' in response:
        return response['SecretString']
    if 'SecretBinary' in response:
        return response['SecretBinary'].decode('utf-8')
    return ''


def get_elevenlabs_api_key():
    """Load ElevenLabs API key from Secrets Manager and cache it."""
    global _elevenlabs_api_key
    if _elevenlabs_api_key:
        return _elevenlabs_api_key

    try:
        sm = get_secretsmanager()
        response = sm.get_secret_value(SecretId=ELEVENLABS_API_KEY_SECRET_ID)
        _elevenlabs_api_key = _extract_secret_value(response).strip()
        return _elevenlabs_api_key or None
    except Exception as exc:
        print(f'Failed to load ElevenLabs API key: {exc}')
        return None


def get_anthropic_client():
    """Return Anthropic client when API key exists; otherwise None."""
    if 'anthropic' in _clients:
        return _clients['anthropic']

    try:
        sm = get_secretsmanager()
        response = sm.get_secret_value(SecretId=ANTHROPIC_API_KEY_SECRET_ID)
        api_key = _extract_secret_value(response).strip()
        if not api_key:
            return None

        import anthropic
        _clients['anthropic'] = anthropic.Anthropic(api_key=api_key)
        return _clients['anthropic']
    except Exception as exc:
        print(f'[Anthropic] Client init failed: {exc}')
        return None
