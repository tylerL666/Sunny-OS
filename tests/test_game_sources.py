import sys
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'app'))
import steamtime, battlenet

class GameSources(unittest.TestCase):
    def test_active_account_minutes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root/'config').mkdir()
            (root/'config/loginusers.vdf').write_text('"users" { "76561197960265729" { "MostRecent" "1" } "76561197960265730" { "MostRecent" "0" } }')
            for account, mins in [('1', 120), ('2', 999)]:
                d = root/'userdata'/account/'config'
                d.mkdir(parents=True)
                (d/'localconfig.vdf').write_text('''"UserLocalConfigStore" {
                    "Software" { "Valve" { "Steam" { "apps" {
                        "42" { "Playtime" "'''+str(mins)+'''" "autocloud" {"Playtime" "456"} }
                        "43" {"Playtime" "0"}
                        "44" {"LastPlayed" "100"}
                        "45" {"Playtime" "-5"}
                    } } } } }''')
            self.assertEqual(steamtime.playtimes(root), {'42':120, '43':0})
            self.assertEqual(steamtime.playtimes(root, 2), {'42':999, '43':0})
            self.assertEqual(steamtime.playtimes(root, 3), {})
            (root/'config/loginusers.vdf').write_text('"users" {}')
            self.assertEqual(steamtime.playtimes(root), {})
    def test_battlenet_discovery(self):
        with tempfile.TemporaryDirectory() as tmp:
            game = Path(tmp)
            installed = dict(DisplayName='Call of Duty: Black Ops Cold War',
                             InstallLocation=str(game),
                             UninstallString='"C:/ProgramData/Battle.net/Agent/Blizzard Uninstaller.exe" --uid=zeus')
            other = dict(installed, UninstallString='steam://uninstall/1985810')
            nonexistent = dict(installed, InstallLocation=str(game/'missing'))
            wrong = dict(installed, DisplayName='Unknown game', UninstallString='Battle.net --uid=unknown')
            self.assertEqual(list(battlenet.discover([other, nonexistent, wrong, installed, installed])),
                 [('Battle.net','Call of Duty: Black Ops Cold War','battlenet://ZEUS')])
            exe = game/'BlackOpsColdWar.exe'
            exe.touch()
            self.assertEqual(len(list(battlenet.discover([dict(installed,InstallLocation='',DisplayIcon=str(exe)+',0')]))),1)

if __name__ == '__main__':
    unittest.main()
