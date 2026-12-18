"""Frost / local static light controller. GPL-3.0"""
import json, secrets, re, webbrowser, sys, hashlib
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer as HTTPServer
from threading import Lock
lock=Lock()
from openrgb import OpenRGBClient
from openrgb.utils import ModeColors, RGBColor

def layout(devices):
    targets={}
    rows=[]
    for i,d in enumerate(devices):
        kind=d.type.name
        if kind not in ('MOTHERBOARD','DRAM','GPU','COOLER','LEDSTRIP','CASE','LIGHT','ACCESSORY'): continue
        modes={m.name.lower():m for m in d.modes}
        mode=next((modes[k] for k in ('direct','static','custom','fixed','solid','steady','per-led')
          if k in modes and modes[k].color_mode in (ModeColors.PER_LED,ModeColors.MODE_SPECIFIC)),None)
        zones=[z for z in d.zones if z.leds] if mode and mode.color_mode==ModeColors.PER_LED else []
        if mode and mode.color_mode==ModeColors.PER_LED and not d.leds: mode=None
        for j,z in enumerate(zones or [None]):
            label=z.name if z else 'Whole device'
            key=hashlib.sha256(str((i,kind,d.name,j,label,len(d.leds),getattr(mode,'name',''))).encode()).hexdigest()[:24]
            rows.append(dict(key=key,name=d.name,kind=kind,zone=label,mode=mode.name if mode else 'No compatible static mode',enabled=bool(mode)))
            if mode: targets[key]=(i,mode,z.id if z else None)
    return rows,targets

def apply(devices,targets,colors):
    if not isinstance(colors,dict) or not colors or any(k not in targets or not isinstance(v,str) or not re.fullmatch('[0-9a-fA-F]{6}',v) for k,v in colors.items()):
        raise ValueError('Device list or colors changed. Scan again.')
    changed=set()
    for k,v in colors.items():
        i,m,z=targets[k]
        d=devices[i]
        if i not in changed:
            if d.active_mode!=m.id:
                d.set_mode(m.id)
                d.update()
                if d.active_mode!=m.id: raise ValueError('Mode change unconfirmed. Check OpenRGB.')
            changed.add(i)
        target=d if z is None else next(a for a in d.zones if a.id==z)
        target.set_color(RGBColor(*bytes.fromhex(v)))
    return dict(sent=len(colors))

def run(body):
    c=OpenRGBClient(name='Frost')
    try:
        rows,targets=layout(c.devices)
        return dict(rows=rows) if body is None else apply(c.devices,targets,body)
    finally: c.disconnect()

