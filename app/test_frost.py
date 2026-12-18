from frost import layout,apply,ModeColors
from types import SimpleNamespace as Obj
calls=[]
def fake(name,kind):
 return Obj(name=name,type=Obj(name=kind),active_mode=0,modes=[Obj(name="Direct",id=0,color_mode=ModeColors.PER_LED)],leds=[1],zones=[Obj(id=0,leds=[1],name='Logo',set_color=lambda rgb:calls.append((name,rgb.red,rgb.green,rgb.blue)))])
devices=[fake('Razer','MOUSE'),fake('3060','GPU'),fake('Board','MOTHERBOARD'),fake('Fixed','GPU')]
devices[-1].modes=[]
rows,targets=layout(devices)
assert len(rows)==3 and not rows[-1]['enabled']
apply(devices,targets,{rows[0]['key']:'83d8ff'})
assert calls==[('3060',131,216,255)]
for invalid in ({'preview':'ffffff'},{rows[0]['key']:'oops'},{}):
 try:apply(devices,targets,invalid)
 except ValueError:continue
 raise AssertionError()
print('Passed GPU isolation, fixed-light mode, stale selection and invalid color checks.')
