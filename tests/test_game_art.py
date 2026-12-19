import sys
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'))
import gameart

class GameArtwork(unittest.TestCase):
    def test_catalog_exact_only_and_https_hosts(self):
        def request(endpoint,params):
            self.assertEqual(params['query'],'like:Example™: Game')
            return {'products':[
                {'title':'Example Game 2','coverVertical':'https://images.gog-statics.com/wrong.jpg'},
                {'title':'Example Game','coverVertical':'https://evil.test/inject.jpg'},
                {'title':'Example Game','coverVertical':'https://images.gog-statics.com/right.jpg','coverHorizontal':'https://images.gog-statics.com/hero.jpg','slug':'example_game'},
            ]}
        covers,heroes=gameart.gog_results('Example™: Game',request)
        self.assertEqual([a['url'] for a in covers],['https://images.gog-statics.com/right.jpg'])
        self.assertEqual(heroes[0]['source'],'GOG')
        self.assertFalse(gameart.allowed('https://images.gog-statics.com.evil.test/file'))
        self.assertFalse(gameart.allowed('https://evil.test@images.gog-statics.com/file'))
        self.assertFalse(gameart.allowed('http://images.gog-statics.com/file'))
    def test_wikipedia_requires_exact_game_and_portrait(self):
        def pg(title,desc,filename,w,h):
            return {'title':title,'terms':{'description':[desc]},'pageimage':filename,
                    'thumbnail':{'width':w,'height':h,'source':'https://upload.wikimedia.org/x/'+filename}}
        def request(endpoint,params):
            self.assertEqual(params['pilimit'],8)
            return {'query':{'pages':[
                pg('Example (video game)','2020 video game','Example_cover.jpg',400,600),
                pg('Example 2','2020 video game','wrong.jpg',400,600),
                pg('Example','person','person.jpg',400,600),
                pg('Example','video game','logo.png',400,600),
                pg('Example','video game','cover-art.jpg',900,500),
            ]}}
        covers,heroes=gameart.wiki_results('Example',request)
        self.assertEqual(len(covers),1)
        self.assertEqual(len(heroes),1)
        self.assertIn('File:',covers[0]['page'])
    def test_provider_failure_and_publisher_art(self):
        def request(endpoint,params):
            if endpoint==gameart.GOG:raise OSError('offline')
            return {'query':{'pages':[]}}
        self.assertEqual(gameart.lookup('Example',request),{'covers':[],'heroes':[]})
        self.assertEqual(gameart.official('battlenet://ZEUS','Cold War')['hero']['source'],'Battle.net')
        self.assertEqual(gameart.official('steam://rungameid/123','Other'),{})
        # Invalid catalog record previously associated the Cold War image with Diablo.
        self.assertEqual(gameart.official('battlenet://OSI','Diablo II'),{})

    def test_ttw_exact_mod_aliases_use_dedicated_cover_and_heroes(self):
        def unexpected(*args):raise AssertionError('known mod should not need catalog searches')
        for title in ('Tale of Two Wastelands','Fallout: Tale of Two Wastelands','TTW','Fallout Tales of Two Wastelands'):
            art=gameart.lookup(title,unexpected)
            self.assertEqual(art['covers'][0]['width'],2000)
            self.assertEqual(art['covers'][0]['height'],3000)
            self.assertEqual(art['covers'][0]['source'],'LaunchBox community')
            self.assertTrue(all(gameart.allowed(a['url']) for a in art['covers']+art['heroes']))
        self.assertIsNone(gameart.community_mod('Fallout: New Vegas'))
        self.assertIsNone(gameart.community_mod('Tale of Two Wastelands 2'))

    def test_concept_fallback_requires_exact_named_hd_and_open_license(self):
        def img(name,w=2560,h=1440,license='CC BY-SA 4.0',artist='<b>Artist</b>',host='upload.wikimedia.org'):
            return {'title':'File:'+name,'imageinfo':[{'mime':'image/jpeg','thumbwidth':w,'thumbheight':h,
                'thumburl':'https://'+host+'/'+name.replace(' ','_'),
                'extmetadata':{'LicenseShortName':{'value':license},'Artist':{'value':artist}}}]}
        def request(endpoint,params):
            self.assertEqual(endpoint,gameart.COMMONS)
            self.assertEqual(params['gsrnamespace'],6)
            self.assertEqual(params['gsrlimit'],8)
            return {'query':{'pages':[
                img('Example concept art.jpg'),
                img('Example 2 concept art.jpg'),
                img('Example concept art tiny.jpg',800,450),
                img('Example concept art portrait.jpg',2000,3000),
                img('Example concept art copyrighted.jpg',license='All rights reserved'),
                img('Example concept art wrong host.jpg',host='example.net'),
                img('Example concept art no credit.jpg',artist=''),
            ]}}
        heroes=gameart.concept_art('Example',request)['heroes']
        self.assertEqual(len(heroes),1)
        self.assertEqual(heroes[0]['artist'],'Artist')
        self.assertEqual(heroes[0]['width'],2560)
        self.assertIn('commons.wikimedia.org/wiki/File:',heroes[0]['page'])
        self.assertIn('CC BY-SA',heroes[0]['source'])

    def test_concept_empty_when_provider_unavailable(self):
        def unavailable(*args):raise OSError('offline')
        self.assertEqual(gameart.concept_art('Example',unavailable),{'heroes':[]})

    def test_steam_game_screens_only_use_matching_game_and_safe_host(self):
        def req(endpoint,params):
            self.assertEqual(endpoint,gameart.STEAM_DETAILS)
            self.assertEqual(params['appids'],'123')
            return {'123':{'success':True,'data':{'steam_appid':123,'type':'game','screenshots':[
                {'path_full':'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/123/ss_a.jpg'},
                {'path_full':'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/999/ss_b.jpg'},
                {'path_full':'https://evil.test/apps/123/ss_c.jpg'}]}}}
        self.assertEqual(len(gameart.steam_screens('123','Game',req)['heroes']),1)
        self.assertEqual(gameart.steam_screens('not-id','Game',req)['heroes'],[])
        def restricted(*args):
            result=req(*args)
            result['123']['data']['content_descriptors']={'ids':[3]}
            return result
        self.assertEqual(gameart.steam_screens('123','Game',restricted)['heroes'],[])

    def test_local_hero_preference_never_reads_portrait_as_hero(self):
        import tempfile,covers
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)/'appcache'/'librarycache'
            root.mkdir(parents=True)
            (root/'123_library_600x900.jpg').write_bytes(b'\xff\xd8\xffportrait')
            self.assertEqual(covers.local(temp,'123',hero=True),'')
            (root/'123_library_hero.jpg').write_bytes(b'\xff\xd8\xfflandscape')
            self.assertTrue(covers.local(temp,'123',hero=True).startswith('data:image/jpeg;base64,'))

if __name__=='__main__':unittest.main()
