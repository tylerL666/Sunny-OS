"""Run python -B test_sunny.py from the app directory."""
import json, tempfile
from pathlib import Path
from sunny import steam,epic,action
with tempfile.TemporaryDirectory() as d:
    p=Path(d)
    folder=p/'steamapps'
    (folder/'common'/'Example').mkdir(parents=True)
    data='"name" "Test Game"\n"installdir" "Example"\n"appid" '
    (folder/'appmanifest_123.acf').write_text(data+'"123"')
    (folder/'appmanifest_456.acf').write_text(data+'"invalid/path"')
    assert list(steam(p))==[('Steam','Test Game','steam://rungameid/123')]
    entry={'DisplayName':'Test Game','AppName':'Test123','LaunchExecutable':'x.exe','InstallLocation':d}
    (p/'x.item').write_text(json.dumps(entry))
    (p/'y.item').write_text(json.dumps(dict(entry,AppName='bad/path')))
    assert list(epic(p))==[('Epic','Test Game','com.epicgames.launcher://apps/Test123?action=launch&silent=true')]
try:action('apply',{})
except ValueError:pass
else:raise AssertionError('Empty colors accepted')
print('Passed Steam, Epic and empty apply tests.')
