import json
import tempfile
import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import updates

class CleanupTests(unittest.TestCase):
    def test_cleanup_keeps_current_rollback_and_incomplete_jobs(self):
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)
            for name,done in [('build-current',True),('build-old',True),('build-failed',False)]:
                job=home/name
                for child in ('previous','new','runner'):
                    (job/child).mkdir(parents=True)
                    (job/child/'sentinel').write_text('keep')
                if done:(job/'completed').touch()
            (home/'backup.json').write_text(json.dumps({'job':'build-current'}))
            (home/'publisher.json').write_text('preserve')
            updates.cleanup_completed(home)
            self.assertTrue((home/'build-current/previous/sentinel').is_file())
            self.assertFalse((home/'build-current/new').exists())
            self.assertFalse((home/'build-current/runner').exists())
            self.assertFalse((home/'build-old').exists())
            self.assertTrue((home/'build-failed/new/sentinel').is_file())
            self.assertEqual((home/'publisher.json').read_text(),'preserve')

    def test_corrupt_pointer_never_deletes_anything(self):
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)
            (home/'build-old').mkdir()
            (home/'build-old/completed').touch()
            (home/'backup.json').write_text('{"job":"../outside"}')
            updates.cleanup_completed(home)
            self.assertTrue((home/'build-old/completed').is_file())
