"""Read Steam's local playtime cache; no authentication, writes, or network."""
import re

_TOKEN = re.compile(r'//[^\r\n]*|"(?:\\.|[^"\\])*"|[{}]|[^\s{}"]+')
_OFFSET = 76561197960265728

def read_vdf(path):
    try:
        with path.open('r', encoding='utf-8-sig', errors='replace') as f:
            text = f.read(16 * 1024 * 1024 + 1)
        if len(text) > 16 * 1024 * 1024:
            return {}
        root = {}
        stack = [root]
        key = None
        for match in _TOKEN.finditer(text):
            token = match.group()
            if token.startswith('//'):
                continue
            if token == '{':
                if key is None or len(stack) >= 64:
                    return {}
                child = {}
                stack[-1][key] = child
                stack.append(child)
                key = None
            elif token == '}':
                if len(stack) == 1 or key is not None:
                    return {}
                stack.pop()
            else:
                value = token[1:-1] if token.startswith('"') else token
                if key is None:
                    key = value.lower()
                else:
                    stack[-1][key] = value
                    key = None
        return root if len(stack) == 1 and key is None else {}
    except OSError:
        return {}

def playtimes(root, active_user=None):
    """Return app ID -> cached minutes for the active/last-used account only."""
    account = str(active_user or '')
    if not account.isdigit() or not 0 < int(account) < 2**32:
        users = read_vdf(root / 'config/loginusers.vdf').get('users', {})
        recent = []
        if isinstance(users, dict):
            for uid, user in users.items():
                if uid.isdigit() and isinstance(user, dict) and user.get('mostrecent') == '1':
                    low = int(uid) - _OFFSET
                    if 0 < low < 2**32:
                        recent.append(str(low))
        if len(recent) != 1:
            return {}
        account = recent[0]
    node = read_vdf(root / 'userdata' / account / 'config/localconfig.vdf')
    for key in ('userlocalconfigstore', 'software', 'valve', 'steam', 'apps'):
        node = node.get(key, {}) if isinstance(node, dict) else {}
    results = {}
    if isinstance(node, dict):
        for app, values in node.items():
            if not re.fullmatch(r'[0-9]{1,10}', app) or not isinstance(values, dict):
                continue
            minutes = values.get('playtime')
            if isinstance(minutes, str) and re.fullmatch(r'[0-9]{1,10}', minutes):
                results[app] = int(minutes)
    return results
