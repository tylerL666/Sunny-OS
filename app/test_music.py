import unittest,datetime,music
from types import SimpleNamespace as NS
from unittest.mock import AsyncMock

class MusicTest(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        def player(app):
            delta=datetime.timedelta
            return NS(source_app_user_model_id=app,
                get_playback_info=lambda:NS(playback_status=4,playback_rate=1,controls=NS(is_playback_position_enabled=True)),
                get_timeline_properties=lambda:NS(start_time=delta(),end_time=delta(seconds=140),position=delta(seconds=3),last_updated_time=datetime.datetime.now(datetime.timezone.utc)),
                try_get_media_properties_async=AsyncMock(return_value=NS(title='Low Key',album_title='',artist='Artist',thumbnail=None)),
                try_change_playback_position_async=AsyncMock(return_value=True))
        self.chrome=player('Chrome')
        self.spotify=player('Spotify')
        music.manager=NS(get_current_session=lambda:self.spotify,get_sessions=lambda:[self.spotify,self.chrome])
    def tearDown(self):
        music.manager=None
    async def test_priority(self):
        data=await music.execute({})
        self.assertEqual(data['track']['name'],'Google Chrome')
        self.assertEqual(data['track']['art'],'')
        self.assertTrue(data['track']['seek'])
        manual=await music.execute({'source':data['sources'][0]['id']})
        self.assertEqual(manual['track']['name'],'Spotify')
    async def test_seek(self):
        await music.execute(dict(cmd='seek',ratio=.5))
        self.chrome.try_change_playback_position_async.assert_awaited_once_with(700000000)
    async def test_closed(self):
        music.manager.get_sessions=lambda:[]
        self.assertIsNone((await music.execute({}))['track'])
        with self.assertRaises(ValueError):await music.execute({'cmd':'play'})
    def test_playing_first(self):
        self.assertEqual(music.choose([dict(name='Google Chrome',current=True,playing=False),dict(name='Spotify',current=False,playing=True)],'auto')['name'],'Spotify')
if __name__=='__main__':unittest.main()
