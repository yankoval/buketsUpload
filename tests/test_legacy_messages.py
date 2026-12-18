from unittest.mock import patch
import index


@patch.dict('os.environ', BUCKET_NAME='test')
@patch.object(index.boto3, 'client')
def test_reserved_paths(client):
    for params in [{'list': '1', 'folder': 'outbox'}, {'file_name': 'outbox/id.json'},
                   {'download': 'outbox/id.json'}, {'set_tag': 'outbox/id.json'},
                   {'remove_tag': 'outbox/id.json'}, {'download': 'a/../outbox/id.json'},
                   {'set_tag': 'Задания/a.json', 'tag_key': 'outbox', 'tag_value': 'fake'}]:
        result = index.handler({'httpMethod': 'POST', 'queryStringParameters': params}, None)
        assert result['statusCode'] == 403
    client.return_value.get_object_tagging.return_value = {'TagSet': [{'Key': 'outbox', 'Value': 'created:x'}]}
    result = index.handler({'queryStringParameters': {'remove_tag': 'Задания/a.json', 'tag_key': 'error'}}, None)
    assert result['statusCode'] == 403
    client.return_value.put_object_tagging.assert_not_called()
    client.return_value.generate_presigned_url.assert_not_called()
