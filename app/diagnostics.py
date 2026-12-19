"""Read-only SunnyOS self-diagnostics. No network, personal profiles, game files or logs."""
import json
import os
import re
import shutil
import stat
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
COMPONENTS = ('Sunny-Browser.exe', 'runtime/python.exe', 'web/index.html',
              'app/worker.py', 'app/updates.py', 'Launch SunnyOS.ps1')
MANAGED = ('app', 'web', 'source', 'runtime', 'licenses', 'phone', 'iOS')
CAP = 25000

def linked(p):
    try:
        s = p.lstat()
        return stat.S_ISLNK(s.st_mode) or bool(getattr(s, 'st_file_attributes', 0) & 0x400)
    except OSError:
        return True

def size(paths, deadline):
    """Bound traversal and skip every reparse point; never follow external paths."""
    todo = list(paths)
    total = count = 0
    partial = False
    while todo:
        if count >= CAP or time.monotonic() > deadline:
            partial = True
            break
        p = todo.pop()
        count += 1
        try:
            s = p.lstat()
            if stat.S_ISLNK(s.st_mode) or getattr(s, 'st_file_attributes', 0) & 0x400:
                partial = True
                continue
            if stat.S_ISDIR(s.st_mode):
                # Do not build an unbounded list from a large directory.
                for child in p.iterdir():
                    if len(todo) + count >= CAP or time.monotonic() > deadline:
                        partial = True
                        break
                    todo.append(child)
            elif stat.S_ISREG(s.st_mode):
                total += s.st_size
        except OSError:
            partial = True
    return {'bytes': total, 'partial': partial}

def small_json(p):
    if linked(p) or p.stat().st_size > 8192:
        raise ValueError('Invalid metadata')
    return json.loads(p.read_text(encoding='utf-8-sig'))

def report(root=ROOT):
    root = Path(root)
    deadline = time.monotonic() + 1.0
    version = 'Unknown'
    try:
        p = root/'VERSION'
        if not linked(p) and p.stat().st_size <= 64:
            v = p.read_text().strip()
            if re.fullmatch(r'\d{1,5}\.\d{1,5}\.\d{1,5}', v):
                version = v
    except OSError:
        pass
    missing = [name for name in COMPONENTS if linked(root/name) or not (root/name).is_file()]
    app_size = size([root/name for name in MANAGED if (root/name).exists()] +
                    [root/name for name in COMPONENTS[:1] if (root/name).exists()], deadline)
    update = root/'.sunny-updates'
    publisher = 'Not connected'
    rollback = 'Unavailable'
    scratch = {'bytes': 0, 'partial': False}
    interrupted = 0
    if update.is_dir() and not linked(update):
        config = update/'publisher.json'
        if config.exists():
            try:
                import updates
                updates.checkfeed(small_json(config))
                publisher = 'Configured'
            except (ValueError, KeyError, TypeError, OSError):
                publisher = 'Needs attention'
        try:
            # Rollback metadata may include a large file inventory; limit it.
            pointer = update/'backup.json'
            if not linked(pointer) and pointer.stat().st_size <= 4*1024*1024:
                candidate = json.loads(pointer.read_text(encoding='utf-8-sig'))['job']
                if isinstance(candidate, str) and re.fullmatch(r'build-[a-z0-9_]+', candidate):
                    job = update/candidate
                    prev = job/'previous'
                    if not linked(job) and not linked(prev) and (prev/'Sunny-Browser.exe').is_file():
                        rollback = 'Backup present'
        except (ValueError, KeyError, TypeError, OSError):
            pass
        candidates = []
        for job in update.iterdir():
            if time.monotonic() > deadline or len(candidates) > 500:
                scratch['partial'] = True
                break
            if not re.fullmatch(r'build-[a-z0-9_]+', job.name) or linked(job) or not job.is_dir():
                continue
            if not (job/'completed').is_file():
                interrupted += 1
            for key in ('runner', 'new', 'release.zip'):
                p = job/key
                if p.exists():
                    candidates.append(p)
        measured = size(candidates, deadline)
        scratch = {'bytes': measured['bytes'], 'partial': measured['partial'] or scratch['partial']}
    return {'version': version, 'missing': missing, 'app': app_size,
            'scratch': scratch, 'rollback': rollback, 'publisher': publisher,
            'unfinished': interrupted, 'free': shutil.disk_usage(root).free}
