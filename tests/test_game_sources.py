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
            wrong = dict(installed, DisplayName='Battle.net', UninstallString='Battle.net --uid=battle.net')
            self.assertEqual(list(battlenet.discover([other, nonexistent, wrong, installed, installed])),
                 [('Battle.net','Call of Duty: Black Ops Cold War','battlenet://ZEUS')])
            exe = game/'BlackOpsColdWar.exe'
            exe.touch()
            self.assertEqual(len(list(battlenet.discover([dict(installed,InstallLocation='',DisplayIcon=str(exe)+',0')]))),1)

    def test_database_and_all_registry_games(self):
        def vi(v):
            out=bytearray()
            while v>127:
                out.append((v&127)|128);v>>=7
            out.append(v)
            return bytes(out)
        def msg(n,v):
            if isinstance(v,str):v=v.encode()
            return vi(n*8+2)+vi(len(v))+v
        def bit(n,v):return vi(n*8)+vi(v)
        def product(uid,code,path,installed=True):
            return msg(1,msg(1,uid)+msg(2,code)+msg(3,msg(1,str(path)))+msg(4,msg(1,bit(1,int(installed)))))
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)
            pro=root/'Overwatch';pro.mkdir()
            diablo=root/'Diablo IV';diablo.mkdir()
            unknown=root/'New Game';unknown.mkdir();(unknown/'.build.info').touch()
            db=root/'product.db'
            db.write_bytes(product('prometheus','pro',pro)+product('fen','fen',diablo,False)+product('new','new',unknown)+product('agent','agent',root))
            records=[dict(DisplayName='Hearthstone',InstallLocation=str(root),UninstallString='Battle.net --uid=hs_beta'),
                     dict(DisplayName='Overwatch',InstallLocation=str(pro),UninstallString='Battle.net --uid=prometheus')]
            result=list(battlenet.discover(records,db))
            self.assertEqual({x[2] for x in result},{'battlenet://Pro','battlenet://WTCG','battlenet://NEW'})
            self.assertEqual(len(result),3)
            db.write_bytes(b'\x0a\xff')
            self.assertEqual(len(list(battlenet.discover(records,db))),2)

    def test_launcher_ready_then_targeted_command(self):
        with tempfile.TemporaryDirectory() as tmp:
            folder=Path(tmp)/'Battle.net';folder.mkdir()
            exe=folder/'Battle.net.exe';exe.touch()
            records=[dict(DisplayName='Battle.net',InstallLocation=str(folder),UninstallString='Battle.net --uid=battle.net')]
            self.assertEqual(battlenet.client_path(records,{}),exe)
            calls=[];delays=[];counts=iter([0,1,3])
            result=battlenet.launch('ZEUS',exe,count=lambda:next(counts),sleep=delays.append,
                start=lambda args,**kw:calls.append((args,kw)),now=lambda:0)
            self.assertTrue(result['requested'])
            self.assertEqual(calls[0][0],[str(exe)])
            self.assertIn('--exec="launch ZEUS"',calls[1][0])
            self.assertEqual(delays,[1,5])
            self.assertFalse(calls[1][1]['shell'])
            calls.clear()
            battlenet.launch('Pro',exe,count=lambda:3,start=lambda args,**kw:calls.append((args,kw)))
            self.assertEqual(len(calls),1)
            self.assertIn('--exec="launch Pro"',calls[0][0])
            with self.assertRaises(ValueError):
                battlenet.launch('ZEUS & calc',exe)

if __name__ == '__main__':
    unittest.main()

