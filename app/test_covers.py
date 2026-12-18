import unittest,tempfile
from pathlib import Path
from covers import local
class CoverTests(unittest.TestCase):
    def test_art(self):
        with tempfile.TemporaryDirectory() as tmp:
            base=Path(tmp)/'appcache/librarycache'
            deep=base/'123'/'abcdef'
            deep.mkdir(parents=True)
            data=b'\xff\xd8\xff123'
            (deep/'library_600x900.jpg').write_bytes(data)
            self.assertTrue(local(tmp,'123').startswith('data:image/jpeg'))
            self.assertEqual(local(tmp,'../123'),'')
            self.assertEqual(local(tmp,'555'),'')
            (base/'555_header.jpg').write_bytes(data)
            self.assertTrue(local(tmp,'555'))
