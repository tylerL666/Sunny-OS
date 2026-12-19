import sqlite3
from contextlib import closing
import tempfile
import unittest
import json
import threading
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from app import albumart as a

class MemoryArtworkTest(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.db=Path(self.tmp.name)/'covers.db'
        self.patch=patch.object(a,'DB',self.db)
        self.patch.start()
        a.RAM_COVERS.clear()
        with a.db() as con:con.execute("INSERT OR REPLACE INTO prefs VALUES('mb',0)")
    def tearDown(self):
        a.RAM_COVERS.clear()
        self.patch.stop()
        self.tmp.cleanup()
    def test_migration_removes_only_automatic_covers(self):
        with a.db() as con:
            con.execute("INSERT INTO covers VALUES('old','artist','album',?,1)",(b'x'*1000,))
            con.execute("INSERT INTO names VALUES('artist','Artist','Another Name')")
            con.execute("DELETE FROM prefs WHERE id='ram_covers_v1'")
        info=a.options()
        self.assertEqual(info['names'],[('Artist','Another Name')])
        self.assertEqual(info['count'],0)
        with closing(sqlite3.connect(self.db)) as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM covers").fetchone()[0],0)
    def test_exact_track_then_album_fallback(self):
        row={'artist':'Twista','album':'Kamikaze','title':'','url':'https://a.mzstatic.com/image'}
        with patch.object(a,'search',return_value=[row]) as search:
            rows,_=a.choices('Twista','Slow Jamz','Kamikaze',False,999999999,{'names':[],'mb':False})
            self.assertEqual(rows[0]['via'],'album')
            self.assertEqual([call.args[2] for call in search.call_args_list],['song','song','album'])
    def test_download_checks_encoded_resolution_not_requested_size(self):
        def jpeg(size):
            return b'\xff\xd8\xff\xc0\x00\x11\x08'+size.to_bytes(2,'big')*2+b'\x03\x01\x11\x00\x02\x11\x00\x03\x11\x00'
        low=jpeg(100);high=jpeg(1200)
        self.assertEqual(a.jpeg_dimensions(high),(1200,1200))
        self.assertEqual(a.jpeg_dimensions(b'not a jpeg'),(0,0))
        with patch.object(a,'fetch',side_effect=[low,high]) as fetch:
            row={'url':'https://a.mzstatic.com/image/100x100bb.jpg'}
            self.assertEqual(a.download(row,999999999),high)
            self.assertEqual(fetch.call_count,2)
    def test_stylized_artist_title_only_fallback_still_verifies_artist(self):
        row={'artist':'$uicideboy$','album':'Grey Sheep II','title':'A Girl Named Drool and a Pack of Kools','url':'https://a.mzstatic.com/image'}
        wrong=dict(row,artist='Another artist',url='https://a.mzstatic.com/wrong')
        def search(who,term,entity,deadline):
            return [wrong,row] if who=='' and entity=='song' else []
        with patch.object(a,'search',side_effect=search):
            rows,_=a.choices('$uicideboy$',row['title'],row['album'],False,999999999,{'names':[],'mb':False})
        self.assertEqual([r['artist'] for r in rows],['$uicideboy$'])
    @staticmethod
    def jpeg(size):
        return b'\xff\xd8\xff\xc0\x00\x11\x08'+size.to_bytes(2,'big')*2+b'\x03\x01\x11\x00\x02\x11\x00\x03\x11\x00'
    def test_deezer_rejects_wrong_artist_and_album(self):
        def item(who,album,url):
            return {'artist':{'name':who},'title':'Song','album':{'title':album,'cover_xl':url}}
        correct='https://e-cdns-images.dzcdn.net/images/cover/correct.jpg'
        payload={'data':[item('Wrong','Release','https://e-cdns-images.dzcdn.net/wrong.jpg'),item('Artist','Other','https://e-cdns-images.dzcdn.net/other.jpg'),item('Artist','Release',correct)]}
        def fake(url,*args):
            return json.dumps(payload).encode() if 'api.deezer.com' in url else self.jpeg(1000)
        with patch.object(a,'scoped_fetch',side_effect=fake),patch.object(a,'alternate_rate',return_value=True):
            row,data=a.deezer_art('Artist','Song','Release',999999999,{'names':[],'mb':True})
        self.assertEqual(row['url'],correct)
        self.assertEqual(a.jpeg_dimensions(data),(1000,1000))
    def test_cover_archive_requires_exact_artist_release_and_group(self):
        rid='7b6ae045-35bc-4ffb-98ec-cf40dda5b575';gid='6040ed65-86ab-4a69-9fdc-996e14eeb218'
        release={'id':rid,'release-group':{'id':gid},'title':'Grey Sheep II','status':'Official','artist-credit':[{'name':'$uicideboy$'}]}
        wrong=dict(release,**{'artist-credit':[{'name':'Wrong'}]})
        with patch.object(a,'mb_json',return_value={'releases':[wrong,release]}),patch.object(a,'scoped_fetch',return_value=self.jpeg(1200)) as fetch:
            row,data=a.archive_art('$uicideboy$','A Girl Named Drool and a Pack of Kools','Grey Sheep II',999999999,{'names':[],'mb':True})
        self.assertEqual(row['via'],'archive')
        self.assertIn(gid,fetch.call_args.args[0])
        self.assertEqual(a.jpeg_dimensions(data),(1200,1200))
    def test_alternate_catalog_used_when_apple_fails(self):
        with a.db() as con:con.execute("INSERT OR REPLACE INTO prefs VALUES('mb',1)")
        row={'artist':'Artist','album':'Release','via':'deezer'}
        with patch.object(a,'choices',side_effect=ValueError('Apple unavailable')),patch.object(a,'secondary_art',return_value=(row,self.jpeg(1000))) as fallback:
            result=a.lookup({'artist':'Artist','title':'Song','album':'Release'})
            self.assertEqual(result['via'],'deezer')
            self.assertEqual(a.lookup({'artist':'Artist','title':'Other','album':'Release'})['via'],'memory')
        self.assertEqual(fallback.call_count,1)
    def test_medium_cover_triggers_high_quality_alternate(self):
        with a.db() as con:con.execute("INSERT OR REPLACE INTO prefs VALUES('mb',1)")
        primary={'artist':'Artist','album':'Release','via':'song'}
        better=dict(primary,via='archive')
        with patch.object(a,'choices',return_value=([primary],['Artist'])),patch.object(a,'download',return_value=self.jpeg(800)),patch.object(a,'secondary_art',return_value=(better,self.jpeg(1200))) as alt:
            result=a.lookup({'artist':'Artist','title':'Song','album':'Release'})
            self.assertEqual(result['via'],'archive')
            self.assertEqual(alt.call_count,1)
    def test_low_resolution_cache_can_expire_for_upgrade(self):
        row={'artist':'Artist','album':'Release','via':'song'}
        data={'artist':'Artist','title':'Song','album':'Release'}
        with patch.object(a,'choices',return_value=([row],['Artist'])),patch.object(a,'download',side_effect=[self.jpeg(800),self.jpeg(1200)]) as download:
            a.lookup(data)
            ident=next(iter(a.RAM_COVERS))
            entry=a.RAM_COVERS[ident]
            a.RAM_COVERS[ident]=(*entry[:3],entry[3]-46)
            self.assertEqual(a.lookup(data)['via'],'song')
            self.assertEqual(download.call_count,2)
    def test_provider_host_allowlist(self):
        self.assertTrue(a.https_host('https://ia123.archive.org/art.jpg',a.archive_host))
        self.assertFalse(a.https_host('https://archive.org.attacker.example/art.jpg',a.archive_host))
        self.assertFalse(a.https_host('https://archive.org@attacker.example/art.jpg',a.archive_host))
        self.assertFalse(a.https_host('http://archive.org/art.jpg',a.archive_host))
    def test_same_album_requests_share_lookup(self):
        data={'artist':'Artist','album':'Release','title':'Song'}
        row={'artist':'Artist','album':'Release','url':'https://a.mzstatic.com/image','via':'song'}
        entered=threading.Event();finish=threading.Event()
        def slow(*args):
            entered.set();finish.wait(3);return ([row],['Artist'])
        with patch.object(a,'choices',side_effect=slow) as choices,patch.object(a,'download',return_value=b'x'*1024):
            with ThreadPoolExecutor(max_workers=2) as pool:
                first=pool.submit(a.lookup,data)
                self.assertTrue(entered.wait(2))
                second=pool.submit(a.lookup,dict(data,title='Another Song'))
                finish.set()
                self.assertTrue(first.result(timeout=3)['url'])
                self.assertTrue(second.result(timeout=3)['url'])
            self.assertEqual(choices.call_count,1)
    def test_automatic_lookup_uses_bounded_memory_not_disk(self):
        data={'op':'auto','artist':'Artist','title':'Song'}
        result=[{'artist':'Artist','album':'Release','url':'https://a.mzstatic.com/image','via':'song'}]
        with patch.object(a,'choices',return_value=(result,['Artist'])) as choices,patch.object(a,'download',return_value=b'x'*1024):
            self.assertEqual(a.lookup(data)['via'],'song')
            self.assertEqual(a.lookup(data)['via'],'memory')
            self.assertEqual(choices.call_count,1)
            for i in range(5):
                a.lookup(dict(data,title='Song '+str(i)))
        self.assertLessEqual(len(a.RAM_COVERS),a.RAM_COUNT)
        self.assertLessEqual(sum(len(v[2]) for v in a.RAM_COVERS.values()),a.RAM_LIMIT)
        with closing(sqlite3.connect(self.db)) as con:
            self.assertEqual(con.execute("SELECT COUNT(*) FROM covers").fetchone()[0],0)

if __name__=='__main__':
    unittest.main()

