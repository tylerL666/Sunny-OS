import json
import tempfile
import unittest
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import diagnostics

class DiagnosticsTests(unittest.TestCase):
    def test_report_only_scans_managed_install_and_update_scratch(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            (root/'VERSION').write_text('7.5.1')
            for name in diagnostics.COMPONENTS:
                file=root/name
                file.parent.mkdir(parents=True,exist_ok=True)
                file.write_bytes(b'x'*10)
            (root/'private-profile').mkdir()
            (root/'private-profile'/'account').write_bytes(b'x'*10000)
            job=root/'.sunny-updates'/'build-example'
            (job/'previous').mkdir(parents=True)
            (job/'previous'/'Sunny-Browser.exe').write_bytes(b'x'*5000)
            (job/'new').mkdir()
            (job/'new'/'scratch').write_bytes(b'x'*20)
            (root/'.sunny-updates'/'backup.json').write_text(json.dumps({'job':'build-example'}))
            report=diagnostics.report(root)
            self.assertEqual(report['version'],'7.5.1')
            self.assertEqual(report['missing'],[])
            self.assertEqual(report['scratch']['bytes'],20)
            self.assertEqual(report['rollback'],'Backup present')
            self.assertEqual(report['unfinished'],1)
            self.assertLess(report['app']['bytes'],1000)
            self.assertNotIn(str(root),json.dumps(report))
            self.assertTrue((root/'private-profile'/'account').exists())

    def test_never_follows_symlink(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            (root/'outside').write_bytes(b'x'*5000)
            try:(root/'link').symlink_to(root/'outside')
            except OSError:self.skipTest('Symbolic links unavailable')
            result=diagnostics.size([root/'link'],float('inf'))
            self.assertEqual(result['bytes'],0)
            self.assertTrue(result['partial'])
