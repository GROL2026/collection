#!/usr/bin/env python3
"""Builds data/bottles.json and data/collections.json from the Bourbon Collector's
Handbook 2026 (edition of Nov 25, 2026).  Run from the repo root:  python tools/build_catalog.py

Step 2 (the crawler/database) will replace/extend data/bottles.json with the same
bottle shape:  id, brand, name, producer, cat, proof, age, year, note
"""
import json, os, re

BOTTLES = {}
COLLS = []


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')


def B(id, brand, name, producer, cat='bourbon', proof=None, age=None, year=None, note=''):
    if id in BOTTLES:
        raise SystemExit('duplicate bottle id ' + id)
    d = dict(id=id, brand=brand, name=name, producer=producer, cat=cat)
    if proof is not None: d['proof'] = proof
    if age is not None: d['age'] = age
    if year is not None: d['year'] = year
    if note: d['note'] = note
    BOTTLES[id] = d
    return id


def C(id, name, producer, kind, group, summary, completion='', priority='', watch='', items=(),
      goals=(), rank=None, annual_rank=None, appeal='', difficulty='', target='', phase=None,
      status='Watch', related=(), guidance=''):
    """items: (bottle_id, role, scope[, note]) with scope core|ext|opt|open"""
    its = []
    for t in items:
        bid, role, scope = t[0], t[1], t[2]
        note = t[3] if len(t) > 3 else ''
        if bid not in BOTTLES:
            raise SystemExit('unknown bottle %s in %s' % (bid, id))
        its.append(dict(bid=bid, role=role, scope=scope, note=note))
    gl = []
    for label, ids in goals:
        for i in ids:
            if i not in BOTTLES: raise SystemExit('unknown goal bottle %s in %s' % (i, id))
        gl.append(dict(label=label, ids=list(ids)))
    d = dict(id=id, name=name, producer=producer, kind=kind, group=group, summary=summary,
             completion=completion, priority=priority, watch=watch, items=its, goals=gl,
             target=target, status=status, related=list(related), guidance=guidance)
    if rank: d['rank'] = rank
    if annual_rank: d['annualRank'] = annual_rank
    if appeal: d['appeal'] = appeal
    if difficulty: d['difficulty'] = difficulty
    if phase: d['phase'] = phase
    COLLS.append(d)


BT, HH, WT, OF, BF, JB = 'Buffalo Trace', 'Heaven Hill', 'Wild Turkey', 'Old Forester', 'Brown-Forman', 'James B. Beam'
FAM, ANN, ADD = 'Core families', 'Annual & limited series', 'Additional opportunities'

# ---------------------------------------------------------------- 01 W.L. Weller
wl = 'W.L. Weller'
ids = [
    B('weller-special-reserve', wl, 'W.L. Weller Special Reserve', BT, proof=90, note='Green label; entry-level anchor.'),
    B('weller-antique-107', wl, 'W.L. Weller Antique 107', BT, proof=107, note='Red label; higher-proof wheated expression.'),
    B('weller-12', wl, 'W.L. Weller 12 Year', BT, proof=90, age='12 Year', note='Black label; age-stated anchor.'),
    B('weller-full-proof', wl, 'W.L. Weller Full Proof', BT, proof=114, note='Blue label; original barrel-entry proof, not necessarily barrel proof.'),
    B('weller-cypb', wl, 'W.L. Weller C.Y.P.B.', BT, proof=95, note='White label; crowdsourced recipe concept.'),
    B('weller-single-barrel', wl, 'W.L. Weller Single Barrel', BT, proof=97, note='Orange label; scarce recurring expression.'),
]
rainbow = ids[:]
wlw = B('wlw', 'William Larue Weller', 'William Larue Weller', BT, note='Uncut BTAC annual release; vintage is essential.')
emmer = B('daniel-weller-emmer', 'Daniel Weller', 'Daniel Weller Emmer Wheat', BT, year=2023, note='2023 inaugural release; collect by wheat strain.')
spelt = B('daniel-weller-spelt', 'Daniel Weller', 'Daniel Weller Spelt Wheat', BT, year=2026, age='10 Year', note='2026 second release; 10-year bourbon.')
mill = B('weller-millennium', wl, 'Weller Millennium', BT, cat='blend', note='Trophy. Blend includes bourbon and wheat whiskey; not a pure bourbon expression.')
C('weller', 'W.L. Weller', BT, 'Expression family', FAM,
  'Wheated bourbon. The traditional six-label rainbow: distinct bottle identities, meaningful variation and a clear endpoint, with a prestigious extension.',
  completion='Complete the six-label rainbow first. A master-level Weller collection may add one William Larue Weller, both Daniel Weller editions and Millennium, but those are not required for the rainbow.',
  priority='Seek Single Barrel and C.Y.P.B. when legitimate opportunities arise. Fill the readily available gaps later. A private-pick Full Proof is an optional variant, not an additional core expression.',
  watch='Record label generation, proof and store-pick designation; do not mistake multiple picks for different core expressions.',
  items=[(i, 'Core', 'core') for i in rainbow] + [
      (wlw, 'Extension', 'ext', 'Uncut BTAC annual release; vintage is essential.'),
      (emmer, 'Extension', 'ext'), (spelt, 'Extension', 'ext'), (mill, 'Trophy', 'ext')],
  goals=[('Weller rainbow (6)', rainbow), ('Master Weller (rainbow + WLW, both Daniel Weller, Millennium)', rainbow + [wlw, emmer, spelt, mill])],
  rank=1, appeal='Exceptional', difficulty='High', target='6 core labels', phase=1, status='Active', related=['btac-rep'])

# ---------------------------------------------------------------- 02 Van Winkle
vw = 'Van Winkle'
v10 = B('orvw-10', vw, 'Old Rip Van Winkle 10 Year', BT, proof=107, age='10 Year', note='Attainable entry relative to the other labels.')
v12 = B('vwsr-12', vw, 'Van Winkle Special Reserve 12 Year', BT, proof=90.4, age='12 Year', note='Often called Lot B.')
vr13 = B('vw-rye-13', vw, 'Van Winkle Family Reserve Rye 13 Year', BT, cat='rye', proof=95.6, age='13 Year', note='Distinct grain category.')
v15 = B('pvw-15', vw, 'Pappy Van Winkle 15 Year', BT, proof=107, age='15 Year', note='Signature higher-proof Pappy.')
v20 = B('pvw-20', vw, 'Pappy Van Winkle 20 Year', BT, proof=90.4, age='20 Year', note='Prestige age statement.')
v23 = B('pvw-23', vw, 'Pappy Van Winkle 23 Year', BT, proof=95.6, age='23 Year', note='Senior regular expression.')
v25 = B('orvw-25', vw, 'Old Rip Van Winkle 25 Year', BT, age='25 Year', note='Exceptional historical/special release, not annual core.')
C('van-winkle', 'Van Winkle', 'Buffalo Trace / Old Rip Van Winkle', 'Annual family', FAM,
  'Prestige collection. A modern six-bottle family, five wheated bourbons and one rye. A matching annual set is more demanding than collecting any-year examples.',
  completion='Six bottles for the full modern family, five if strictly bourbon-only. For a matched annual set, require documented common release year; vintage is not simply the age statement.',
  priority='Start with 10 and 12 when opportunities arise. Reserve substantial discretionary funds for the rye, 15, 20 and 23. Set a separate scope and budget for pre-Buffalo Trace or Stitzel-Weller-era bottlings.',
  watch='High-value historical bottles demand independently verifiable provenance; original boxes and certificates matter.',
  items=[(v10, 'Core', 'core'), (v12, 'Core', 'core'), (vr13, 'Core / rye', 'core'), (v15, 'Core', 'core'),
         (v20, 'Core', 'core'), (v23, 'Core', 'core'), (v25, 'Trophy', 'ext')],
  goals=[('Modern family (6)', [v10, v12, vr13, v15, v20, v23]), ('Bourbon-only (5)', [v10, v12, v15, v20, v23])],
  rank=2, appeal='Exceptional', difficulty='Extreme', target='6 annual labels', phase=4)

# ---------------------------------------------------------------- 03 E.H. Taylor
eht = 'E.H. Taylor'
t_sb = B('taylor-small-batch', eht, 'E.H. Taylor Small Batch', BT, proof=100, note='Bottled-in-bond.')
t_sib = B('taylor-single-barrel', eht, 'E.H. Taylor Single Barrel', BT, proof=100, note='Bottled-in-bond; barrel-specific.')
t_bp = B('taylor-barrel-proof', eht, 'E.H. Taylor Barrel Proof', BT, note='Uncut; record batch, proof and year.')
t_rye = B('taylor-straight-rye', eht, 'E.H. Taylor Straight Rye', BT, cat='rye', proof=100, note='Rye, not bourbon.')
t_bprye = B('taylor-barrel-proof-rye', eht, 'E.H. Taylor Barrel Proof Rye', BT, cat='rye', note='Uncut rye; limited recurring release.')
t_arch = [
    B('taylor-old-fashioned-sour-mash', eht, 'E.H. Taylor Old Fashioned Sour Mash', BT, note='Early historical release.'),
    B('taylor-warehouse-c-tornado', eht, 'E.H. Taylor Warehouse C Tornado Surviving', BT, note='Do not confuse with later Warehouse C.'),
    B('taylor-cured-oak', eht, 'E.H. Taylor Cured Oak', BT, note='Special wood treatment.'),
    B('taylor-seasoned-wood', eht, 'E.H. Taylor Seasoned Wood', BT, note='Seasoned wood maturation experiment.'),
    B('taylor-four-grain', eht, 'E.H. Taylor Four Grain', BT, note='Four-grain recipe; multiple releases.'),
    B('taylor-amaranth', eht, 'E.H. Taylor Amaranth', BT, note='Amaranth grain experiment.'),
    B('taylor-18-marriage', eht, 'E.H. Taylor 18 Year Marriage', BT, age='18 Year', note='Combination of bourbon mash bills.'),
    B('taylor-warehouse-c-bourbon', eht, 'E.H. Taylor Warehouse C Bourbon', BT, note='Separate warehouse-themed release.'),
]
t_dc = B('taylor-distillers-council', eht, "E.H. Taylor Distiller's Council", BT, note='Special bottling; separate from standard line.')
t_bib = B('taylor-btac-bib', eht, 'E.H. Taylor Bottled-in-Bond', BT, proof=100, note='BTAC expression added in 2025.')
C('eh-taylor', 'Colonel E.H. Taylor Jr.', BT, 'Expression family', FAM,
  'Recurring releases and historical rarities. Completing the recurring set is realistic; completing every historical release is a substantially different project.',
  completion='Five recurring expressions including rye; historical entries and BTAC are additional modules.',
  priority='Secure Barrel Proof Rye and Barrel Proof before adding archival variants; preserve each original tube and document lot identity.',
  items=[(t_sb, 'Core', 'core'), (t_sib, 'Core', 'core'), (t_bp, 'Core', 'core'), (t_rye, 'Core / rye', 'core'), (t_bprye, 'Core / rye', 'core')]
        + [(i, 'Archive', 'ext') for i in t_arch] + [(t_dc, 'Extension', 'ext'), (t_bib, 'Extension (BTAC)', 'ext')],
  goals=[('Recurring set (5)', [t_sb, t_sib, t_bp, t_rye, t_bprye])],
  rank=3, appeal='Exceptional', difficulty='Extreme', target='5 recurring; rare extensions', phase=3, related=['btac-rep'])

# ---------------------------------------------------------------- 04 Blanton's
bl = "Blanton's"
b_or = B('blantons-original', bl, "Blanton's Original Single Barrel", BT, proof=93, note='Classic tan label and horse stopper.')
b_go = B('blantons-gold', bl, "Blanton's Gold Edition", BT, proof=103, note='Gold-tone presentation.')
b_sf = B('blantons-sftb', bl, "Blanton's Straight from the Barrel", BT, note='Variable proof; barrel-strength release.')
b_sr = B('blantons-special-reserve', bl, "Blanton's Special Reserve", BT, proof=80, note='Green label; select international markets.')
b_tk = B('blantons-takara-black', bl, "Blanton's Takara Black", BT, note='Japanese-market expression; confirm label and importer.')
b_tr = B('blantons-takara-red', bl, "Blanton's Takara Red", BT, note='Japanese-market expression; confirm variant and market.')
b_tg = B('blantons-takara-gold', bl, "Blanton's Takara Gold", BT, note='Japan-market Gold variant; avoid double-counting standard Gold.')
b_si = B('blantons-silver', bl, "Blanton's Silver Edition", BT, note='Discontinued variant; provenance essential.')
b_ev = B('blantons-special-event', bl, "Blanton's Special event / charity editions", BT, note='Define specific documented editions; not a finite universal set.')
C('blantons', "Blanton's", 'Produced at Buffalo Trace', 'Expression family', FAM,
  'International and stopper collecting. Single-barrel production creates bottle-level variation; country-specific editions make this a strong project if the scope is controlled.',
  completion='Four principal expressions is the proposed core, with Special Reserve included despite its export-market status. The U.S. core can be limited to Original, Gold and Straight from the Barrel.',
  priority='Pursue Gold and Straight from the Barrel before chasing imported variants. For a stopper set, obtain the eight distinct letters B-L-A-N-T-O-N-S (see the Blanton\'s stopper set).',
  watch='Record dump date, barrel number, warehouse, rick, proof, volume and original packaging. Label names used by import collectors may vary.',
  items=[(b_or, 'Core', 'core'), (b_go, 'Core', 'core'), (b_sf, 'Core', 'core'), (b_sr, 'Core / import', 'core'),
         (b_tk, 'Import', 'ext'), (b_tr, 'Import', 'ext'), (b_tg, 'Import', 'ext'), (b_si, 'Archive', 'ext'), (b_ev, 'Optional', 'open')],
  goals=[('Principal four', [b_or, b_go, b_sf, b_sr]), ('U.S. core (3)', [b_or, b_go, b_sf])],
  rank=4, appeal='Exceptional', difficulty='High', target='4 main expressions', phase=3, related=['blantons-stoppers'])

stop = []
for n, L in enumerate('BLANTONS', 1):
    stop.append(B('blantons-stopper-%d-%s' % (n, L.lower()), bl, "Blanton's stopper %s (%d of 8)" % (L, n), BT, cat='accessory',
                  note='The two N stoppers have different poses.' if L == 'N' else ''))
C('blantons-stoppers', "Blanton's stopper set (B-L-A-N-T-O-N-S)", BT, 'Finite series', FAM,
  'Separate collecting target from the bottles: eight distinct letter stoppers. The two N poses differ.',
  completion='All eight stoppers, in order.', items=[(i, 'Stopper', 'core') for i in stop], rank=None, status='Watch', related=['blantons'])

# ---------------------------------------------------------------- 05 Eagle Rare
er = 'Eagle Rare'
er10 = B('eagle-rare-10', er, 'Eagle Rare 10 Year', BT, proof=90, age='10 Year', note='Standard age-stated expression.')
er12 = B('eagle-rare-12', er, 'Eagle Rare 12 Year', BT, age='12 Year', note='Newer intermediate age statement; separate from 10.')
er17 = B('eagle-rare-17', er, 'Eagle Rare 17 Year', BT, age='17 Year', note='Annual Antique Collection release; record year.')
er20 = B('double-eagle-very-rare-20', er, 'Double Eagle Very Rare 20 Year', BT, age='20 Year', note='Special decanter; keep complete presentation.')
er25 = B('eagle-rare-25', er, 'Eagle Rare 25 Year', BT, age='25 Year', note='Ultra-aged release; original packaging essential.')
er30 = B('eagle-rare-30', er, 'Eagle Rare 30 Year', BT, age='30 Year', note='Officially listed senior expression; exceptional rarity.')
C('eagle-rare', 'Eagle Rare', BT, 'Age ladder', FAM,
  'Six-step prestige age ladder. The youngest bottles provide a straightforward start; the last three steps are trophy acquisitions.',
  completion='Practical first stage: 10, 12 and 17. Full age ladder: 10, 12, 17, 20, 25 and 30. Keep the 17 in the Eagle Rare family while cross-referencing the BTAC checklist.',
  priority='Do not postpone all progress until a trophy bottle appears. Complete the first three, then decide whether the cost of the upper three is justified. Treat the last three as optional at ordinary collection budgets.',
  items=[(er10, 'Core', 'core'), (er12, 'Core', 'core'), (er17, 'Core / BTAC', 'core'), (er20, 'Trophy', 'ext'), (er25, 'Trophy', 'ext'), (er30, 'Trophy', 'ext')],
  goals=[('First three (10, 12, 17)', [er10, er12, er17]), ('Full age ladder (6)', [er10, er12, er17, er20, er25, er30])],
  rank=5, appeal='Exceptional', difficulty='Extreme', target='6 age expressions', phase=2, related=['btac-rep'])

# ---------------------------------------------------------------- 06 Old Fitzgerald decanters
of_rows = [(2018, 'spring', 11), (2018, 'fall', 9), (2018, 'vvs', 14), (2019, 'spring', 13), (2019, 'fall', 15),
           (2020, 'spring', 9), (2020, 'fall', 14), (2020, 'vvs', 16), (2021, 'spring', 8), (2021, 'fall', 11),
           (2022, 'spring', 17), (2022, 'fall', 19), (2023, 'spring', 10), (2023, 'fall', 8),
           (2024, 'spring', 10), (2024, 'fall', 11), (2024, 'vvs', 13), (2025, 'spring', 9), (2025, 'fall', 11),
           (2025, 'vvs', 11), (2026, 'spring', 10)]
assert len(of_rows) == 21
ofl = {'spring': 'Spring', 'fall': 'Fall', 'vvs': 'Very Very Special (VVS)'}
ofn = {'spring': 'Green neck label (spring distillation season).', 'fall': 'Black neck label (fall).', 'vvs': 'Maroon neck label (VVS).'}
of_ids = []
for y, s, a in of_rows:
    note = ofn[s]
    if (y, s, a) == (2024, 'vvs', 13): note += ' Commemorates the 25th anniversary of Heaven Hill ownership of the brand.'
    if (y, s, a) in ((2022, 'spring', 17), (2022, 'fall', 19)): note += ' Prioritize if it fits the budget.'
    of_ids.append(B('of-%d-%s-%d' % (y, s, a), 'Old Fitzgerald', 'Old Fitzgerald Decanter %d %s %d Year' % (y, ofl[s].split(' ')[0] if s != 'vvs' else 'VVS', a),
                    HH, proof=100, age='%d Year' % a, year=y, note='Bottled-in-bond. ' + note))
of7 = B('of-7-bib', 'Old Fitzgerald', 'Old Fitzgerald 7 Year Bottled-in-Bond', HH, proof=100, age='7 Year', note='Ordinary brand extension, not a decanter.')
recent = [i for i in of_ids if re.match(r'of-202[456]-', i)]
C('old-fitzgerald', 'Old Fitzgerald Decanter Series', HH, 'Finite series (archive cutoff spring 2026)', FAM,
  'Seasonal bottled-in-bond archive. Every modern decanter is a separate seasonal or VVS release, even when age repeats. The official archive lists 21 editions through spring 2026.',
  completion='Declared scope: 21 archived editions through spring 2026. A complete annual pair is an excellent intermediate goal; a complete recent run beginning in 2024 is more realistic than chasing the earliest releases.',
  priority='Prioritize the 17- and 19-year 2022 editions and VVS releases if they fit the budget. Add the ordinary 7 Year Bottled-in-Bond as a separate brand extension, not a decanter.',
  watch='November 2026: Heaven Hill\'s member site references a fall 2026 decanter, while the public archive still stops at spring 2026. Confirm the actual age and release details before marking it as required. Verify bottling season, year, age and tax-style label together.',
  items=[(i, 'Decanter', 'core') for i in of_ids] + [(of7, 'Brand extension', 'ext')],
  goals=[('Archive through spring 2026 (21)', of_ids), ('Recent run 2024-2026 (7)', recent)],
  rank=6, appeal='Exceptional', difficulty='Extreme', target='21 archived through spring 2026', phase=3)

# ---------------------------------------------------------------- 07 Russell's Reserve
rr = "Russell's Reserve"
r10 = B('rr-10', rr, "Russell's Reserve 10 Year", WT, proof=90, age='10 Year', note='Regular age-stated anchor.')
rsb = B('rr-single-barrel', rr, "Russell's Reserve Single Barrel Bourbon", WT, proof=110, note='Warehouse and barrel details vary.')
r13 = B('rr-13', rr, "Russell's Reserve 13 Year", WT, age='13 Year', note='Limited bourbon; record release year and proof.')
r15 = B('rr-15', rr, "Russell's Reserve 15 Year", WT, age='15 Year', note='Older limited bourbon; distinct from 13.')
rick = [B('rr-camp-nelson-c-2022', rr, "Russell's Reserve Single Rickhouse Camp Nelson C", WT, year=2022, note='Inaugural release.'),
        B('rr-camp-nelson-f-2023', rr, "Russell's Reserve Single Rickhouse Camp Nelson F", WT, year=2023, note='Second release.'),
        B('rr-camp-nelson-b-2024', rr, "Russell's Reserve Single Rickhouse Camp Nelson B", WT, year=2024, note='Third release.'),
        B('rr-camp-nelson-e-2025', rr, "Russell's Reserve Single Rickhouse Camp Nelson E", WT, year=2025, note='Fourth release.'),
        B('rr-camp-nelson-d-2026', rr, "Russell's Reserve Single Rickhouse Camp Nelson D", WT, year=2026, note='Fifth release.')]
r98 = B('rr-1998', rr, "Russell's Reserve 1998", WT, year=1998, note='Archive; vintage release, extremely difficult.')
r02 = B('rr-2002', rr, "Russell's Reserve 2002", WT, year=2002, note='Archive; vintage release, extremely difficult.')
rrye = B('rr-6-single-barrel-rye', rr, "Russell's Reserve 6 Year / Single Barrel Rye", WT, cat='rye', note='Separate rye subcollection.')
C('russells-reserve', "Russell's Reserve", WT, 'Age ladder + Single Rickhouse', FAM,
  'Age statements and Single Rickhouse. Combine age statements with warehouse provenance, or treat each module as an independent complete collection. Each Rickhouse release has a physical warehouse identity.',
  completion='Four bourbon anchor expressions plus the five Single Rickhouse editions released through November 2026. The Rickhouse series is ongoing; define completion as of a cutoff year.',
  priority='Start with 10 Year, Single Barrel and one premium age expression. Prioritize recent warehouse releases before they become archival gaps. Do not attempt every store pick.',
  items=[(r10, 'Core', 'core'), (rsb, 'Core', 'core'), (r13, 'Premium', 'core'), (r15, 'Premium', 'core')] + [(i, 'Rickhouse', 'core') for i in rick]
        + [(r98, 'Archive', 'ext'), (r02, 'Archive', 'ext'), (rrye, 'Optional / rye', 'opt')],
  goals=[('Anchors + Single Rickhouse (9)', [r10, rsb, r13, r15] + rick), ('Single Rickhouse 2022-26 (5)', rick)],
  rank=7, appeal='Very high', difficulty='High', target='5 rickhouses; age ladder', phase=3)

# ---------------------------------------------------------------- 08 Michter's
mi = "Michter's"
m_sb = B('michters-us1-small-batch', mi, "Michter's US*1 Small Batch Bourbon", mi, note='Standard bourbon; inexpensive relative to the trophies.')
m_tb = B('michters-us1-toasted', mi, "Michter's US*1 Toasted Barrel Finish Bourbon", mi, note='Finishing series; collect by release year if desired.')
m_bs = B('michters-us1-barrel-strength', mi, "Michter's US*1 Barrel Strength Bourbon", mi, note='Limited release; check actual market and release.')
m_10 = B('michters-10-single-barrel', mi, "Michter's 10 Year Single Barrel Bourbon", mi, age='10 Year', note='Age-stated single barrel; identify release year.')
m_20 = B('michters-20', mi, "Michter's 20 Year Bourbon", mi, age='20 Year', note='Rare senior expression; provenance matters.')
m_25 = B('michters-25', mi, "Michter's 25 Year Bourbon", mi, age='25 Year', note='Ultra-aged limited expression.')
m_cel = B('michters-celebration', mi, "Michter's Celebration Sour Mash", mi, cat='blend', note='Special blended American whiskey, not bourbon-only.')
m_rye = B('michters-10-25-rye', mi, "Michter's 10 Year / 25 Year Rye", mi, cat='rye', note='Two distinct rye age statements.')
m_brs = B('michters-barrel-strength-toasted-rye', mi, "Michter's Barrel Strength / Toasted Rye", mi, cat='rye', note='Finishing and proof subcollection.')
m_bd = B('bombergers-declaration', "Bomberger's", "Bomberger's Declaration / PFG", mi, note='Separate related brand; define named releases.')
m_sh = B('shenks-homestead', "Shenk's", "Shenk's Homestead", mi, cat='american-whiskey', note='Related American whiskey, not necessarily bourbon.')
C('michters', "Michter's", mi, 'Age ladder + finishing', FAM,
  'High-end age ladder and finishing series. The prestige of 20- and 25-year bottles makes completion difficult.',
  completion='Five bourbon anchors: Small Batch, Toasted, 10, 20 and 25 Year. Add Barrel Strength as an extension and reserve Celebration for a broader whiskey collection.',
  priority='Acquire 10 Year and Toasted first; only pursue 20 and 25 when an authorized source and budget align. Preserve complete packaging, release details and receipts.',
  items=[(m_sb, 'Core', 'core'), (m_tb, 'Premium', 'core'), (m_10, 'Premium', 'core'), (m_20, 'Trophy', 'core'), (m_25, 'Trophy', 'core'),
         (m_bs, 'Extension', 'ext'), (m_cel, 'Trophy', 'ext'), (m_rye, 'Optional / rye', 'opt'), (m_brs, 'Optional / rye', 'opt'),
         (m_bd, 'Adjacent', 'opt'), (m_sh, 'Adjacent', 'opt')],
  goals=[('Five bourbon anchors', [m_sb, m_tb, m_10, m_20, m_25])],
  rank=8, appeal='Very high', difficulty='Extreme', target='Age ladder + toasted', phase=None)

# ---------------------------------------------------------------- 09 Elijah Craig
ec = 'Elijah Craig'
e_sb = B('ec-small-batch', ec, 'Elijah Craig Small Batch', HH, proof=94, note='Foundational expression.')
e_tb = B('ec-toasted', ec, 'Elijah Craig Toasted Barrel Bourbon', HH, proof=94, note='Double-barrel treatment.')
e_bp = B('ec-barrel-proof', ec, 'Elijah Craig Barrel Proof (batch)', HH, note='Variable proof and age; batch code is identity.')
e15 = B('ec-15-single-barrel', ec, 'Elijah Craig 15 Year Single Barrel', HH, age='15 Year', note='New premium age-stated bourbon.')
e18 = B('ec-18-single-barrel', ec, 'Elijah Craig 18 Year Single Barrel', HH, proof=90, age='18 Year', note='Established older single barrel.')
e21 = B('ec-21-single-barrel', ec, 'Elijah Craig 21 Year Single Barrel', HH, age='21 Year', note='Reintroduced June 2026; select drops and markets.')
e23 = B('ec-23-single-barrel', ec, 'Elijah Craig 23 Year Single Barrel', HH, age='23 Year', note='Historical ultra-aged expression.')
e12 = B('ec-legacy-12', ec, 'Elijah Craig Legacy 12 Year Small Batch', HH, age='12 Year', note='Older age-stated labels; distinguish from Barrel Proof.')
erye = B('ec-rye', ec, 'Elijah Craig Straight Rye / Toasted Rye', HH, cat='rye', note='Separate whiskey-category extension.')
C('elijah-craig', 'Elijah Craig', HH, 'Age ladder', FAM,
  'Premium single-barrel age ladder. An attractive alternative to Buffalo Trace, especially after the addition of 15 Year and the reintroduction of 21 Year. Keep the age ladder separate from the batch-based Barrel Proof collection.',
  completion='The 15, 18 and 21 form a three-bottle premium age set. The historical 23 completes an optional extended ladder. The broader modern bourbon set also includes Small Batch, Toasted and one representative Barrel Proof.',
  priority='Secure the 21 when genuinely available; focus next on 15 and 18. If collecting Barrel Proof, choose a defined batch-code window rather than buying every bottle with the same label.',
  items=[(e15, 'Age ladder', 'core'), (e18, 'Age ladder', 'core'), (e21, 'Age ladder', 'core'), (e_sb, 'Core', 'ext'), (e_tb, 'Core', 'ext'),
         (e_bp, 'Batch', 'ext'), (e23, 'Archive', 'ext'), (e12, 'Archive', 'ext'), (erye, 'Optional / rye', 'opt')],
  goals=[('Premium ages (15, 18, 21)', [e15, e18, e21]), ('Modern bourbon set (6)', [e_sb, e_tb, e_bp, e15, e18, e21]),
         ('Extended ladder (+23)', [e15, e18, e21, e23])],
  rank=9, appeal='Very high', difficulty='High', target='3 premium age statements', phase=2, related=['ec-barrel-proof-series'])

# ---------------------------------------------------------------- 10 Master's Keep
mk = "Master's Keep"
mkr = [
    B('mk-17-2015', mk, "Master's Keep 17 Year (2015)", WT, year=2015, age='17 Year', note='US. Inaugural aged bourbon.'),
    B('mk-decades', mk, "Master's Keep Decades (2016/17)", WT, year=2016, note='US. Blend of mature bourbons; year conventions differ by market.'),
    B('mk-1894', mk, "Master's Keep 1894 (2017)", WT, year=2017, cat='blend', note='Australia. Export-only blend; separate global-completion target.'),
    B('mk-revival', mk, "Master's Keep Revival (2018)", WT, year=2018, note='US. Sherry cask-finished bourbon.'),
    B('mk-cornerstone', mk, "Master's Keep Cornerstone (2019)", WT, year=2019, cat='rye', note='US / rye. Needed for full whiskey series.'),
    B('mk-17-bib', mk, "Master's Keep 17 Year Bottled-in-Bond (2020)", WT, year=2020, age='17 Year', note='US. Distinct from the original 17 Year.'),
    B('mk-one', mk, "Master's Keep One (2021)", WT, year=2021, note='US. Toasted oak finishing concept.'),
    B('mk-unforgotten', mk, "Master's Keep Unforgotten (2022)", WT, year=2022, cat='blend', note='US. Bourbon and rye blend.'),
    B('mk-voyage', mk, "Master's Keep Voyage (2023)", WT, year=2023, note='US. Rum-cask finished bourbon.'),
    B('mk-triumph', mk, "Master's Keep Triumph (2024)", WT, year=2024, cat='rye', note='US / rye. Age-stated rye.'),
    B('mk-beacon', mk, "Master's Keep Beacon (2025)", WT, year=2025, note='US. Final release; blend of 10- and 16-year bourbons.'),
]
mk_us = [i for i in mkr if i != 'mk-1894']
mk_bo = [i for i in mkr if i not in ('mk-cornerstone', 'mk-triumph', 'mk-unforgotten')]
C('masters-keep', "Wild Turkey Master's Keep", WT, 'Finite series (closed 2025)', FAM,
  "Beacon concluded the Master's Keep series in 2025. Unlike ongoing annual programs, this collection now has a meaningful endpoint. Ten U.S. releases plus an Australian-exclusive bottling form the proposed worldwide set.",
  completion='Ten U.S. releases; eleven for worldwide scope, including 1894. A bourbon-only set excludes the rye releases and blended Unforgotten, and should label finished expressions as such.',
  priority='Start with recent releases and work backward. Keep original boxes intact, especially with early releases. The first 17 and the later bottled-in-bond 17 are not substitutes.',
  items=[(i, 'US' if i != 'mk-1894' else 'Australia', 'core') for i in mkr],
  goals=[('U.S. releases (10)', mk_us), ('Worldwide (11)', mkr), ('Bourbon-only (8)', mk_bo)],
  rank=10, appeal='Very high', difficulty='Very high', target='10 US / 11 global', phase=4)

# ---------------------------------------------------------------- 11 Old Forester Whiskey Row
ofo = 'Old Forester'
w70 = B('of-1870', ofo, 'Old Forester 1870 Original Batch', OF, proof=90, note='Commemorates the original batching concept.')
w97 = B('of-1897', ofo, 'Old Forester 1897 Bottled-in-Bond', OF, proof=100, note='Honors the Bottled-in-Bond Act.')
w10 = B('of-1910', ofo, 'Old Forester 1910 Old Fine Whisky', OF, proof=93, note='Secondary barrel maturation.')
w20 = B('of-1920', ofo, 'Old Forester 1920 Prohibition Style', OF, proof=115, note='Higher-proof historical style.')
w24 = B('of-1924', ofo, 'Old Forester 1924 10 Year', OF, proof=100, age='10 Year', note='Age-stated, different mash bill; added 2024. Limited annual release.')
pc = B('of-presidents-choice', ofo, "Old Forester President's Choice", OF, note='Limited selected single barrels. A single documented bottle is a sensible representative.')
kr = B('of-king-ranch-statesman', ofo, 'Old Forester King Ranch / Statesman', OF, note='Separate named bourbon expressions.')
trib = B('of-tribute-2026', ofo, 'Old Forester Tribute 2026', OF, proof=115, age='12 Year', year=2026, note='Inaugural edition of the Tribute Series; 12-year bourbon at 115 proof.')
C('whiskey-row', 'Old Forester Whiskey Row', 'Old Forester / Brown-Forman', 'Expression family', FAM,
  'Best approachable set. The five named historical expressions trace distinctive eras of the brand. The dates are thematic references, not bottling years or age statements. Four are broadly distributed; 1924 is a limited annual release.',
  completion='Five Whiskey Row expressions. Keep the 117 Series, Birthday Bourbon and the new Tribute Series distinct; these are not needed to complete Whiskey Row.',
  priority='Finish the readily available four and prioritize 1924 when available. For a premium Old Forester collection, start the Tribute Series at its 2026 inception and choose a bounded 117 run.',
  items=[(w70, 'Core', 'core'), (w97, 'Core', 'core'), (w10, 'Core', 'core'), (w20, 'Core', 'core'), (w24, 'Core', 'core'),
         (pc, 'Extension', 'ext'), (kr, 'Extension', 'ext'), (trib, 'Series (2026)', 'ext')],
  goals=[('Whiskey Row (5)', [w70, w97, w10, w20, w24])],
  rank=11, appeal='High', difficulty='Low / moderate', target='5 expressions', phase=1, status='Active',
  related=['birthday-bourbon', 'of-117', 'of-tribute'])

# ---------------------------------------------------------------- 12 Knob Creek
kc = 'Knob Creek'
k9 = B('kc-9', kc, 'Knob Creek 9 Year Small Batch', JB, proof=100, age='9 Year', note='Standard age-stated bourbon.')
k12 = B('kc-12', kc, 'Knob Creek 12 Year', JB, proof=100, age='12 Year', note='Regular addition to the lineup.')
k15 = B('kc-15', kc, 'Knob Creek 15 Year', JB, proof=100, age='15 Year', note='Limited release; find exact age.')
k18 = B('kc-18', kc, 'Knob Creek 18 Year', JB, proof=100, age='18 Year', note='Older limited release.')
k21 = B('kc-21', kc, 'Knob Creek 21 Year', JB, proof=100, age='21 Year', note='Introduced October 2025.')
ksbr = B('kc-single-barrel-reserve-9', kc, 'Knob Creek Single Barrel Reserve 9 Year', JB, proof=120, age='9 Year', note='Separate from 9 Year Small Batch.')
ksbs = B('kc-single-barrel-select', kc, 'Knob Creek Single Barrel Select', JB, note='Store picks; record barrel and proof.')
k25 = B('kc-25th-anniversary', kc, 'Knob Creek 25th Anniversary', JB, note='Distinct anniversary release; not 25 years old.')
kbxr = B('kc-bourbon-x-rye', kc, 'Knob Creek Bourbon x Rye', JB, cat='blend', note='Blend, not part of straight bourbon age ladder.')
krye = B('kc-age-stated-rye', kc, 'Knob Creek age-stated rye', JB, cat='rye', note='Keep a separate rye program.')
C('knob-creek', 'Knob Creek', JB, 'Age ladder', FAM,
  'Accessible age ladder. A clear, historically meaningful range of age-stated bourbons with a relatively practical entry point. The 21-year bottling introduced in 2025 elevated the upper end.',
  completion='Five age statements: 9, 12, 15, 18 and 21. Do not count a 25th-anniversary bottle as a 25-year age statement.',
  priority='Start 9 and 12; pursue 15 while stocks exist and reserve a budget for 18 and 21. Add a 120-proof single barrel only after the five-step ladder is complete.',
  items=[(k9, 'Core', 'core'), (k12, 'Core', 'core'), (k15, 'Core', 'core'), (k18, 'Core', 'core'), (k21, 'Core', 'core'),
         (ksbr, 'Extension', 'ext'), (ksbs, 'Optional', 'opt'), (k25, 'Archive', 'ext'), (kbxr, 'Optional', 'opt'), (krye, 'Optional / rye', 'opt')],
  goals=[('Age ladder (5)', [k9, k12, k15, k18, k21])],
  rank=12, appeal='High', difficulty='Moderate / high', target='5 age statements', phase=1, status='Active')

# ---------------------------------------------------------------- 13 Four Roses
fr = 'Four Roses'
codes = {}
fr_notes = {'V': 'Delicate fruit', 'K': 'Spice-oriented yeast', 'O': 'Rich fruit-oriented yeast', 'Q': 'Floral yeast character', 'F': 'Herbal yeast character'}
rot = {'OBSV': 'Flagship single barrel.', 'OBSF': 'Official 2025 rotating Single Barrel release.', 'OESK': 'Official 2025 rotating Single Barrel release.',
       'OESO': 'Official 2025 rotating Single Barrel release.', 'OESQ': 'Official 2026 rotating Single Barrel release.',
       'OESF': 'Official 2026 rotating Single Barrel release.', 'OBSK': 'Official 2026 rotating Single Barrel release.'}
fr_ids = []
for y in 'VKOQF':
    for m in 'BE':
        code = 'O%sS%s' % (m, y)
        note = '%s (%s mash bill, %s rye). %s' % (fr_notes[y], m, '35%' if m == 'B' else '20%', rot.get(code, 'Seek documented single-barrel picks or future rotations.'))
        fr_ids.append(B('fr-' + code.lower(), fr, 'Four Roses Single Barrel %s' % code, fr, note=note))
fr_ids.sort()
C('four-roses', 'Four Roses Ten Recipes', fr, 'Recipe set', FAM,
  'Best technical and recipe-based collection: two mash bills (B 35% rye, E 20% rye) and five yeast strains. The four-character recipe code is the collecting unit: O = distillery, B or E = mash bill, S = straight whiskey, final letter = yeast.',
  completion='Ten bottles, one of each recipe code. A stricter version could require comparable proofs or official rotating releases rather than private picks. Never identify a recipe from flavor or proof alone; verify the code on the bottle or barrel documentation.',
  priority='2025-2026 official rotation: OBSF, OESK, OESO (2025) and OESQ, OESF, OBSK (2026), plus flagship OBSV = seven distinct codes. The remaining codes can be sought through documented single-barrel picks or future rotations.',
  items=[(i, 'Recipe', 'core') for i in fr_ids],
  goals=[('Ten recipes', fr_ids)],
  rank=13, appeal='High', difficulty='Moderate', target='10 recipe codes', phase=2, related=['four-roses-lesb', 'four-roses-experimental'])

# ---------------------------------------------------------------- 14 Hardin's Creek
hc = "Hardin's Creek"
h1 = B('hc-colonel-james-b-beam', hc, "Hardin's Creek Colonel James B. Beam", JB, note='Early release; 2-year-old bourbon.')
h2 = B('hc-jacobs-well', hc, "Hardin's Creek Jacob's Well", JB, note='Early older blended bourbon release; record edition.')
hk = [B('hc-ks-clermont', hc, "Hardin's Creek Kentucky Series: Clermont", JB, age='17 Year', note='17-year expression linked to Clermont campus.'),
      B('hc-ks-frankfort', hc, "Hardin's Creek Kentucky Series: Frankfort", JB, age='17 Year', note='17-year expression linked to Frankfort campus.'),
      B('hc-ks-boston', hc, "Hardin's Creek Kentucky Series: Boston", JB, age='17 Year', note='17-year expression linked to Boston campus.')]
hx1 = B('hc-later-jacobs-well', hc, "Hardin's Creek later Jacob's Well editions", JB, note='Treat numbered or dated editions separately.')
hx2 = B('hc-other-named', hc, "Hardin's Creek other named releases", JB, note='Confirm actual producer designation and release date.')
C('hardins-creek', "Hardin's Creek", JB, 'Finite series', FAM,
  'Named-release and warehouse collections. A more specialized Beam project: unlike Knob Creek\'s age ladder, it emphasizes location, maturation and individual release concepts.',
  completion='The three Kentucky Series expressions provide a coherent finite target. Expand with the original Colonel James B. Beam and Jacob\'s Well bottlings; do not assume all later releases belong to the Kentucky Series.',
  priority='Prioritize the three location releases while you can identify them precisely. For each, preserve the packaging and record proof, age, location and exact bottling designation.',
  items=[(i, 'Kentucky Series', 'core') for i in hk] + [(h1, 'Foundational', 'ext'), (h2, 'Foundational', 'ext'), (hx1, 'Extension', 'open'), (hx2, 'Extension', 'open')],
  goals=[('Kentucky Series trio', hk)],
  rank=14, appeal='High', difficulty='High', target='Kentucky Series trio')

# ---------------------------------------------------------------- 15 Maker's Mark
mm = "Maker's Mark"
mm1 = B('mm-maker', mm, "Maker's Mark", mm, note='Standard wheated bourbon; red wax.')
mm46 = B('mm-46', mm, "Maker's 46", mm, note='French oak stave finishing.')
mmcs = B('mm-cask-strength', mm, "Maker's Mark Cask Strength", mm, note='Batch proof varies.')
mm46cs = B('mm-46-cask-strength', mm, "Maker's 46 Cask Strength", mm, note='Limited higher-proof 46 expression.')
mmps = B('mm-private-selection', mm, "Maker's Mark Private Selection", mm, note='Custom stave combinations; intentionally open-ended.')
wf = [B('mm-wf-rc6', mm, "Maker's Mark Wood Finishing RC6", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-se4-pr5', mm, "Maker's Mark Wood Finishing SE4 x PR5", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-fae-01', mm, "Maker's Mark Wood Finishing FAE-01", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-fae-02', mm, "Maker's Mark Wood Finishing FAE-02", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-brt-01', mm, "Maker's Mark Wood Finishing BRT-01", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-brt-02', mm, "Maker's Mark Wood Finishing BRT-02", mm, note='Wood Finishing 2019-2023 series.'),
      B('mm-wf-bep', mm, "Maker's Mark Wood Finishing BEP", mm, note='Wood Finishing 2019-2023 series.')]
wf3 = [B('mm-heart-2024', mm, "Maker's Mark The Heart Release (2024)", mm, year=2024, note='New Wood Finishing sequence.'),
       B('mm-keepers-2025', mm, "Maker's Mark The Keepers Release (2025)", mm, year=2025, note='Named Wood Finishing edition.'),
       B('mm-stewards-2026', mm, "Maker's Mark The Stewards Release (2026)", mm, year=2026, note='Named Wood Finishing edition.')]
mmca = B('mm-cellar-aged', mm, "Maker's Mark Cellar Aged (2023 onward)", mm, note='Annual blend of older Maker\'s bourbon; record vintage, proof and blend details.')
C('makers-mark', "Maker's Mark", "Loretto, Kentucky", 'Expression family + series', FAM,
  'Wheated bourbon and wood finishing. A shared recipe interpreted through different wood treatments. The core shelf is approachable, while annual premium releases give the collection direction.',
  completion='Four named standard expressions make a basic collection; the named Wood Finishing releases and Cellar Aged vintage series are separate modules. Private Selection is not finite unless bounded by a retailer or stave recipe.',
  priority='Choose one Wood Finishing era and one Cellar Aged vintage run. Avoid buying every wax color or every private selection solely for completeness.',
  items=[(mm1, 'Core', 'core'), (mm46, 'Core', 'core'), (mmcs, 'Core', 'core'), (mm46cs, 'Core', 'core'), (mmps, 'Optional', 'open')]
        + [(i, 'Wood Finishing 2019-23', 'ext') for i in wf] + [(i, 'Wood Finishing series', 'ext') for i in wf3] + [(mmca, 'Premium', 'ext')],
  goals=[('Standard four', [mm1, mm46, mmcs, mm46cs]), ('Wood Finishing 2024-2026', wf3), ('Wood Finishing 2019-2023 (7)', wf)],
  rank=15, appeal='High', difficulty='Moderate', target='Named finishing releases')

# ---------------------------------------------------------------- 16 Little Book
lb = 'Little Book'
lbs = [(1, 'The Easy', 2017, 'Inaugural blend.'), (2, 'Noe Simple Task', 2018, 'American and Canadian whiskey blend.'),
       (3, 'The Road Home', 2019, "Blend of bourbons from Beam's small-batch portfolio."), (4, 'Lessons Honored', 2020, 'Multi-whiskey blend.'),
       (5, 'The Invitation', 2021, 'Different ages and whiskey styles.'), (6, 'To The Finish', 2022, 'Wood-finished whiskey components.'),
       (7, 'In Retrospect', 2023, 'Retrospective blending concept.'), (8, 'Path Not Taken', 2024, 'Rye-led exploration.'),
       (9, 'None for Granted', 2025, 'Continue by exact chapter identity.'), (10, 'All the Wiser', 2026, 'Blend of mature Beam bourbons; finished component.')]
lbi = [B('lb-ch%d' % n, lb, 'Little Book Chapter %d: %s' % (n, nm), JB, cat='american-whiskey', year=y, note=nt) for n, nm, y, nt in lbs]
lbinf = B('lb-infinite', lb, 'Little Book Infinite series', JB, cat='american-whiskey', note='Distinct program; not a numbered chapter.')
C('little-book', 'Little Book', JB, 'Finite series (ongoing)', FAM,
  "Freddie Noe's chapter series. Numbered chapters make the project naturally collectible. The whiskey classification changes by release, so this is an American whiskey collection rather than an exclusively bourbon collection.",
  completion='One of each chapter in a declared year range. Chapters 1-10 are the full numbered run through 2026; add subsequent verified chapters without treating Infinite editions as numbered chapters.',
  priority='Purchase the current numbered release where feasible, then backfill early chapters. Keep the original wooden boxes. Prioritize gaps over second bottles.',
  items=[(i, 'Chapter', 'core') for i in lbi] + [(lbinf, 'Extension', 'open')],
  goals=[('Chapters 1-10 (through 2026)', lbi)],
  rank=16, appeal='High', difficulty='High', target='Numbered chapters', annual_rank=9)

# ---------------------------------------------------------------- 17 Woodford Master's
wd = "Woodford Reserve"
wdarch = [B('wd-four-grain-sonoma', wd, "Woodford Reserve Master's Collection Four Grain / Sonoma-Cutrer Finish", BF, note='Early examples; record exact edition and year.'),
          B('wd-maple-wood', wd, "Woodford Reserve Master's Collection Maple Wood Finish", BF, note='Distinct maturation experiment.'),
          B('wd-seasoned-oak', wd, "Woodford Reserve Master's Collection Seasoned Oak Finish", BF, note='Wood-seasoning experiment.'),
          B('wd-classic-malt', wd, "Woodford Reserve Master's Collection Classic Malt / Straight Malt", BF, cat='malt', note='Distinct malt whiskey releases.'),
          B('wd-brandy-cask', wd, "Woodford Reserve Master's Collection American Brandy Cask Finish", BF, note='Finishing experiment.'),
          B('wd-five-malt', wd, "Woodford Reserve Master's Collection Five-Malt Stouted Mash", BF, cat='malt', note='Grain / malt exploration.'),
          B('wd-historic-barrel-entry', wd, "Woodford Reserve Master's Collection Historic Barrel Entry", BF, note='Proof-entry theme.')]
wdser = [B('wd-madeira-2024', wd, "Woodford Reserve Master's Collection Madeira Cask Finish (2024)", BF, year=2024, note='Finished whiskey release; multiple whiskey types.'),
         B('wd-sweet-oak-2025', wd, "Woodford Reserve Master's Collection Sweet Oak Bourbon (2025)", BF, year=2025, note='Named Master\'s edition.'),
         B('wd-super-seasoned-oak-2026', wd, "Woodford Reserve Master's Collection Super Seasoned Oak (2026)", BF, year=2026, note="Named Master's edition.")]
wdbp = B('wd-batch-proof', wd, 'Woodford Reserve Batch Proof (subseries)', BF, note='Record year and proof; avoid double-counting.')
C('woodford-masters', "Woodford Reserve Master's Collection", BF, 'Named series', FAM,
  "Experimental maturation and grain. A collection of named technical experiments, not a single age ladder. Some entries fall outside straight bourbon, and Batch Proof historically overlaps the Master's Collection branding.",
  completion="Choose a named-release window (for example 2024-2026) or a wood-treatment theme. The rows here are selected historical targets, not a complete release archive.",
  priority="Keep a separate list for Master's named editions, Batch Proof and distillery-exclusive releases. Confirm the exact expression before acquiring similar-looking bottles.",
  items=[(i, 'Archive', 'ext') for i in wdarch] + [(i, 'Series', 'core') for i in wdser] + [(wdbp, 'Subseries', 'open')],
  goals=[('Named window 2024-2026 (3)', wdser)],
  rank=17, appeal='High', difficulty='High', target='Named editions', annual_rank=14)

# ---------------------------------------------------------------- 18 Bardstown
bb = 'Bardstown Bourbon Company'
bs = [B('bb-discovery', bb, 'Bardstown Discovery Series (numbered)', bb, note='Numbered releases; record exact series number.'),
      B('bb-fusion', bb, 'Bardstown Fusion Series (numbered)', bb, note='Numbered blends of own-distilled and sourced whiskey.'),
      B('bb-collaborative', bb, 'Bardstown Collaborative Series', bb, note='Named finishing partners; record partner and edition.'),
      B('bb-distillery-reserve', bb, 'Bardstown Distillery Reserve', bb, note='Limited releases tied to distillery programming.')]
bo = [B('bb-origin-bourbon', bb, 'Bardstown Origin Series Bourbon', bb, note='Distillery-produced standard bourbon.'),
      B('bb-origin-bib', bb, 'Bardstown Origin Bottled-in-Bond', bb, note='Distinct wheated bourbon offering.'),
      B('bb-origin-high-wheat', bb, 'Bardstown Origin High Wheat', bb, note='Separate wheated expression.')]
bor = B('bb-origin-rye', bb, 'Bardstown Origin Rye', bb, cat='rye', note='Not part of bourbon-only scope.')
C('bardstown', 'Bardstown Bourbon Co. Discovery', bb, 'Numbered series', FAM,
  'Discovery, Fusion and collaborations. Discovery is well suited to a collector interested in blending. Individual expressions differ in source, age, mash bill and proof, so the number and blend specification matter more than bottle appearance.',
  completion='Choose a consecutive Discovery range (e.g., 1-5 or 8-12) as a finite initial target, with later editions added as a new module. Do not assume a Fusion or Collaborative release substitutes for a Discovery number.',
  priority='Buy recent missing editions before chasing older numbers. Record blend bill, states of distillation, proofs and ages where disclosed. A fixed range is more practical than all Bardstown releases.',
  items=[(bs[0], 'Core (add each number)', 'open'), (bs[1], 'Separate series', 'open'), (bs[2], 'Separate series', 'open'), (bs[3], 'Extension', 'open')]
        + [(i, 'Core brand', 'core') for i in bo] + [(bor, 'Optional / rye', 'opt')],
  goals=[('Origin bourbon trio', bo)],
  rank=18, appeal='High', difficulty='Moderate', target='Numbered editions', annual_rank=15,
  guidance='Use "Add bottle" to add each Discovery number you decide to collect (a consecutive range is the handbook recommendation).')

# ---------------------------------------------------------------- 19 Angel's Envy
ae = "Angel's Envy"
aep = B('ae-port', ae, "Angel's Envy Port Wine Barrel Finish Bourbon", ae, note='Flagship finished bourbon.')
aecs = [B('ae-cs-%d' % y, ae, "Angel's Envy Cask Strength Bourbon %d" % y, ae, year=y, note='Annual vintage and proof; port finish in traditional releases. Suggested five-year window - adjust to your own.') for y in (2026, 2025, 2024, 2023, 2022)]
aer = B('ae-rum-rye', ae, "Angel's Envy Rye Finished in Rum Casks", ae, cat='rye', note='Separate grain type and finish.')
aecr = B('ae-cs-rye', ae, "Angel's Envy Cask Strength Rye", ae, cat='rye', note='Track vintage and finish separately.')
aec = [B('ae-cellar-oloroso', ae, "Angel's Envy Cellar Collection: Oloroso Sherry", ae, note='Named finish.'),
       B('ae-cellar-tawny', ae, "Angel's Envy Cellar Collection: Tawny Port", ae, note='Named finish; not standard flagship port.'),
       B('ae-cellar-madeira', ae, "Angel's Envy Cellar Collection: Madeira", ae, note='Named finish.')]
aeic = B('ae-cellar-ice-cider', ae, "Angel's Envy Cellar Collection: Ice Cider Rye", ae, cat='rye', note='Separate rye-based release.')
aeo = B('ae-other-cellar', ae, "Angel's Envy other Cellar / special editions", ae, note='Verify full official designation and packaging.')
C('angels-envy', "Angel's Envy", 'Louisville', 'Vertical', FAM,
  'Finished bourbon and annual Cask Strength. Finished whiskey classifications must be recorded precisely; port-finished bourbon is not the same collecting category as unmodified straight bourbon.',
  completion='A Cask Strength Bourbon vertical beginning with the most recent year is the main recommended project. Define a five-year window (2022-2026 suggested here; adjust). Cellar Collection is a separate named-release program.',
  priority='Acquire the current annual release if it fits the budget, then backfill one vintage at a time. Record proof, vintage, finish and original boxes.',
  items=[(aep, 'Core', 'ext')] + [(i, 'Cask Strength vintage', 'core') for i in aecs] + [(aer, 'Optional / rye', 'opt'), (aecr, 'Optional / rye', 'opt')]
        + [(i, 'Cellar Collection', 'ext') for i in aec] + [(aeic, 'Cellar / rye', 'opt'), (aeo, 'Extension', 'open')],
  goals=[('Cask Strength vertical 2022-2026', aecs)],
  rank=19, appeal='Moderate / high', difficulty='High', target='Cask Strength vintage', annual_rank=16)

# ---------------------------------------------------------------- 20 1792
nn = '1792'
n_sb = B('1792-small-batch', nn, '1792 Small Batch', 'Barton 1792', proof=93.7, note='Flagship high-rye recipe.')
n_bib = B('1792-bib', nn, '1792 Bottled-in-Bond', 'Barton 1792', proof=100, note='Standard bonded identity.')
n_sib = B('1792-single-barrel', nn, '1792 Single Barrel', 'Barton 1792', note='Distinct from Small Batch; record pick if present.')
n_fp = B('1792-full-proof', nn, '1792 Full Proof', 'Barton 1792', proof=125, note='Barrel-entry proof concept.')
n_sw = B('1792-sweet-wheat', nn, '1792 Sweet Wheat', 'Barton 1792', note='Wheated bourbon; separate recipe.')
n_12 = B('1792-12', nn, '1792 Aged Twelve Years', 'Barton 1792', age='12 Year', note='Age-stated release.')
n_hr = B('1792-high-rye', nn, '1792 High Rye', 'Barton 1792', note='Named limited release; not simply the flagship high-rye recipe.')
n_pf = B('1792-port-finish', nn, '1792 Port Finish', 'Barton 1792', note='Limited finished expression; difficult historical acquisition.')
C('1792', '1792', 'Barton 1792 / Sazerac', 'Expression family', FAM,
  'A particularly coherent and often overlooked classic expression family. The official portfolio identifies the flagship Small Batch and seven limited expressions; historical releases make the finish harder than the everyday bottles suggest.',
  completion='Eight classic expressions, including the flagship and seven limited releases listed by the brand. Six bottles (Small Batch, BiB, Single Barrel, Full Proof, Sweet Wheat, 12 Year) form a practical preliminary set.',
  priority='Focus on Sweet Wheat and 12 Year where available; treat High Rye and Port Finish as documented historical targets rather than assuming they will be reissued. Add one Ohio single-barrel selection only if it advances a separate pick collection.',
  items=[(n_sb, 'Core', 'core'), (n_bib, 'Core', 'core'), (n_sib, 'Core', 'core'), (n_fp, 'Core', 'core'), (n_sw, 'Core', 'core'), (n_12, 'Core', 'core'),
         (n_hr, 'Archive', 'ext'), (n_pf, 'Archive', 'ext')],
  goals=[('Practical set (6)', [n_sb, n_bib, n_sib, n_fp, n_sw, n_12]), ('Eight classic expressions', [n_sb, n_bib, n_sib, n_fp, n_sw, n_12, n_hr, n_pf])],
  rank=20, appeal='Moderate / high', difficulty='High', target='8 classic expressions', phase=2)

# ================================================================ ANNUAL SERIES
# ---------- BTAC
B('btac-stagg', 'George T. Stagg', 'George T. Stagg', BT, note='Uncut, mature bourbon; year and proof matter.')
B('btac-handy', 'Thomas H. Handy', 'Thomas H. Handy Sazerac Rye', BT, cat='rye', note='Barrel proof; 2026 shift to at least 12 years old.')
B('btac-sazerac-18', 'Sazerac', 'Sazerac 18 Year Rye', BT, cat='rye', age='18 Year', note='Older age-stated rye; do not confuse with Handy.')
btac_rep = [('btac-stagg', 'Bourbon'), (wlw, 'Bourbon'), (er17, 'Bourbon'), ('btac-handy', 'Rye'), ('btac-sazerac-18', 'Rye'), (t_bib, 'Bourbon')]
C('btac-rep', 'BTAC - representative set (mixed years)', BT, 'Annual set (representative)', ANN,
  'Buffalo Trace Antique Collection, the annual collection benchmark. One of each of the six expressions, mixed years. The lineup expanded from five to six with E.H. Taylor Bottled-in-Bond in 2025. Earlier historical lineups differ, and not every expression appeared in every year.',
  completion='One of each six expressions, any year. William Larue Weller, Eagle Rare 17 and E.H. Taylor Bottled-in-Bond share one inventory record with the Weller, Eagle Rare and Taylor collections - no duplicate bottles needed.',
  priority='A single bottle at a fair authorized price is a meaningful acquisition; a matching vintage set requires patience and disciplined spending.',
  items=[(b, r, 'core') for b, r in btac_rep],
  goals=[('Representative set (6)', [b for b, _ in btac_rep])],
  annual_rank=1, target='Same-year six bottle set', phase=4, related=['btac-2026', 'weller', 'eagle-rare', 'eh-taylor'])
b26 = [B('btac-2026-stagg', 'George T. Stagg', 'George T. Stagg 2026', BT, year=2026, note='Uncut bourbon.'),
       B('btac-2026-wlw', 'William Larue Weller', 'William Larue Weller 2026', BT, year=2026, note='Uncut wheated bourbon.'),
       B('btac-2026-er17', 'Eagle Rare', 'Eagle Rare 17 Year 2026', BT, year=2026, age='17 Year', note='BTAC age-stated bourbon.'),
       B('btac-2026-handy', 'Thomas H. Handy', 'Thomas H. Handy Sazerac Rye 2026', BT, year=2026, cat='rye', note='Barrel proof rye; at least 12 years old in 2026.'),
       B('btac-2026-sazerac-18', 'Sazerac', 'Sazerac 18 Year Rye 2026', BT, year=2026, cat='rye', age='18 Year', note='Older age-stated rye.'),
       B('btac-2026-taylor-bib', 'E.H. Taylor', 'E.H. Taylor Bottled-in-Bond 2026', BT, year=2026, proof=100, note='100 proof bourbon.')]
C('btac-2026', 'BTAC 2026 (same-year set)', BT, 'Annual set (same year)', ANN,
  'All six expressions issued in the 2026 release year. The 2026 lineup was announced November 18, 2026 and retained six expressions; suggested retail was reported as $154.99 each (a launch reference, not a promise of shelf availability).',
  completion='All six 2026 expressions. 2025 and 2026 have six; a vertical (e.g., William Larue Weller 2022-2026) is a third way to collect BTAC.',
  priority='Set an all-in ceiling for every target before entering a lottery or auction.',
  items=[(i, 'BTAC 2026', 'core') for i in b26], goals=[('BTAC 2026 (6)', b26)],
  target='BTAC 2026', phase=4, related=['btac-rep'])

# ---------- Heritage
hh_her = [B('hh-her-2022', 'Heaven Hill Heritage', 'Heaven Hill Heritage Collection 2022 17 Year Bourbon', HH, year=2022, age='17 Year', note='Inaugural release.'),
          B('hh-her-2023', 'Heaven Hill Heritage', 'Heaven Hill Heritage Collection 2023 20 Year Corn Whiskey', HH, year=2023, age='20 Year', cat='corn-whiskey', note='Not bourbon; needed for full series.'),
          B('hh-her-2024', 'Heaven Hill Heritage', 'Heaven Hill Heritage Collection 2024 18 Year Bourbon', HH, year=2024, age='18 Year', note='Third edition.'),
          B('hh-her-2025', 'Heaven Hill Heritage', 'Heaven Hill Heritage Collection 2025 19 Year Wheat Whiskey', HH, year=2025, age='19 Year', cat='wheat-whiskey', note='Not bourbon; needed for full series.'),
          B('hh-her-2026', 'Heaven Hill Heritage', 'Heaven Hill Heritage Collection 2026 22 Year Bourbon', HH, year=2026, age='22 Year', proof=129.2, note='Fifth edition.')]
C('hh-heritage', 'Heaven Hill Heritage Collection', HH, 'Annual series (2022-2026)', ANN,
  'Annual archive. A newer five-release program and relatively straightforward to catalog.',
  completion='All five releases 2022-2026. A bourbon-only set is three (2022, 2024, 2026).',
  items=[(i, 'Annual', 'core') for i in hh_her], goals=[('Heritage 2022-26 (5)', hh_her), ('Bourbon-only (3)', [hh_her[0], hh_her[2], hh_her[4]])],
  annual_rank=5, target='Annual age statement', phase=None)

parkers = [(2007, 1, 'Cask Strength', 'Multiple proofs'), (2008, 2, '27 Year', '96'), (2009, 3, 'Golden Anniversary', '100'),
           (2010, 4, 'Wheated Bourbon', '127.8 / 124.2'), (2011, 5, 'Cognac Finish', '100'), (2012, 6, 'Blend of Mashbills', 'Multiple proofs'),
           (2013, 7, 'Promise of Hope', '96'), (2014, 8, 'Original Batch Wheat Whiskey', 'Multiple proofs'), (2015, 9, 'Malt Whiskey', '108'),
           (2016, 10, '24 Year Bottled-in-Bond Bourbon', '100'), (2017, 11, '11 Year Single Barrel', '122'), (2018, 12, 'Orange Curacao Finish', '110'),
           (2019, 13, 'Heavy Char Rye', '105'), (2020, 14, 'Heavy Char Bourbon', '120'), (2021, 15, 'Heavy Char Wheat Whiskey', '122'),
           (2022, 16, 'Double Barreled Blend Bourbon', '132.2'), (2023, 17, 'Kentucky Straight Rye', '128.8'), (2024, 18, 'Heavy Toast Cognac Finish', '107'),
           (2025, 19, 'Kentucky Straight American Whiskey', '122.5'), (2026, 20, '14 Year Kentucky Straight Bourbon', '118')]
pk = []
for y, n, nm, pr in parkers:
    cat = 'rye' if 'Rye' in nm else 'wheat-whiskey' if 'Wheat Whiskey' in nm else 'malt' if 'Malt' in nm else 'american-whiskey' if 'American Whiskey' in nm else 'bourbon'
    try: p = float(pr)
    except ValueError: p = None
    pk.append(B('parkers-%d' % y, "Parker's Heritage", "Parker's Heritage %d (#%d) %s" % (y, n, nm), HH, cat=cat, year=y, proof=p,
                note='Proof: %s.' % pr + (' Especially significant age-stated historical target.' if nm in ('27 Year', '24 Year Bottled-in-Bond Bourbon') else '')))
C('parkers-heritage', "Parker's Heritage Collection", HH, 'Annual series (2007-2026)', ANN,
  "Twenty annual releases, 2007-2026. Some years have more than one proof; proof variants are optional subtargets, not additional editions. The full whiskey collection includes rye, wheat and malt, not only bourbon.",
  completion='Practical completion: 20 distinct numbered editions, not every proof variation. Begin with a recent five-year run (2019-2026 is a sensible boundary) and add historical releases as condition, provenance and budget permit.',
  items=[(i, 'Annual', 'core') for i in pk], goals=[('All 20 editions', pk), ('Recent run 2019-2026 (8)', pk[-8:])],
  annual_rank=4, target='Numbered edition')

# ---------- Old Forester beyond Whiskey Row
bday = [B('of-birthday-%d' % y, 'Old Forester Birthday Bourbon', 'Old Forester Birthday Bourbon %d' % y, OF, year=y, note='Record vintage, age, proof, seal and source.') for y in range(2022, 2027)]
C('birthday-bourbon', 'Old Forester Birthday Bourbon', OF, 'Vertical (annual vintage)', ANN,
  'First released in 2002; an annual vintage collection celebrating founder George Garvin Brown. Choose a recent five-year run first; earlier years are a historical archive with provenance. The 2026 producer FAQ stated that direct distillery purchase was through its sweepstakes process; that does not establish future release procedures.',
  completion='Recent five-year run 2022-2026. Add older vintages (from 2002) as a historical archive.',
  items=[(i, 'Vintage', 'core') for i in bday], goals=[('2022-2026 run (5)', bday)],
  annual_rank=2, target='Vintage vertical from 2002', related=['whiskey-row'], guidance='Use "Add bottle" for earlier vintages (2002-2021).')
s117 = [B('of-117-high-angels-share', 'Old Forester 117 Series', 'Old Forester 117 Series High Angels\' Share', OF, note='Selected target; distinguish initial releases, repeats and reissues by release date.'),
        B('of-117-warehouse-k', 'Old Forester 117 Series', 'Old Forester 117 Series Warehouse K', OF, note='Selected target.'),
        B('of-117-1910-extra-old', 'Old Forester 117 Series', 'Old Forester 117 Series 1910 Extra Old', OF, note='Selected target.'),
        B('of-117-whiskey-row-fire', 'Old Forester 117 Series', 'Old Forester 117 Series Whiskey Row Fire', OF, note='Selected target.'),
        B('of-117-1910-extra-extra-old', 'Old Forester 117 Series', 'Old Forester 117 Series 1910 Extra Extra Old', OF, note='Selected target.')]
C('of-117', 'Old Forester 117 Series', OF, 'Named series', ANN,
  'Introduced in 2021, a named experimental release program. The brand also lists rye variants. The examples here are not the complete archive.',
  completion='Choose a bounded run - the handbook recommends bounding the 117 Series rather than buying every release.',
  items=[(i, 'Named release', 'core') for i in s117], goals=[('Selected targets (5)', s117)], annual_rank=8, related=['whiskey-row'])
C('of-tribute', 'Old Forester Tribute Series', OF, 'Annual series (from 2026)', ANN,
  'Launched in 2026 as an annual age-stated ultra-premium program. Inaugural edition: 12-year bourbon at 115 proof. An opportunity to define a vertical at its inception; do not assume future supply, pricing or resale demand.',
  completion='Collect from the 2026 inception forward; record the precise release year and keep the original presentation.',
  items=[(trib, 'Inaugural 2026', 'core')], goals=[('Tribute 2026+', [trib])], target='Emerging program', related=['whiskey-row'])

# ---------- batch series with no pre-defined items
C('bookers', "Booker's", JB, 'Batch series', ANN,
  'Batch-numbered, barrel-strength bourbon from James B. Beam.',
  completion='One complete calendar year; keep boxes and labels. Identity: batch identifier (e.g. year-batch), name, proof, age.', items=[], annual_rank=10,
  guidance='Add each batch as you decide to collect it (Add bottle).')
C('ec-barrel-proof-series', 'Elijah Craig Barrel Proof', HH, 'Batch series', ANN,
  'Batch code + proof + age. Keep legacy releases separate.',
  completion='One year or 3-5 consecutive years.',
  priority='Decoding the Heaven Hill batch convention: A/B/C = release sequence; next digit(s) = month (often 1, 5 or 9); final two digits = year. A123 = first batch, January 2023; B523 = second batch, May 2023; C923 = third batch, September 2023. Cadence can change - record the code on the actual bottle rather than manufacturing expected codes.',
  watch='A store pick is not automatically a numbered distillery batch. Proof alone is not identity.', items=[], annual_rank=13, related=['elijah-craig'])
C('larceny-barrel-proof', 'Larceny Barrel Proof', HH, 'Batch series', ANN,
  'Batch code + proof + age (same A/B/C batch convention as Elijah Craig Barrel Proof).',
  completion='One year, or side-by-side comparable batches.', items=[], annual_rank=19)
C('stagg', 'Stagg (batch collection)', BT, 'Batch series', ANN,
  'Barrel proof batch collection; George T. Stagg is the separate BTAC expression. Identity: batch number or code + proof.',
  completion='A finite run; older Stagg Jr. label era separate.', items=[], annual_rank=20, related=['btac-rep'])
C('four-roses-lesb', 'Four Roses Limited Edition Small Batch', fr, 'Annual vintage', ANN,
  'Annual vintage program, not a single-recipe release. Identity: vintage, proof and recipe blend.',
  completion='Recent 3-5 year vintage run.', items=[], annual_rank=6, related=['four-roses'])
exp = B('fr-experimental-001-mizunara', 'Four Roses Experimental Series', 'Four Roses Experimental Series No. 001 Mizunara', fr, year=2026,
        note='Launched 2026. Track numbered Experimental releases separately; do not assume value of an emerging series from novelty alone.')
C('four-roses-experimental', 'Four Roses Experimental Series', fr, 'Numbered series (from 2026)', ANN,
  'The Experimental Series launched in 2026 with No. 001 Mizunara.', completion='Track numbered releases separately.',
  items=[(exp, 'No. 001', 'core')], goals=[('Experimental No. 001+', [exp])], annual_rank=18, related=['four-roses'])
C('grain-to-glass', 'Heaven Hill Grain to Glass', HH, 'Annual program', ANN,
  'A separate agriculture- and grain-focused program. Inventory by crop, mash bill, whiskey type and year rather than simply brand.',
  completion='Crop / mash bill / year.', items=[], annual_rank=17)
C('king-of-kentucky', 'King of Kentucky', BF, 'Annual vintage', ANN,
  'Vintage prestige bottlings. One bottle per modern year, with proof/barrel variants optional.', completion='Annual release / proof.', items=[], annual_rank=3)
C('woodford-batch-proof', 'Woodford Reserve Batch Proof', BF, 'Vertical', ANN,
  'Release year + proof. A five-year vertical; record branding overlap with the Master\'s Collection.', items=[], completion='Five-year vertical.')

# ================================================================ ADDITIONAL
bk = [B('bakers-7', "Baker's", "Baker's 7 Year Single Barrel", JB, age='7 Year', note='Track exact age and barrel variants separately.'),
      B('bakers-13', "Baker's", "Baker's 13 Year Single Barrel", JB, age='13 Year', note='Track exact age and barrel variants separately.')]
C('bakers', "Baker's / Jim Beam", JB, 'Specialist', ADD, 'Single barrel age and proof family.', completion='7 Year and 13 Year; track exact age and barrel variants separately.',
  items=[(i, 'Age', 'core') for i in bk])
C('willett', 'Willett Family Estate', 'Willett', 'Single-barrel archive', ADD,
  'Barrel provenance and age. Purple-top bottles vary by barrel.', completion='One bourbon per selected age, or one documented barrel series.', items=[])
C('remus', 'Remus Repeal Reserve', 'MGP / Ross & Squibb', 'Numbered annual', ADD,
  'Numbered annual bourbon blend.', completion='One of each Roman-numeral release in a declared range.', items=[])
C('blood-oath', 'Blood Oath / Lux Row', 'Lux Row', 'Numbered series', ADD,
  'Numbered Pact releases; blends and finishes vary.', completion='One of each Pact in a defined sequence.', items=[])
C('yellowstone', 'Yellowstone Limited Edition', 'Limestone Branch', 'Annual', ADD,
  'Annual bourbon release.', completion='A recent vintage run rather than every Yellowstone label.', items=[])
C('lux-row', 'Lux Row premium releases', 'Lux Row', 'Named series', ADD,
  'Named aged and finished bourbons.', completion='Choose a finite age ladder or named series.', items=[])
C('kentucky-peerless', 'Kentucky Peerless', 'Kentucky Peerless', 'Specialist', ADD,
  'Single barrel / double oak.', completion='One of each named major bourbon expression; avoid unlimited picks.', items=[])
C('ofc', 'O.F.C. / Buffalo Trace', BT, 'Specialist', ADD,
  'Vintage-dated luxury decanters.', completion='One per documented vintage; specialist-level budget and authentication.', items=[])

# status cleanup: only the three phase-1 anchors start Active
for c in COLLS:
    if c['id'] in ('weller', 'whiskey-row', 'knob-creek'): c['status'] = 'Active'

# ---------------------------------------------------------------- write
os.makedirs('data', exist_ok=True)
with open('data/bottles.json', 'w') as f:
    json.dump(list(BOTTLES.values()), f, separators=(',', ':'))
with open('data/collections.json', 'w') as f:
    json.dump(dict(edition='The Bourbon Collector\'s Handbook 2026, Nov 25 2026', collections=COLLS), f, separators=(',', ':'))
print('bottles', len(BOTTLES), 'collections', len(COLLS))
