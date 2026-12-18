import json
from urllib.request import urlopen, Request
from urllib.parse import urlencode

def search(data):
    key=str(data.get('apiKey','')).strip()
    query=str(data.get('query','')).strip()[:200]
    if not key or not query: raise ValueError('Enter a YouTube Data API key and a search term.')
    url='https://www.googleapis.com/youtube/v3/search?'+urlencode(dict(part='snippet',type='video',videoEmbeddable='true',videoCategoryId='10',maxResults=15,q=query,key=key))
    try:
        with urlopen(Request(url,headers={'User-Agent':'SunnyOS/4.2'}),timeout=9) as response:
            obj=json.load(response)
    except Exception as e:
        raise ValueError('YouTube search failed. Check your key, API quota and connection.') from e
    return {'items':[dict(id=x['id']['videoId'],title=x['snippet']['title'],channel=x['snippet']['channelTitle']) for x in obj.get('items',[]) if x.get('id',{}).get('videoId')]}
