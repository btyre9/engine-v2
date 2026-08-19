#!/usr/bin/env python3
"""Verify every module's SCORM zip: structurally sound, and byte-identical to the
staged output/course tree the packager builds from.

Compares against output/course (not course/) because the pipeline deliberately
transforms sources on the way in: inline-svgs rewrites slide HTML and CSS, SVG
icon files are inlined and dropped, and the zip ships player/index.html rather
than the authoring course/index.html.
"""
import os, re, zipfile, glob, hashlib, sys

# Module root: first CLI arg, else $PORSCHE_WBT_ROOT, else the directory that
# contains engine/ (this file lives at engine/scripts/). Was hardcoded to a Mac
# path, which made the script unrunnable on the Windows laptop.
BASE = (sys.argv[1] if len(sys.argv) > 1
        else os.environ.get('PORSCHE_WBT_ROOT')
        or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
if not os.path.isdir(BASE):
    sys.exit(f"module root not found: {BASE}\nPass it as an argument or set PORSCHE_WBT_ROOT.")
mods = sorted(d for d in os.listdir(BASE) if re.match(r'(?i)porsche-wbt-cc\d+$', d))
SKIP = ('._', '.DS_Store')

def sha(b): return hashlib.sha256(b).hexdigest()

print(f"{'MODULE':<20}{'SIZE':<7}{'ZIP':<9}{'LAUNCH':<8}{'GOV':<5}{'VTT':<6}{'SVG':<5}{'PTR':<5}{'vs output/course'}")
allok = True
for m in mods:
    root = os.path.join(BASE, m)
    zs = glob.glob(os.path.join(root, 'output', '*-scorm.zip'))
    if not zs:
        print(f"{m:<20}MISSING ZIP"); allok = False; continue
    zp = zs[0]
    try: zf = zipfile.ZipFile(zp)
    except Exception as e:
        print(f"{m:<20}UNREADABLE: {e}"); allok = False; continue

    names = [n for n in zf.namelist() if not n.endswith('/')]
    integ = 'OK' if zf.testzip() is None else 'CORRUPT'

    man = [n for n in names if n.endswith('imsmanifest.xml')]
    launch, prefix = '?', ''
    if man:
        prefix = man[0][:-len('imsmanifest.xml')]
        mm = re.search(r'<resource[^>]*href="([^"]+)"', zf.read(man[0]).decode('utf8', 'replace'))
        if mm:
            launch = 'ok' if (prefix + mm.group(1)) in names or mm.group(1) in names else 'MISSING'

    gov = 'ok' if any('audio-governor.js' in n for n in names) else 'NO'
    vtt = sum(1 for n in names if n.endswith('.vtt'))
    svg = sum(1 for n in names if n.lower().endswith('.svg'))
    ptr = sum(1 for i in zf.infolist()
              if 0 < i.file_size < 200 and not i.filename.endswith('/')
              and zf.read(i.filename)[:24].startswith(b'version https://git-lfs'))

    # zip vs the staged tree it was built from
    oroot = os.path.join(root, 'output', 'course')
    zmap = {n[len(prefix):]: n for n in names if n.startswith(prefix)}
    differ, absent = [], []
    for dp, dn, fn in os.walk(oroot):
        for f in fn:
            if f.startswith(SKIP[0]) or f == SKIP[1]: continue
            rel = os.path.relpath(os.path.join(dp, f), oroot).replace(os.sep, '/')
            if rel not in zmap:
                absent.append(rel); continue
            if sha(open(os.path.join(dp, f), 'rb').read()) != sha(zf.read(zmap[rel])):
                differ.append(rel)
    verdict = 'identical' if not (differ or absent) else f"MISMATCH ({len(differ)} differ, {len(absent)} missing)"

    bad = integ != 'OK' or launch != 'ok' or gov != 'ok' or svg or ptr or differ or absent
    if bad: allok = False
    print(f"{m:<20}{os.path.getsize(zp)/1e6:<7.0f}{integ:<9}{launch:<8}{gov:<5}{vtt:<6}{svg:<5}{ptr:<5}{verdict}")
    for r in (differ[:3] + absent[:3]): print(f"{'':<20}  - {r}")

print("\nALL PACKAGES CURRENT AND VALID" if allok else "\nSOME PACKAGES NEED ATTENTION")
sys.exit(0 if allok else 1)
