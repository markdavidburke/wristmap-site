#!/usr/bin/env python3
"""Makes the translated pages from the English ones.

The English pages (index.html, support.html, privacy.html) are the ones to edit. Each lang/<code>.json
gives the translation of every piece of English text. After changing either, run: python3 tools/build.py
It stops, and says what's missing, if a language lacks any text. `--list` prints the English text.
"""
import html, json, re, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://markdavidburke.github.io/wristmap-site/'
PAGES = ['index.html', 'support.html', 'privacy.html']
# Folder, the page's language code, and what the language calls itself.
LANGUAGES = [('', 'en-GB', 'English'), ('de', 'de', 'Deutsch'), ('fr', 'fr', 'Français'), ('es', 'es', 'Español'), ('it', 'it', 'Italiano'),
             ('pt-br', 'pt-BR', 'Português (BR)'), ('pl', 'pl', 'Polski'), ('cs', 'cs', 'Čeština'), ('nl', 'nl', 'Nederlands'),
             ('ja', 'ja', '日本語'), ('ko', 'ko', '한국어'), ('zh-hans', 'zh-Hans', '简体中文'), ('zh-hant', 'zh-Hant', '繁體中文')]

# The watch's own screens and the credits stay in English, and so does the language menu.
KEEP = r'<!--watch-->.*?<!--/watch-->|<div class="wrist".*?(?=<div class="chapters">)|<p class="credits".*?</p>|<button class="piece[^>]*>[^<]*|<!--languages-->.*?<!--/languages-->|<script.*?</script>'
BLOCK = r'<(?P<tag>title|h1|h2|h3|summary|li|p)(?P<rest>(?! class="go")(?: [^>]*)?)>(?P<text>(?:(?!<(?:div|h3|p|li|ul)\b).)*?)</(?P=tag)>'
SMALL = r'<(?P<tag2>a|button|strong|span)(?P<rest2>(?: [^>]*)?)>(?P<text2>[^<]+)</(?P=tag2)>'
ATTRIBUTE = r'(?P<before>(?:alt|aria-label|data-name|(?:name="description"|property="og:(?:title|description)") content)=")(?P<value>[^"]+)(?=")'
HAS_LETTERS = re.compile(r'[^\W\d_]')


def change(page, translate):
    """The page with every piece of text passed through `translate`."""
    def attributes(s):
        return re.sub(ATTRIBUTE, lambda m: m['before'] + translate(m['value']), s)

    def piece(m):
        if m['keep'] is not None:
            # A button on the big watch keeps its figures, but its name is read out and shown.
            return attributes(m['keep']) if m['keep'].startswith('<button') else m['keep']
        if m['tag']:
            tag, rest, text = m['tag'], m['rest'], m['text']
        elif m['tag2']:
            tag, rest, text = m['tag2'], m['rest2'], m['text2']
        else:
            return m['before'] + translate(m['value'])
        return f'<{tag}{attributes(rest)}>{translate(text) if HAS_LETTERS.search(re.sub("<[^>]*>", "", text)) else text}</{tag}>'

    return re.sub(f'(?P<keep>{KEEP})|{BLOCK}|{SMALL}|{ATTRIBUTE}', piece, page, flags=re.S)


def english():
    found = {}
    for name in PAGES:
        change((ROOT / name).read_text(), lambda s: found.setdefault(s, s))
    return list(found)


def tags(s):
    return sorted(re.findall(r'<[^>]*>', s))


def menu(folder, name):
    """The list of languages, each linking to this same page."""
    up, page = '../' if folder else './', '' if name == 'index.html' else name
    now = next(n for f, _, n in LANGUAGES if f == folder)
    current = ' aria-current="true"'
    links = ''.join(f'<a href="{up}{f + "/" if f else ""}{page}" lang="{code}" hreflang="{code}"{current if f == folder else ""}>{n}</a>' for f, code, n in LANGUAGES)
    globe = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18"/></svg>'
    return f'<!--languages--><details class="languages"><summary>{globe}<span>{now}</span></summary><div>{links}</div></details><!--/languages-->'


def alternates(folder, name):
    """Tells search engines where the other languages are."""
    page = '' if name == 'index.html' else name
    where = lambda f: SITE + (f + '/' if f else '') + page
    lines = [f'<link rel="canonical" href="{where(folder)}">', f'<link rel="alternate" hreflang="x-default" href="{where("")}">']
    lines += [f'<link rel="alternate" hreflang="{"en" if not f else code}" href="{where(f)}">' for f, code, _ in LANGUAGES]
    return '<!--alternates-->' + '\n'.join(lines) + '<!--/alternates-->'


def finish(page, folder, name):
    page = re.sub(r'<!--languages-->.*?<!--/languages-->', lambda _: menu(folder, name), page, flags=re.S)
    return re.sub(r'<!--alternates-->.*?<!--/alternates-->', lambda _: alternates(folder, name), page, flags=re.S)


def main():
    texts = english()
    if '--list' in sys.argv:
        print(json.dumps({str(i + 1): t for i, t in enumerate(texts)}, ensure_ascii=False, indent=1))
        return
    problems, made = [], []
    for folder, code, _ in LANGUAGES:
        words = {}
        if folder:
            words = json.loads((ROOT / 'lang' / f'{folder}.json').read_text())
            for t in texts:
                if not words.get(t):
                    problems.append(f'{folder}: no translation of "{t[:70]}"')
                elif tags(words[t]) != tags(t):
                    problems.append(f'{folder}: the tags differ in "{t[:70]}"')
                elif '"' in re.sub(r'<[^>]*>', '', words[t]):
                    problems.append(f'{folder}: a straight quote mark in "{t[:70]}"')
            problems += [f'{folder}: no longer used, "{t[:70]}"' for t in words if t not in texts]
        for name in PAGES:
            page = (ROOT / name).read_text()
            if folder:
                page = change(page, lambda s: words.get(s, s))
                page = page.replace('<html lang="en-GB">', f'<html lang="{code}">').replace('<p class="credits">', '<p class="credits" lang="en-GB">')
                page = page.replace(f'content="{SITE}"', f'content="{SITE}{folder}/"')
                page = re.sub(r'(href|src)="(images|fonts|style\.css|app\.js|languages\.js)', r'\1="../\2', page)
            made.append((ROOT / folder / name, finish(page, folder, name)))
    if problems:
        sys.exit('\n'.join(problems))
    for path, page in made:
        path.parent.mkdir(exist_ok=True)
        path.write_text(page)
    print(f'{len(made)} pages in {len(LANGUAGES)} languages')


main()
