import sqlite3
from contextlib import closing
import tempfile
import unittest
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
    def test_exact_album_is_requested_before_track_catalog(self):
        row={'artist':'Twista','album':'Kamikaze','title':'','url':'https://a.mzstatic.com/image'}
        with patch.object(a,'search',return_value=[row]) as search:
            rows,_=a.choices('Twista','Slow Jamz','Kamikaze',False,999999999,{'names':[],'mb':False})
            self.assertEqual(rows[0]['via'],'album')
            self.assertEqual(search.call_args.args[2],'album')
            self.assertEqual(search.call_count,1)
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
