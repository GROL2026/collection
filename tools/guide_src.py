# -*- coding: utf-8 -*-
"""Shopper's guide: well-known American whiskey expressions with a built-in collectability rating.

This is the instant, offline rating the Shop tab shows (Claude's live analysis is fetched separately, on demand).
Ratings are judgement calls for a typical collector as of late 2026; MSRP values are approximate US suggested
retail and vary by state (control states like Ohio set their own prices). Leave msrp None when unsure.

FAMILY: producer, brand, cat (bourbon/rye/...), mash (wheated/traditional/high-rye/rye/malt/corn/wheat/blend/four-grain),
        fl = typical flavour tags, al = aliases that apply to every row in the family.
ROW:    (id, name, proof, age, avail, release, msrp, score, take, aliases[, overrides])
        id      Handbook id when the bottle is in data/bottles.json (so Have/Want line up), else a new 'g-' id
        proof   number, or None for barrel proof / varies
        avail   1 shelf  2 limited  3 allocated  4 unicorn (lottery / very hard)
        release core | annual | limited | sb (single barrel / store pick) | disc (discontinued) | export
        score   0-100 collectability for a typical collector
        overrides dict: fl, mash, cat, flags (extra chips), producer
Flavour tags: caramel vanilla butterscotch honey chocolate nutty oak cherry fruit baking-spice rye-spice cinnamon tobacco leather herbal floral
"""

F = {}
def fam(key, producer, brand, cat, mash, fl, al=()):
    F[key] = dict(producer=producer, brand=brand, cat=cat, mash=mash, fl=list(fl), al=list(al), rows=[])
def r(key, *row):
    F[key]['rows'].append(row)

# ---------------- Buffalo Trace ----------------
fam('bt1', 'Buffalo Trace', 'Buffalo Trace', 'bourbon', 'traditional', ['caramel', 'vanilla', 'cherry', 'oak', 'baking-spice'], ['bt', 'sazerac'])
r('bt1', 'g-buffalo-trace', 'Buffalo Trace', 90, None, 1, 'core', 30, 12, 'The everyday benchmark. Drink it; nobody collects it.', ['buffalo'])
r('bt1', 'g-buffalo-trace-kosher-wheat', 'Buffalo Trace Kosher Wheat Recipe', 94, '7 Year', 3, 'limited', 70, 55, 'Kosher line is genuinely hard to find; the wheat recipe is the favourite.', ['kosher'], {'mash': 'wheated', 'fl': ['caramel', 'vanilla', 'honey', 'butterscotch']})
r('bt1', 'g-buffalo-trace-kosher-rye', 'Buffalo Trace Kosher Rye Recipe', 94, '7 Year', 3, 'limited', 70, 50, 'Scarce kosher release; the rye recipe is the spicier of the three.', ['kosher'], {'mash': 'high-rye'})
r('bt1', 'g-btac-experimental', 'Buffalo Trace Experimental Collection', 90, None, 3, 'limited', 50, 62, 'Small one-off experiments; collected by BT completists more than drinkers.', ['experimental'])
r('bt1', 'g-stagg', 'Stagg (formerly Stagg Jr.)', None, None, 2, 'core', 60, 52, 'Barrel-proof Stagg batches are easier to find than they were; buy at MSRP, not above.', ['stagg jr', 'staggjr', 'baby stagg'], {'fl': ['cherry', 'chocolate', 'caramel', 'oak', 'baking-spice']})
r('bt1', 'g-benchmark', 'Benchmark Old No. 8', 80, None, 1, 'core', 15, 3, 'Bottom-shelf mixer. No collector value.', [])
r('bt1', 'g-old-charter-oak', 'Old Charter Oak (wood series)', 92, None, 2, 'limited', 50, 40, 'Rotating oak-species series; fun to complete, rarely chased.', ['oco', 'charter oak'])
r('bt1', 'eagle-rare-10', 'Eagle Rare 10 Year', 90, '10 Year', 2, 'core', 45, 30, 'Common again in many markets; a good-value 10 year, not a collectible.', ['er10', 'er 10', 'eagle'])
r('bt1', 'eagle-rare-12', 'Eagle Rare 12 Year', None, '12 Year', 3, 'limited', None, 75, 'Newer, scarce age-stated step between ER10 and ER17; worth grabbing.', ['er12'])
r('bt1', 'eagle-rare-17', 'Eagle Rare 17 Year', None, '17 Year', 4, 'annual', 125, 93, 'BTAC member. Lottery-level; a trophy at anything near MSRP.', ['er17', 'btac'])
r('bt1', 'btac-2026-er17', 'Eagle Rare 17 Year 2026', None, '17 Year', 4, 'annual', 125, 93, 'This year\'s BTAC release. Buy at MSRP without hesitation.', ['er17', 'btac'])
r('bt1', 'double-eagle-very-rare-20', 'Double Eagle Very Rare 20 Year', None, '20 Year', 4, 'limited', 2500, 96, 'Ultra-premium decanter; a display trophy priced like one.', ['devr'])
r('bt1', 'eagle-rare-25', 'Eagle Rare 25 Year', None, '25 Year', 4, 'limited', 1000, 97, 'Crystal-decanter 25 year; very few bottles, huge secondary premium.', ['er25'])
r('bt1', 'eagle-rare-30', 'Eagle Rare 30 Year', None, '30 Year', 4, 'limited', None, 98, 'One of the oldest Buffalo Trace releases; museum-level rarity.', ['er30'])
r('bt1', 'btac-stagg', 'George T. Stagg', None, None, 4, 'annual', 125, 94, 'BTAC barrel-proof monster; every vintage is collected.', ['gts', 'stagg', 'btac'], {'fl': ['cherry', 'chocolate', 'oak', 'caramel', 'leather']})
r('bt1', 'btac-2026-stagg', 'George T. Stagg 2026', None, None, 4, 'annual', 125, 94, 'This year\'s Stagg. Lottery bottle; grab it.', ['gts', 'btac'], {'fl': ['cherry', 'chocolate', 'oak', 'caramel', 'leather']})
r('bt1', 'taylor-small-batch', 'E.H. Taylor Small Batch', 100, None, 2, 'core', 50, 42, 'Bottled-in-bond staple of the Taylor line; easy entry to a collectible family.', ['eht', 'ehtsb', 'taylor sb', 'colonel taylor'])
r('bt1', 'taylor-single-barrel', 'E.H. Taylor Single Barrel', 100, None, 3, 'sb', 70, 58, 'Harder than Small Batch; a solid Taylor-line piece.', ['eht', 'ehtsib'])
r('bt1', 'taylor-barrel-proof', 'E.H. Taylor Barrel Proof', None, None, 3, 'limited', 80, 74, 'Batched barrel proof; collectors track batch numbers.', ['eht', 'ehtbp'], {'fl': ['cherry', 'caramel', 'oak', 'chocolate', 'baking-spice']})
r('bt1', 'taylor-straight-rye', 'E.H. Taylor Straight Rye', 100, None, 3, 'core', 70, 52, 'Bonded rye with Taylor branding; collected mostly to complete the line.', ['eht rye'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'herbal', 'fruit', 'baking-spice']})
r('bt1', 'taylor-barrel-proof-rye', 'E.H. Taylor Barrel Proof Rye', None, None, 3, 'limited', 80, 76, 'Rare barrel-proof rye; strong collector demand.', ['eht bp rye'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'herbal', 'chocolate', 'baking-spice']})
r('bt1', 'taylor-old-fashioned-sour-mash', 'E.H. Taylor Old Fashioned Sour Mash', 100, None, 4, 'disc', None, 85, 'Long-gone one-off; dusty collectors chase it.', ['eht'])
r('bt1', 'taylor-warehouse-c-tornado', 'E.H. Taylor Warehouse C Tornado Surviving', 100, None, 4, 'disc', None, 86, 'Tornado-surviving barrels; a story bottle with real scarcity.', ['eht', 'tornado'])
r('bt1', 'taylor-cured-oak', 'E.H. Taylor Cured Oak', 100, None, 4, 'disc', None, 84, 'One-off special release; part of the Taylor completion set.', ['eht'])
r('bt1', 'taylor-seasoned-wood', 'E.H. Taylor Seasoned Wood', 100, None, 4, 'disc', None, 84, 'One-off special release; part of the Taylor completion set.', ['eht'])
r('bt1', 'taylor-four-grain', 'E.H. Taylor Four Grain', 100, '12 Year', 4, 'disc', None, 86, 'Well-regarded 12 year four-grain one-off.', ['eht'], {'mash': 'four-grain'})
r('bt1', 'taylor-amaranth', 'E.H. Taylor Amaranth', 100, None, 4, 'limited', None, 85, 'Amaranth-grain one-off; interesting and scarce.', ['eht'])
r('bt1', 'taylor-18-marriage', 'E.H. Taylor 18 Year Marriage', 100, '18 Year', 4, 'limited', 500, 92, 'Oldest Taylor release; a cornerstone trophy for the line.', ['eht 18'])
r('bt1', 'taylor-warehouse-c-bourbon', 'E.H. Taylor Warehouse C Bourbon', 100, None, 4, 'limited', None, 84, 'Single-warehouse special; completes the Taylor run.', ['eht'])
r('bt1', 'taylor-distillers-council', 'E.H. Taylor Distiller\'s Council', 100, None, 4, 'limited', None, 85, 'Rare special release; strong completionist demand.', ['eht'])
r('bt1', 'taylor-btac-bib', 'E.H. Taylor Bottled-in-Bond', 100, None, 4, 'annual', 125, 88, 'Newer BTAC slot for Taylor; annual and very scarce.', ['btac', 'eht'])
r('bt1', 'btac-2026-taylor-bib', 'E.H. Taylor Bottled-in-Bond 2026', 100, None, 4, 'annual', 125, 88, 'This year\'s BTAC Taylor; grab it at MSRP.', ['btac', 'eht'])

fam('bt2', 'Buffalo Trace', 'Blanton\'s', 'bourbon', 'high-rye', ['honey', 'caramel', 'fruit', 'baking-spice', 'vanilla'], ['bt', 'blantons'])
r('bt2', 'blantons-original', 'Blanton\'s Original Single Barrel', 93, None, 2, 'sb', 75, 45, 'Famous horse stoppers keep it popular; buy at MSRP, skip markups.', ['blantons', 'blanton', 'bsb'])
r('bt2', 'blantons-gold', 'Blanton\'s Gold Edition', 103, None, 3, 'export', 120, 70, 'Higher-proof Gold; scarce in the US and a step up in collectability.', ['gold', 'blantons gold'])
r('bt2', 'blantons-sftb', 'Blanton\'s Straight from the Barrel', None, None, 3, 'export', 150, 74, 'Uncut Blanton\'s; the one enthusiasts want most from the line.', ['sftb'])
r('bt2', 'blantons-special-reserve', 'Blanton\'s Special Reserve', 80, None, 3, 'export', None, 45, 'Lower-proof export version; collected for completeness only.', ['green blantons'])
r('bt2', 'blantons-takara-black', 'Blanton\'s Takara Black', 80, None, 4, 'export', None, 78, 'Japan-market edition; hard to get stateside.', ['takara'])
r('bt2', 'blantons-takara-red', 'Blanton\'s Takara Red', 93, None, 4, 'export', None, 80, 'Japan-market edition; hard to get stateside.', ['takara'])
r('bt2', 'blantons-takara-gold', 'Blanton\'s Takara Gold', 103, None, 4, 'export', None, 84, 'Japan-market Gold; very scarce in the US.', ['takara'])
r('bt2', 'blantons-silver', 'Blanton\'s Silver Edition', 98, None, 4, 'disc', None, 88, 'Discontinued duty-free edition; a real dusty find.', ['silver'])
r('bt2', 'g-rock-hill-farms', 'Rock Hill Farms Single Barrel', 100, None, 3, 'sb', 60, 66, 'Quiet allocated Mashbill #2 single barrel; enthusiasts rate it highly.', ['rhf', 'rock hill'], {'brand': 'Rock Hill Farms'})
r('bt2', 'g-elmer-t-lee', 'Elmer T. Lee Single Barrel', 90, None, 3, 'sb', 50, 60, 'Allocated and beloved; drink-or-hold both make sense.', ['etl', 'elmer'], {'brand': 'Elmer T. Lee'})
r('bt2', 'g-hancocks', 'Hancock\'s President\'s Reserve', 88.9, None, 3, 'sb', 70, 55, 'Allocated single barrel; collected less than its siblings.', ['hancocks'], {'brand': 'Hancock\'s'})
r('bt2', 'g-aaa-10', 'Ancient Ancient Age 10 Year', 86, '10 Year', 3, 'core', 30, 55, 'Cheap, scarce, regional; a cult bottle and great value if seen.', ['aaa10', 'aaa 10', 'triple a'], {'brand': 'Ancient Age'})
r('bt2', 'g-ancient-age', 'Ancient Age', 80, None, 1, 'core', 12, 3, 'Bottom-shelf. Drink or mix.', ['aa'], {'brand': 'Ancient Age'})

fam('wel', 'Buffalo Trace', 'W.L. Weller', 'bourbon', 'wheated', ['caramel', 'vanilla', 'butterscotch', 'honey'], ['weller', 'wheater', 'bt'])
r('wel', 'weller-special-reserve', 'W.L. Weller Special Reserve', 90, None, 2, 'core', 35, 30, 'Easy-drinking wheater; easy to find now, so pay MSRP only.', ['wsr', 'green weller', 'weller sr'])
r('wel', 'weller-antique-107', 'W.L. Weller Antique 107', 107, None, 3, 'core', 55, 52, 'Popular higher-proof wheater; a key piece of the Weller set.', ['owa', 'old weller antique', 'wa107', '107'])
r('wel', 'weller-12', 'W.L. Weller 12 Year', 90, '12 Year', 3, 'core', 50, 62, 'Age-stated wheater; steady demand and secondary premium.', ['w12', 'weller 12'])
r('wel', 'weller-full-proof', 'W.L. Weller Full Proof', 114, None, 3, 'core', 60, 72, 'Barrel-entry proof wheater; strongly sought.', ['wfp', 'full proof'])
r('wel', 'weller-cypb', 'W.L. Weller C.Y.P.B.', 95, None, 3, 'limited', 50, 70, 'Crowd-sourced recipe; scarce, completes the Weller lineup.', ['cypb'])
r('wel', 'weller-single-barrel', 'W.L. Weller Single Barrel', 97, None, 4, 'sb', 55, 76, 'The scarcest regular Weller; grab it.', ['wsb'])
r('wel', 'wlw', 'William Larue Weller', None, None, 4, 'annual', 125, 96, 'BTAC wheater; the most chased BTAC bottle.', ['wlw', 'btac', 'larue'], {'fl': ['caramel', 'butterscotch', 'cherry', 'oak', 'vanilla']})
r('wel', 'btac-2026-wlw', 'William Larue Weller 2026', None, None, 4, 'annual', 125, 96, 'This year\'s WLW. Trophy at MSRP.', ['wlw', 'btac'], {'fl': ['caramel', 'butterscotch', 'cherry', 'oak', 'vanilla']})
r('wel', 'daniel-weller-emmer', 'Daniel Weller Emmer Wheat', None, None, 4, 'limited', 100, 84, 'First Daniel Weller (2023); limited, prized by Weller completists.', ['daniel weller'])
r('wel', 'daniel-weller-spelt', 'Daniel Weller Spelt Wheat', None, '10 Year', 4, 'limited', 100, 82, 'Later Daniel Weller grain release; limited and sought.', ['daniel weller'])
r('wel', 'weller-millennium', 'Weller Millennium', None, None, 4, 'disc', None, 95, 'Very old, very rare decanter release; a dusty grail.', ['millennium'], {'cat': 'blend'})

fam('vw', 'Buffalo Trace', 'Van Winkle', 'bourbon', 'wheated', ['caramel', 'butterscotch', 'vanilla', 'oak', 'honey'], ['pappy', 'van winkle', 'vw', 'bt'])
r('vw', 'orvw-10', 'Old Rip Van Winkle 10 Year', 107, '10 Year', 4, 'annual', 90, 90, 'Entry Van Winkle; still a lottery bottle and a sure collectible.', ['orvw', 'orvw10', 'old rip'])
r('vw', 'vwsr-12', 'Van Winkle Special Reserve 12 Year', 90.4, '12 Year', 4, 'annual', 100, 92, '"Lot B". Annual lottery bottle with strong secondary demand.', ['lot b', 'vwsr', 'pappy 12'])
r('vw', 'vw-rye-13', 'Van Winkle Family Reserve Rye 13 Year', 95.6, '13 Year', 4, 'annual', 150, 93, 'Rarest of the annual Van Winkles; rye fans and completists both chase it.', ['vw rye', 'pappy rye'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'herbal', 'oak', 'fruit']})
r('vw', 'pvw-15', 'Pappy Van Winkle 15 Year', 107, '15 Year', 4, 'annual', 140, 97, 'The iconic bottle. Always a trophy; buy at anything near MSRP.', ['pvw15', 'pappy 15'])
r('vw', 'pvw-20', 'Pappy Van Winkle 20 Year', 90.4, '20 Year', 4, 'annual', 250, 98, 'Ultra-rare annual; trophy with deep secondary demand.', ['pvw20', 'pappy 20'])
r('vw', 'pvw-23', 'Pappy Van Winkle 23 Year', 95.6, '23 Year', 4, 'annual', 360, 99, 'The top of the Van Winkle pyramid.', ['pvw23', 'pappy 23'])
r('vw', 'orvw-25', 'Old Rip Van Winkle 25 Year', None, '25 Year', 4, 'limited', None, 99, 'One-off decanter release; museum-grade rarity.', ['orvw25'])

fam('saz', 'Buffalo Trace', 'Sazerac', 'rye', 'rye', ['rye-spice', 'baking-spice', 'herbal', 'fruit'], ['sazerac', 'bt'])
r('saz', 'g-sazerac-rye', 'Sazerac Rye', 90, None, 2, 'core', 35, 20, '"Baby Saz". Good, affordable rye; not a collectible.', ['baby saz', 'saz'])
r('saz', 'btac-handy', 'Thomas H. Handy Sazerac Rye', None, None, 4, 'annual', 125, 88, 'BTAC barrel-proof rye; the most attainable BTAC but still a trophy.', ['handy', 'thh', 'btac'])
r('saz', 'btac-2026-handy', 'Thomas H. Handy Sazerac Rye 2026', None, None, 4, 'annual', 125, 88, 'This year\'s Handy; grab it at MSRP.', ['handy', 'btac'])
r('saz', 'btac-sazerac-18', 'Sazerac 18 Year Rye', 90, '18 Year', 4, 'annual', 125, 92, 'BTAC 18 year rye; rare and treasured.', ['saz 18', 'btac'])
r('saz', 'btac-2026-sazerac-18', 'Sazerac 18 Year Rye 2026', 90, '18 Year', 4, 'annual', 125, 92, 'This year\'s Saz 18; trophy at MSRP.', ['saz 18', 'btac'])

# ---------------- Barton 1792 (Sazerac) ----------------
fam('b1792', 'Barton 1792', '1792', 'bourbon', 'high-rye', ['caramel', 'rye-spice', 'baking-spice', 'vanilla', 'fruit'], ['1792', 'barton'])
r('b1792', '1792-small-batch', '1792 Small Batch', 93.7, None, 1, 'core', 35, 12, 'Solid shelf pour; no collector value.', ['1792 sb'])
r('b1792', '1792-bib', '1792 Bottled-in-Bond', 100, None, 2, 'core', 45, 30, 'Good bonded pour; lightly allocated.', ['1792 bib'])
r('b1792', '1792-single-barrel', '1792 Single Barrel', 98.6, None, 2, 'sb', 50, 32, 'Single barrel; varies barrel to barrel.', [])
r('b1792', '1792-full-proof', '1792 Full Proof', 125, None, 2, 'core', 50, 45, 'Big, well-reviewed barrel-entry proof; good value.', ['1792 fp'])
r('b1792', '1792-sweet-wheat', '1792 Sweet Wheat', 91.2, None, 3, 'limited', 45, 60, 'Limited wheated release; Weller alternative fans seek it.', [], {'mash': 'wheated', 'fl': ['caramel', 'vanilla', 'honey', 'butterscotch']})
r('b1792', '1792-12', '1792 Aged Twelve Years', 96.6, '12 Year', 3, 'limited', 50, 55, 'Age-stated limited release; nice middle-tier pickup.', ['1792 12'])
r('b1792', '1792-high-rye', '1792 High Rye', 94.3, None, 3, 'limited', 45, 50, 'Limited release; spicier than the core.', [])
r('b1792', '1792-port-finish', '1792 Port Finish', 125, None, 3, 'limited', 50, 48, 'Port-finished limited release; fruity.', [], {'fl': ['fruit', 'cherry', 'chocolate', 'caramel']})
r('b1792', 'g-very-old-barton', 'Very Old Barton', 100, None, 2, 'core', 20, 25, 'Kentucky value cult pour; regional.', ['vob'])
r('b1792', 'g-thomas-s-moore', 'Thomas S. Moore Cask Finish', 95, None, 2, 'limited', 70, 40, 'Cask-finished line; nice, not much chased.', ['tsm'], {'fl': ['fruit', 'caramel', 'chocolate', 'vanilla']})

# ---------------- Heaven Hill ----------------
fam('hh', 'Heaven Hill', 'Heaven Hill', 'bourbon', 'traditional', ['caramel', 'vanilla', 'nutty', 'oak', 'baking-spice'], ['heaven hill', 'hh'])
r('hh', 'g-evan-williams', 'Evan Williams Black Label', 86, None, 1, 'core', 15, 3, 'Value staple. Drink or mix.', ['ew', 'evan'], {'brand': 'Evan Williams'})
r('hh', 'g-ew-bib', 'Evan Williams Bottled-in-Bond', 100, None, 1, 'core', 18, 8, 'Great value bonded pour; no collector value.', ['ew bib', 'white label'], {'brand': 'Evan Williams'})
r('hh', 'g-ew-single-barrel', 'Evan Williams Single Barrel Vintage', 86.6, None, 1, 'sb', 30, 22, 'Vintage-dated single barrel; good value.', ['ewsb'], {'brand': 'Evan Williams'})
r('hh', 'g-henry-mckenna-10', 'Henry McKenna 10 Year Bottled-in-Bond', 100, '10 Year', 2, 'sb', 45, 40, 'Award-winning bonded 10 year single barrel; a smart grab at MSRP.', ['hmk', 'hm10', 'mckenna'], {'brand': 'Henry McKenna'})
r('hh', 'g-hh-7-bib', 'Heaven Hill 7 Year Bottled-in-Bond', 100, '7 Year', 1, 'core', 40, 18, 'Solid bonded pour; not collectible.', ['hh7'])
r('hh', 'g-hh-grain-to-glass', 'Heaven Hill Grain to Glass', None, None, 3, 'limited', None, 55, 'Newer, small-production series; still finding its collector audience.', ['g2g'])
r('hh', 'hh-her-2022', 'Heaven Hill Heritage Collection 2022 17 Year Bourbon', 118, '17 Year', 4, 'annual', 175, 82, 'Annual old-stock release; collected as a series.', ['heritage', 'hhhc'])
r('hh', 'hh-her-2023', 'Heaven Hill Heritage Collection 2023 20 Year Corn Whiskey', None, '20 Year', 4, 'annual', 175, 80, 'Rare old corn; a series piece.', ['heritage'], {'cat': 'corn-whiskey', 'mash': 'corn', 'fl': ['caramel', 'oak', 'honey', 'vanilla']})
r('hh', 'hh-her-2024', 'Heaven Hill Heritage Collection 2024 18 Year Bourbon', None, '18 Year', 4, 'annual', 175, 82, 'Annual old-stock release; a series piece.', ['heritage'])
r('hh', 'hh-her-2025', 'Heaven Hill Heritage Collection 2025 19 Year Wheat Whiskey', None, '19 Year', 4, 'annual', 175, 82, 'Old wheat whiskey; unusual and scarce.', ['heritage'], {'cat': 'wheat-whiskey', 'mash': 'wheat', 'fl': ['honey', 'caramel', 'oak', 'vanilla']})
r('hh', 'hh-her-2026', 'Heaven Hill Heritage Collection 2026 22 Year Bourbon', 129.2, '22 Year', 4, 'annual', None, 86, 'Oldest Heritage so far; strong trophy potential.', ['heritage'])

fam('ec', 'Heaven Hill', 'Elijah Craig', 'bourbon', 'traditional', ['caramel', 'vanilla', 'oak', 'nutty', 'baking-spice'], ['elijah craig', 'ec', 'heaven hill'])
r('ec', 'ec-small-batch', 'Elijah Craig Small Batch', 94, None, 1, 'core', 35, 10, 'Reliable shelf bourbon; no collector value.', ['ecsb'])
r('ec', 'ec-toasted', 'Elijah Craig Toasted Barrel Bourbon', 94, None, 2, 'core', 55, 25, 'Sweeter toasted finish; easy to find.', [], {'fl': ['caramel', 'chocolate', 'vanilla', 'butterscotch']})
r('ec', 'ec-barrel-proof', 'Elijah Craig Barrel Proof (batch)', None, '12 Year', 2, 'limited', 75, 48, '"ECBP": three batches a year; fans collect batch codes (e.g. A126).', ['ecbp', 'barrel proof', 'a126', 'b526', 'c926'], {'fl': ['caramel', 'oak', 'chocolate', 'nutty', 'baking-spice']})
r('ec', 'ec-15-single-barrel', 'Elijah Craig 15 Year Single Barrel', None, '15 Year', 3, 'sb', None, 62, 'Older age statement; scarce.', [])
r('ec', 'ec-18-single-barrel', 'Elijah Craig 18 Year Single Barrel', 90, '18 Year', 3, 'sb', 200, 74, 'Highly regarded old single barrel; good trophy for the shelf.', ['ec18'])
r('ec', 'ec-21-single-barrel', 'Elijah Craig 21 Year Single Barrel', None, '21 Year', 4, 'sb', None, 82, 'Rare old single barrel.', ['ec21'])
r('ec', 'ec-23-single-barrel', 'Elijah Craig 23 Year Single Barrel', None, '23 Year', 4, 'sb', None, 86, 'Very old and rare; oak-forward.', ['ec23'])
r('ec', 'ec-legacy-12', 'Elijah Craig Legacy 12 Year Small Batch', None, '12 Year', 3, 'limited', None, 55, 'Commemorative 12 year; limited.', [])
r('ec', 'ec-rye', 'Elijah Craig Straight Rye / Toasted Rye', 94, None, 1, 'core', 35, 12, 'Easy rye pour; no collector value.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'caramel', 'baking-spice']})

fam('lar', 'Heaven Hill', 'Larceny', 'bourbon', 'wheated', ['caramel', 'honey', 'butterscotch', 'vanilla'], ['larceny', 'heaven hill'])
r('lar', 'g-larceny', 'Larceny Small Batch', 92, None, 1, 'core', 30, 8, 'Affordable wheater; drink it.', [])
r('lar', 'g-larceny-bp', 'Larceny Barrel Proof', None, '6-8 Year', 2, 'limited', 70, 45, '"LBP": three batches a year; strong value for wheated fans.', ['lbp', 'larceny barrel proof'])

fam('ofz', 'Heaven Hill', 'Old Fitzgerald', 'bourbon', 'wheated', ['caramel', 'honey', 'butterscotch', 'oak', 'vanilla'], ['old fitz', 'old fitzgerald', 'heaven hill', 'decanter'])
for _id, _nm, _age, _sc in [('of-2018-spring-11', 'Old Fitzgerald Decanter 2018 Spring 11 Year', '11 Year', 76), ('of-2018-fall-9', 'Old Fitzgerald Decanter 2018 Fall 9 Year', '9 Year', 74), ('of-2018-vvs-14', 'Old Fitzgerald Decanter 2018 VVS 14 Year', '14 Year', 84), ('of-2019-spring-13', 'Old Fitzgerald Decanter 2019 Spring 13 Year', '13 Year', 78), ('of-2019-fall-15', 'Old Fitzgerald Decanter 2019 Fall 15 Year', '15 Year', 82), ('of-2020-spring-9', 'Old Fitzgerald Decanter 2020 Spring 9 Year', '9 Year', 72), ('of-2020-fall-14', 'Old Fitzgerald Decanter 2020 Fall 14 Year', '14 Year', 80), ('of-2020-vvs-16', 'Old Fitzgerald Decanter 2020 VVS 16 Year', '16 Year', 85), ('of-2021-spring-8', 'Old Fitzgerald Decanter 2021 Spring 8 Year', '8 Year', 70), ('of-2021-fall-11', 'Old Fitzgerald Decanter 2021 Fall 11 Year', '11 Year', 74), ('of-2022-spring-17', 'Old Fitzgerald Decanter 2022 Spring 17 Year', '17 Year', 84), ('of-2022-fall-19', 'Old Fitzgerald Decanter 2022 Fall 19 Year', '19 Year', 86), ('of-2023-spring-10', 'Old Fitzgerald Decanter 2023 Spring 10 Year', '10 Year', 72), ('of-2023-fall-8', 'Old Fitzgerald Decanter 2023 Fall 8 Year', '8 Year', 70), ('of-2024-spring-10', 'Old Fitzgerald Decanter 2024 Spring 10 Year', '10 Year', 72), ('of-2024-fall-11', 'Old Fitzgerald Decanter 2024 Fall 11 Year', '11 Year', 73), ('of-2024-vvs-13', 'Old Fitzgerald Decanter 2024 VVS 13 Year', '13 Year', 80), ('of-2025-spring-9', 'Old Fitzgerald Decanter 2025 Spring 9 Year', '9 Year', 70), ('of-2025-fall-11', 'Old Fitzgerald Decanter 2025 Fall 11 Year', '11 Year', 72), ('of-2025-vvs-11', 'Old Fitzgerald Decanter 2025 VVS 11 Year', '11 Year', 78), ('of-2026-spring-10', 'Old Fitzgerald Decanter 2026 Spring 10 Year', '10 Year', 72)]:
    r('ofz', _id, _nm, 100, _age, 3, 'annual', None, _sc, 'Bottled-in-bond wheater in the collectible decanter; collectors build the run by season and age.' + (' VVS (Very Very Special) editions are the prized ones.' if 'VVS' in _nm else ''), ['oldfitz bib'])
r('ofz', 'of-7-bib', 'Old Fitzgerald 7 Year Bottled-in-Bond', 100, '7 Year', 2, 'core', 45, 30, 'Everyday Old Fitz in the bonded format; drink it.', [])
r('ofz', 'g-bernheim', 'Bernheim Original Wheat Whiskey', 90, '7 Year', 1, 'core', 40, 15, 'Wheat whiskey (not bourbon); soft and sweet.', ['bernheim'], {'cat': 'wheat-whiskey', 'mash': 'wheat', 'brand': 'Bernheim'})
r('ofz', 'g-bernheim-bp', 'Bernheim Barrel Proof', None, '7 Year', 2, 'limited', 65, 40, 'Batched barrel-proof wheat whiskey; enthusiast favourite.', ['bernheim bp'], {'cat': 'wheat-whiskey', 'mash': 'wheat', 'brand': 'Bernheim'})

fam('park', 'Heaven Hill', 'Parker\'s Heritage', 'bourbon', 'traditional', ['caramel', 'oak', 'vanilla', 'nutty', 'baking-spice'], ['parkers', 'phc', 'heaven hill'])
for _id, _nm, _pf, _sc, _ov in [('parkers-2007', 'Parker\'s Heritage 2007 (#1) Cask Strength', None, 92, {}), ('parkers-2008', 'Parker\'s Heritage 2008 (#2) 27 Year', 96.0, 92, {}), ('parkers-2009', 'Parker\'s Heritage 2009 (#3) Golden Anniversary', 100.0, 90, {}), ('parkers-2010', 'Parker\'s Heritage 2010 (#4) Wheated Bourbon', None, 92, {'mash': 'wheated', 'fl': ['caramel', 'butterscotch', 'oak', 'honey']}), ('parkers-2011', 'Parker\'s Heritage 2011 (#5) Cognac Finish', 100.0, 86, {'fl': ['fruit', 'caramel', 'oak']}), ('parkers-2012', 'Parker\'s Heritage 2012 (#6) Blend of Mashbills', None, 86, {}), ('parkers-2013', 'Parker\'s Heritage 2013 (#7) Promise of Hope', 96.0, 86, {}), ('parkers-2014', 'Parker\'s Heritage 2014 (#8) Original Batch Wheat Whiskey', None, 85, {'cat': 'wheat-whiskey', 'mash': 'wheat'}), ('parkers-2015', 'Parker\'s Heritage 2015 (#9) Malt Whiskey', 108.0, 82, {'cat': 'malt', 'mash': 'malt', 'fl': ['chocolate', 'nutty', 'oak']}), ('parkers-2016', 'Parker\'s Heritage 2016 (#10) 24 Year Bottled-in-Bond Bourbon', 100.0, 90, {}), ('parkers-2017', 'Parker\'s Heritage 2017 (#11) 11 Year Single Barrel', 122.0, 84, {}), ('parkers-2018', 'Parker\'s Heritage 2018 (#12) Orange Curacao Finish', 110.0, 80, {'fl': ['fruit', 'caramel', 'vanilla']}), ('parkers-2019', 'Parker\'s Heritage 2019 (#13) Heavy Char Rye', 105.0, 82, {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'chocolate', 'oak']}), ('parkers-2020', 'Parker\'s Heritage 2020 (#14) Heavy Char Bourbon', 120.0, 82, {}), ('parkers-2021', 'Parker\'s Heritage 2021 (#15) Heavy Char Wheat Whiskey', 122.0, 82, {'cat': 'wheat-whiskey', 'mash': 'wheat'}), ('parkers-2022', 'Parker\'s Heritage 2022 (#16) Double Barreled Blend Bourbon', 132.2, 82, {}), ('parkers-2023', 'Parker\'s Heritage 2023 (#17) Kentucky Straight Rye', 128.8, 82, {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'oak', 'baking-spice']}), ('parkers-2024', 'Parker\'s Heritage 2024 (#18) Heavy Toast Cognac Finish', 107.0, 80, {'fl': ['fruit', 'caramel', 'oak', 'vanilla']}), ('parkers-2025', 'Parker\'s Heritage 2025 (#19) Kentucky Straight American Whiskey', 122.5, 80, {'cat': 'american-whiskey'}), ('parkers-2026', 'Parker\'s Heritage 2026 (#20) 14 Year Kentucky Straight Bourbon', 118.0, 82, {})]:
    r('park', _id, _nm, _pf, None, 4, 'annual', None, _sc, 'Annual charity release honouring Parker Beam; each edition is different, and the early ones are prized.', [], _ov)

fam('pik', 'Heaven Hill', 'Rittenhouse', 'rye', 'rye', ['rye-spice', 'baking-spice', 'caramel', 'herbal'], ['heaven hill'])
r('pik', 'g-rittenhouse', 'Rittenhouse Rye Bottled-in-Bond', 100, None, 1, 'core', 30, 10, 'Bartender favourite rye; no collector value.', ['ritt'])
r('pik', 'g-pikesville', 'Pikesville Rye 6 Year', 110, '6 Year', 2, 'core', 60, 35, 'Rich, well-loved rye; easier to find than it was.', ['pikesville'], {'brand': 'Pikesville', 'fl': ['rye-spice', 'chocolate', 'caramel', 'baking-spice']})
r('pik', 'g-mellow-corn', 'Mellow Corn Bottled-in-Bond', 100, '4 Year', 1, 'core', 15, 5, 'Cheap bonded corn whiskey; a cult mixer.', ['mellow corn'], {'cat': 'corn-whiskey', 'mash': 'corn', 'brand': 'Mellow Corn', 'fl': ['caramel', 'honey', 'vanilla']})

# ---------------- Wild Turkey ----------------
fam('wt', 'Wild Turkey', 'Wild Turkey', 'bourbon', 'traditional', ['caramel', 'vanilla', 'oak', 'baking-spice', 'rye-spice'], ['wt', 'wild turkey', 'turkey'])
r('wt', 'g-wt-101', 'Wild Turkey 101', 101, None, 1, 'core', 25, 8, 'Classic bold everyday bourbon; drink it.', ['101', 'wt101'])
r('wt', 'g-wt-101-12', 'Wild Turkey 101 12 Year', 101, '12 Year', 3, 'limited', 60, 70, 'Long sold only abroad; a cult bottle with strong demand.', ['wt12', '101 12'])
r('wt', 'g-rare-breed', 'Wild Turkey Rare Breed', None, None, 1, 'core', 55, 22, 'Barrel-proof blend of 6, 8 and 12 year; great value, easy to find.', ['rare breed', 'wtrb'])
r('wt', 'g-kentucky-spirit', 'Wild Turkey Kentucky Spirit', 101, None, 2, 'sb', 65, 30, 'Single barrel 101; easy to find, nice drinker.', ['ks', 'kentucky spirit'])
r('wt', 'g-wt-generations', 'Wild Turkey Generations', None, None, 4, 'limited', 300, 88, 'Russell family blend; scarce, display-worthy.', ['generations'])
r('wt', 'g-wt-father-son', 'Wild Turkey Father & Son', None, None, 4, 'limited', 300, 86, 'Jimmy & Eddie Russell limited; prized.', ['father son'])
r('wt', 'g-wt-101-rye', 'Wild Turkey 101 Rye', 101, None, 1, 'core', 30, 10, 'Bold, affordable rye.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'baking-spice', 'caramel']})
r('wt', 'g-longbranch', 'Wild Turkey Longbranch', 86, '8 Year', 1, 'core', 40, 10, 'Oak and mesquite filtered; easy drinker.', ['longbranch'])

fam('rr', 'Wild Turkey', 'Russell\'s Reserve', 'bourbon', 'traditional', ['caramel', 'vanilla', 'oak', 'baking-spice', 'cherry'], ['russells', 'rr', 'wild turkey', 'wt'])
r('rr', 'rr-10', 'Russell\'s Reserve 10 Year', 90, '10 Year', 1, 'core', 40, 20, 'Easy 10-year age statement; drink it.', ['rr10'])
r('rr', 'rr-single-barrel', 'Russell\'s Reserve Single Barrel Bourbon', 110, None, 2, 'sb', 65, 38, 'Store picks (private barrels) are the fun part; good value.', ['rrsb', 'private barrel'])
r('rr', 'rr-13', 'Russell\'s Reserve 13 Year', None, '13 Year', 3, 'annual', 100, 68, 'Annual barrel-proof 13 year; well regarded, allocated.', ['rr13'])
r('rr', 'rr-15', 'Russell\'s Reserve 15 Year', None, '15 Year', 4, 'limited', 250, 82, 'Rare 15 year; strong secondary.', ['rr15'])
for _id, _yr in [('rr-camp-nelson-c-2022', 2022), ('rr-camp-nelson-f-2023', 2023), ('rr-camp-nelson-b-2024', 2024), ('rr-camp-nelson-e-2025', 2025), ('rr-camp-nelson-d-2026', 2026)]:
    r('rr', _id, 'Russell\'s Reserve Single Rickhouse Camp Nelson ' + _id.split('-')[3].upper(), None, None, 4, 'annual', 250, 76, 'Single-rickhouse annual; collectors build the Camp Nelson run.', ['single rickhouse', 'camp nelson'])
r('rr', 'rr-1998', 'Russell\'s Reserve 1998', None, None, 4, 'limited', 250, 90, 'Vintage-dated old Turkey; a modern trophy.', ['rr 1998'])
r('rr', 'rr-2002', 'Russell\'s Reserve 2002', None, None, 4, 'limited', 250, 88, 'Vintage-dated old Turkey; a modern trophy.', ['rr 2002'])
r('rr', 'rr-6-single-barrel-rye', 'Russell\'s Reserve 6 Year / Single Barrel Rye', 104, None, 2, 'core', 45, 30, 'Good rye pours; single barrel picks are worth trying.', ['rr rye'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'baking-spice', 'caramel', 'herbal']})

fam('mk', 'Wild Turkey', 'Master\'s Keep', 'bourbon', 'traditional', ['caramel', 'oak', 'vanilla', 'baking-spice'], ['masters keep', 'mk', 'wild turkey'])
for _id, _nm, _sc, _ov in [('mk-17-2015', 'Master\'s Keep 17 Year (2015)', 80, {}), ('mk-decades', 'Master\'s Keep Decades (2016/17)', 82, {}), ('mk-1894', 'Master\'s Keep 1894 (2017)', 70, {'cat': 'blend'}), ('mk-revival', 'Master\'s Keep Revival (2018)', 74, {'fl': ['fruit', 'caramel', 'oak']}), ('mk-cornerstone', 'Master\'s Keep Cornerstone (2019)', 78, {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'oak', 'baking-spice']}), ('mk-17-bib', 'Master\'s Keep 17 Year Bottled-in-Bond (2020)', 82, {}), ('mk-one', 'Master\'s Keep One (2021)', 74, {}), ('mk-unforgotten', 'Master\'s Keep Unforgotten (2022)', 74, {'cat': 'blend'}), ('mk-voyage', 'Master\'s Keep Voyage (2023)', 72, {}), ('mk-triumph', 'Master\'s Keep Triumph (2024)', 74, {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'oak', 'baking-spice']}), ('mk-beacon', 'Master\'s Keep Beacon (2025)', 74, {})]:
    r('mk', _id, _nm, None, None, 3, 'annual', 175, _sc, 'Wild Turkey\'s annual premium series; collected as a run, older ones gaining.', [], _ov)

# ---------------- Beam ----------------
fam('beam', 'James B. Beam', 'Jim Beam', 'bourbon', 'traditional', ['nutty', 'caramel', 'vanilla', 'oak'], ['beam', 'jim beam'])
r('beam', 'g-jim-beam', 'Jim Beam White Label', 80, None, 1, 'core', 17, 1, 'Mixer. No collector value.', ['white label'])
r('beam', 'g-jim-beam-single-barrel', 'Jim Beam Single Barrel', 108, None, 1, 'sb', 40, 12, 'Decent single barrel; drink it.', [])
r('beam', 'g-ogd-114', 'Old Grand-Dad 114', 114, None, 1, 'core', 35, 18, 'High-rye value bruiser; a cult favourite, not a collectible.', ['ogd', 'ogd114', 'old grand dad'], {'brand': 'Old Grand-Dad', 'mash': 'high-rye', 'fl': ['rye-spice', 'fruit', 'caramel', 'baking-spice']})
r('beam', 'g-ogd-bib', 'Old Grand-Dad Bottled-in-Bond', 100, None, 1, 'core', 25, 10, 'High-rye bonded value pour.', ['ogd bib'], {'brand': 'Old Grand-Dad', 'mash': 'high-rye', 'fl': ['rye-spice', 'fruit', 'caramel']})
r('beam', 'g-basil-hayden', 'Basil Hayden', 80, None, 1, 'core', 45, 5, 'Light, high-rye, easy sipper; no collector value.', ['basil'], {'brand': 'Basil Hayden', 'mash': 'high-rye', 'fl': ['rye-spice', 'honey', 'vanilla']})
r('beam', 'g-bookers', 'Booker\'s (batch)', None, '6-8 Year', 2, 'limited', 100, 50, 'Uncut, unfiltered batches with names; some collect every batch.', ['bookers', 'booker'], {'brand': 'Booker\'s', 'fl': ['nutty', 'caramel', 'oak', 'vanilla', 'tobacco']})
r('beam', 'g-bookers-25th', 'Booker\'s 25th Anniversary', None, '10 Year', 4, 'disc', None, 86, 'One-off anniversary release; prized.', ['bookers 25'], {'brand': 'Booker\'s'})
r('beam', 'g-bookers-30th', 'Booker\'s 30th Anniversary', None, None, 4, 'disc', None, 82, 'Anniversary release; prized by Booker\'s fans.', ['bookers 30'], {'brand': 'Booker\'s'})
r('beam', 'bakers-7', 'Baker\'s 7 Year Single Barrel', 107, '7 Year', 2, 'sb', 60, 35, 'Solid single barrel; drink it.', ['bakers'], {'brand': 'Baker\'s'})
r('beam', 'bakers-13', 'Baker\'s 13 Year Single Barrel', 107, '13 Year', 3, 'limited', 150, 68, 'Older Baker\'s; scarce and well liked.', ['bakers 13'], {'brand': 'Baker\'s'})
r('beam', 'g-little-book-generic', 'Little Book (annual chapter)', None, None, 3, 'annual', 150, 62, 'Freddie Noe\'s annual blended chapter; collected as a run.', ['little book'], {'brand': 'Little Book', 'cat': 'american-whiskey', 'mash': 'blend'})
for _id, _nm, _sc in [('lb-ch1', 'Little Book Chapter 1: The Easy', 80), ('lb-ch2', 'Little Book Chapter 2: Noe Simple Task', 74), ('lb-ch3', 'Little Book Chapter 3: The Road Home', 70), ('lb-ch4', 'Little Book Chapter 4: Lessons Honored', 70), ('lb-ch5', 'Little Book Chapter 5: The Invitation', 66), ('lb-ch6', 'Little Book Chapter 6: To The Finish', 64), ('lb-ch7', 'Little Book Chapter 7: In Retrospect', 64), ('lb-ch8', 'Little Book Chapter 8: Path Not Taken', 62), ('lb-ch9', 'Little Book Chapter 9: None for Granted', 62), ('lb-ch10', 'Little Book Chapter 10: All the Wiser', 62), ('lb-infinite', 'Little Book Infinite series', 55)]:
    r('beam', _id, _nm, None, None, 3, 'annual', 150, _sc, 'Annual blended chapter; the early chapters are the hardest to find.', ['little book'], {'brand': 'Little Book', 'cat': 'american-whiskey', 'mash': 'blend'})
for _id, _nm, _sc in [('hc-colonel-james-b-beam', 'Hardin\'s Creek Colonel James B. Beam', 62), ('hc-jacobs-well', 'Hardin\'s Creek Jacob\'s Well', 62), ('hc-ks-clermont', 'Hardin\'s Creek Kentucky Series: Clermont', 70), ('hc-ks-frankfort', 'Hardin\'s Creek Kentucky Series: Frankfort', 70), ('hc-ks-boston', 'Hardin\'s Creek Kentucky Series: Boston', 70), ('hc-later-jacobs-well', 'Hardin\'s Creek later Jacob\'s Well editions', 60), ('hc-other-named', 'Hardin\'s Creek other named releases', 58)]:
    r('beam', _id, _nm, None, '17 Year' if 'Kentucky Series' in _nm else None, 3, 'limited', None, _sc, 'Beam\'s experimental limited line; the 17 year Kentucky Series is the standout.', ['hardins creek', 'hardin'], {'brand': 'Hardin\'s Creek'})

fam('kc', 'James B. Beam', 'Knob Creek', 'bourbon', 'traditional', ['nutty', 'caramel', 'oak', 'vanilla', 'baking-spice'], ['knob creek', 'kc', 'beam'])
r('kc', 'kc-9', 'Knob Creek 9 Year Small Batch', 100, '9 Year', 1, 'core', 35, 8, 'Shelf staple; drink it.', ['kc9'])
r('kc', 'kc-12', 'Knob Creek 12 Year', 100, '12 Year', 2, 'core', 60, 30, 'Good age statement value; not scarce.', ['kc12'])
r('kc', 'kc-15', 'Knob Creek 15 Year', 100, '15 Year', 3, 'limited', 100, 55, 'Limited annual-ish release; nice step up.', ['kc15'])
r('kc', 'kc-18', 'Knob Creek 18 Year', 100, '18 Year', 3, 'limited', 180, 70, 'Old, limited and well liked.', ['kc18'])
r('kc', 'kc-21', 'Knob Creek 21 Year', 100, '21 Year', 4, 'limited', 200, 78, 'Oldest Knob Creek; scarce.', ['kc21'])
r('kc', 'kc-single-barrel-reserve-9', 'Knob Creek Single Barrel Reserve 9 Year', 120, '9 Year', 1, 'sb', 50, 22, 'Store picks are the draw; easy to find.', ['kcsb', 'kcsbr'])
r('kc', 'kc-single-barrel-select', 'Knob Creek Single Barrel Select', None, None, 2, 'sb', 65, 32, 'Private barrel selections; varies by pick.', [])
r('kc', 'kc-25th-anniversary', 'Knob Creek 25th Anniversary', None, None, 4, 'disc', None, 72, 'One-off anniversary single barrel.', ['kc 25th'])
r('kc', 'kc-bourbon-x-rye', 'Knob Creek Bourbon x Rye', None, None, 2, 'limited', None, 30, 'Blend; novelty more than collectible.', [], {'cat': 'blend', 'mash': 'blend'})
r('kc', 'kc-age-stated-rye', 'Knob Creek age-stated rye', None, None, 2, 'limited', None, 38, 'Age-stated rye releases; modest demand.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'oak', 'baking-spice']})

# ---------------- Four Roses ----------------
fam('fr', 'Four Roses', 'Four Roses', 'bourbon', 'high-rye', ['fruit', 'floral', 'baking-spice', 'rye-spice', 'caramel'], ['four roses', '4r', 'fr'])
r('fr', 'g-four-roses', 'Four Roses Bourbon (Yellow)', 80, None, 1, 'core', 25, 3, 'Everyday mixer; drink it.', ['yellow label'])
r('fr', 'g-four-roses-small-batch', 'Four Roses Small Batch', 90, None, 1, 'core', 35, 8, 'Easy shelf sipper.', ['4rsb'])
r('fr', 'g-four-roses-sbs', 'Four Roses Small Batch Select', 104, None, 1, 'core', 65, 20, 'Strong non-chill-filtered blend; drink it.', ['sbs'])
r('fr', 'g-four-roses-single-barrel', 'Four Roses Single Barrel', 100, None, 1, 'core', 50, 15, 'Shelf single barrel (OBSV recipe).', ['4r sib'], {'fl': ['cherry', 'fruit', 'vanilla', 'baking-spice']})
r('fr', 'g-four-roses-le-smb', 'Four Roses Limited Edition Small Batch', None, None, 4, 'annual', 200, 82, 'Annual LE Small Batch; consistently one of the year\'s best, collected yearly.', ['le small batch', 'lesb', 'lesmb'])
r('fr', 'g-four-roses-le-sib', 'Four Roses Limited Edition Single Barrel', None, None, 4, 'limited', 200, 78, 'Occasional LE single barrel; scarce.', ['le single barrel', 'lesib'])
for _rc, _txt, _fl in [('obsv', 'delicate fruit, creamy vanilla', ['cherry', 'fruit', 'vanilla', 'baking-spice']), ('oesv', 'soft fruit, vanilla', ['fruit', 'vanilla', 'caramel', 'floral']), ('obsk', 'rye spice, full body', ['rye-spice', 'baking-spice', 'caramel', 'oak']), ('oesk', 'baking spice, caramel', ['baking-spice', 'caramel', 'vanilla', 'oak']), ('obso', 'rich fruit, full body', ['fruit', 'cherry', 'rye-spice', 'caramel']), ('oeso', 'rich fruit, vanilla', ['fruit', 'cherry', 'vanilla', 'caramel']), ('obsq', 'floral, spicy', ['floral', 'rye-spice', 'fruit']), ('oesq', 'floral, light', ['floral', 'fruit', 'honey']), ('obsf', 'herbal, mint, full body', ['herbal', 'rye-spice', 'oak']), ('oesf', 'herbal, spice', ['herbal', 'baking-spice', 'fruit'])]:
    r('fr', 'fr-' + _rc, 'Four Roses Single Barrel ' + _rc.upper(), None, None, 2, 'sb', 75, 42, 'Private-selection barrel-strength recipe (' + _txt + '); completing all 10 recipes is a classic collector goal.', [_rc, 'private selection', 'recipe'], {'fl': _fl})
r('fr', 'fr-experimental-001-mizunara', 'Four Roses Experimental Series No. 001 Mizunara', None, None, 4, 'limited', None, 80, 'First of a new experimental series; first editions tend to hold value.', ['mizunara'])

# ---------------- Maker's Mark ----------------
fam('mm', 'Maker\'s Mark', 'Maker\'s Mark', 'bourbon', 'wheated', ['caramel', 'vanilla', 'honey', 'baking-spice'], ['makers', 'mm'])
r('mm', 'mm-maker', 'Maker\'s Mark', 90, None, 1, 'core', 30, 3, 'Classic soft wheater; drink it.', [])
r('mm', 'mm-46', 'Maker\'s 46', 94, None, 1, 'core', 40, 10, 'Stave-finished; sweeter, spicier.', ['46'], {'fl': ['caramel', 'vanilla', 'baking-spice', 'oak']})
r('mm', 'mm-cask-strength', 'Maker\'s Mark Cask Strength', None, None, 1, 'core', 50, 18, 'Bigger Maker\'s; easy to find.', ['mmcs'])
r('mm', 'mm-46-cask-strength', 'Maker\'s 46 Cask Strength', None, None, 2, 'core', 60, 25, 'Cask-strength 46; nice drinker.', [])
r('mm', 'mm-private-selection', 'Maker\'s Mark Private Selection', None, None, 2, 'sb', 80, 40, 'Custom stave-profile store picks; every pick differs.', ['private select'])
for _id, _nm in [('mm-wf-rc6', 'Maker\'s Mark Wood Finishing RC6'), ('mm-wf-se4-pr5', 'Maker\'s Mark Wood Finishing SE4 x PR5'), ('mm-wf-fae-01', 'Maker\'s Mark Wood Finishing FAE-01'), ('mm-wf-fae-02', 'Maker\'s Mark Wood Finishing FAE-02'), ('mm-wf-brt-01', 'Maker\'s Mark Wood Finishing BRT-01'), ('mm-wf-brt-02', 'Maker\'s Mark Wood Finishing BRT-02'), ('mm-wf-bep', 'Maker\'s Mark Wood Finishing BEP')]:
    r('mm', _id, _nm, None, None, 2, 'annual', 60, 55, 'Annual Wood Finishing Series; collected as a run, rarely flipped.', ['wood finishing', 'wfs'])
r('mm', 'mm-heart-2024', 'Maker\'s Mark The Heart Release (2024)', None, None, 2, 'annual', 70, 55, 'Star Hill Farm-era annual; collected as a series.', ['star hill'])
r('mm', 'mm-keepers-2025', 'Maker\'s Mark The Keepers Release (2025)', None, None, 2, 'annual', 70, 55, 'Annual series release.', ['star hill'])
r('mm', 'mm-stewards-2026', 'Maker\'s Mark The Stewards Release (2026)', None, None, 2, 'annual', 70, 55, 'This year\'s annual series release.', ['star hill'])
r('mm', 'mm-cellar-aged', 'Maker\'s Mark Cellar Aged', None, '11-12 Year', 3, 'annual', 150, 72, 'Oldest Maker\'s ever; limited annual, sought by wheated fans.', ['cellar aged'], {'fl': ['caramel', 'oak', 'butterscotch', 'vanilla']})

# ---------------- Michter's ----------------
fam('mi', 'Michter\'s', 'Michter\'s', 'bourbon', 'traditional', ['caramel', 'vanilla', 'butterscotch', 'oak'], ['michters', 'us1', 'us*1'])
r('mi', 'michters-us1-small-batch', 'Michter\'s US*1 Small Batch Bourbon', 91.4, None, 1, 'core', 50, 18, 'Sweet, approachable; drink it.', ['us1 bourbon'])
r('mi', 'michters-us1-toasted', 'Michter\'s US*1 Toasted Barrel Finish Bourbon', 91.4, None, 3, 'annual', 70, 55, 'Seasonal toasted release; dessert-like, sought every year.', ['toasted', 'michters toasted'], {'fl': ['butterscotch', 'caramel', 'chocolate', 'vanilla']})
r('mi', 'michters-us1-barrel-strength', 'Michter\'s US*1 Barrel Strength Bourbon', None, None, 3, 'limited', 90, 55, 'Limited barrel-strength drops; good collector piece.', ['michters bs'])
r('mi', 'michters-10-single-barrel', 'Michter\'s 10 Year Single Barrel Bourbon', 94.4, '10 Year', 3, 'limited', 150, 65, 'Allocated 10 year; reliable secondary demand.', ['michters 10'])
r('mi', 'michters-20', 'Michter\'s 20 Year Bourbon', 114.2, '20 Year', 4, 'limited', 1000, 94, 'Tiny release; a true trophy.', ['michters 20'])
r('mi', 'michters-25', 'Michter\'s 25 Year Bourbon', 116.2, '25 Year', 4, 'limited', 1500, 96, 'Ultra-rare; collected, not opened.', ['michters 25'])
r('mi', 'michters-celebration', 'Michter\'s Celebration Sour Mash', None, None, 4, 'limited', 1500, 96, 'Very small-batch prestige release; a display trophy.', ['celebration'], {'cat': 'blend'})
r('mi', 'michters-10-25-rye', 'Michter\'s 10 Year / 25 Year Rye', None, None, 4, 'limited', None, 82, '10 year rye is allocated; the 25 is a grail.', ['michters rye 10'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'oak', 'caramel', 'herbal']})
r('mi', 'michters-barrel-strength-toasted-rye', 'Michter\'s Barrel Strength / Toasted Rye', None, None, 3, 'limited', None, 60, 'Limited rye releases; nice collector pickups.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'caramel', 'baking-spice']})
r('mi', 'g-michters-us1-rye', 'Michter\'s US*1 Single Barrel Rye', 84.8, None, 1, 'core', 50, 15, 'Easy rye; drink it.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'caramel', 'baking-spice']})
r('mi', 'bombergers-declaration', 'Bomberger\'s Declaration / PFG', None, None, 3, 'annual', 110, 60, 'Pennsylvania-heritage annual; under-the-radar collectible.', ['bombergers'], {'brand': 'Bomberger\'s'})
r('mi', 'shenks-homestead', 'Shenk\'s Homestead', None, None, 3, 'annual', 110, 55, 'Sour mash annual; companion to Bomberger\'s.', ['shenks'], {'cat': 'american-whiskey', 'brand': 'Shenk\'s'})

# ---------------- Brown-Forman ----------------
fam('ofo', 'Old Forester', 'Old Forester', 'bourbon', 'high-rye', ['fruit', 'caramel', 'baking-spice', 'chocolate', 'vanilla'], ['old forester', 'of', 'brown forman'])
r('ofo', 'g-old-forester-86', 'Old Forester 86', 86, None, 1, 'core', 25, 2, 'Mixer.', [])
r('ofo', 'g-old-forester-100', 'Old Forester 100 Signature', 100, None, 1, 'core', 30, 5, 'Good-value pour.', ['signature'])
r('ofo', 'g-old-forester-sbbp', 'Old Forester Single Barrel Barrel Strength', None, None, 2, 'sb', 80, 35, 'Big single barrel; store picks are good.', ['ofsbbp'])
r('ofo', 'of-1870', 'Old Forester 1870 Original Batch', 90, None, 1, 'core', 50, 10, 'Whiskey Row series entry.', ['whiskey row'])
r('ofo', 'of-1897', 'Old Forester 1897 Bottled-in-Bond', 100, None, 1, 'core', 55, 12, 'Whiskey Row bonded.', ['whiskey row'])
r('ofo', 'of-1910', 'Old Forester 1910 Old Fine Whisky', 93, None, 1, 'core', 55, 15, 'Double-barreled, dessert-like.', ['whiskey row'], {'fl': ['chocolate', 'caramel', 'vanilla', 'butterscotch']})
r('ofo', 'of-1920', 'Old Forester 1920 Prohibition Style', 115, None, 1, 'core', 60, 18, 'Rich, high-proof favourite; easy to find.', ['whiskey row'], {'fl': ['chocolate', 'cherry', 'caramel', 'baking-spice']})
r('ofo', 'of-1924', 'Old Forester 1924 10 Year', 100, '10 Year', 2, 'core', 100, 50, 'Newest Whiskey Row, 10 years; modest demand.', ['whiskey row'])
r('ofo', 'of-presidents-choice', 'Old Forester President\'s Choice', None, None, 3, 'sb', 150, 62, 'Master taster\'s single barrel; distillery-centric.', [])
r('ofo', 'of-king-ranch-statesman', 'Old Forester King Ranch / Statesman', None, None, 3, 'limited', None, 60, 'Licensed tie-in releases; niche collectible.', ['king ranch', 'statesman'])
r('ofo', 'of-tribute-2026', 'Old Forester Tribute 2026', 115, '12 Year', 3, 'limited', None, 72, 'Limited tribute release; likely to be sought.', ['tribute'])
for _y, _sc in [(2022, 86), (2023, 86), (2024, 86), (2025, 86), (2026, 86)]:
    r('ofo', 'of-birthday-%d' % _y, 'Old Forester Birthday Bourbon %d' % _y, None, None, 4, 'annual', 150, _sc, 'Annual vintage release since 2002; every year is collected and older vintages climb.', ['obb', 'ofbb', 'birthday bourbon'])
for _id, _nm in [('of-117-high-angels-share', 'Old Forester 117 Series High Angels\' Share'), ('of-117-warehouse-k', 'Old Forester 117 Series Warehouse K'), ('of-117-1910-extra-old', 'Old Forester 117 Series 1910 Extra Old'), ('of-117-whiskey-row-fire', 'Old Forester 117 Series Whiskey Row Fire'), ('of-117-1910-extra-extra-old', 'Old Forester 117 Series 1910 Extra Extra Old')]:
    r('ofo', _id, _nm, None, None, 3, 'limited', 100, 58, 'Distillery-focused 117 Series; collected as a run.', ['117 series'])
r('ofo', 'g-king-of-kentucky', 'King of Kentucky', None, '14-18 Year', 4, 'annual', 250, 93, 'Brown-Forman\'s tiny annual single barrel; one of the hardest bottles to find.', ['kok', 'king of kentucky'], {'brand': 'King of Kentucky'})
r('ofo', 'g-coopers-craft', 'Coopers\' Craft', 82.2, None, 1, 'core', 30, 3, 'Mixer.', ['coopers craft'], {'brand': 'Coopers\' Craft'})

fam('wr', 'Brown-Forman', 'Woodford Reserve', 'bourbon', 'high-rye', ['chocolate', 'caramel', 'fruit', 'baking-spice', 'vanilla'], ['woodford', 'wr', 'brown forman'])
r('wr', 'g-woodford', 'Woodford Reserve', 90.4, None, 1, 'core', 40, 5, 'Popular everyday pour.', [])
r('wr', 'g-woodford-double-oaked', 'Woodford Reserve Double Oaked', 90.4, None, 1, 'core', 60, 15, 'Sweet, dessert-like double-barreled pour.', ['double oaked', 'wrdo'], {'fl': ['chocolate', 'caramel', 'vanilla', 'butterscotch', 'oak']})
r('wr', 'g-woodford-double-double', 'Woodford Reserve Double Double Oaked', 90.4, None, 3, 'annual', 70, 55, 'Distillery-centric yearly release; dessert in a glass.', ['ddo', 'double double'], {'fl': ['chocolate', 'caramel', 'butterscotch', 'oak']})
r('wr', 'g-woodford-baccarat', 'Woodford Reserve Baccarat Edition', 90.4, None, 3, 'limited', 1500, 70, 'Crystal-decanter luxury bottle; collected for display.', ['baccarat'])
r('wr', 'g-woodford-rye', 'Woodford Reserve Rye', 90, None, 1, 'core', 40, 5, 'Easy rye.', [], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'fruit', 'baking-spice']})
for _id, _nm in [('wd-four-grain-sonoma', 'Woodford Reserve Master\'s Collection Four Grain / Sonoma-Cutrer Finish'), ('wd-maple-wood', 'Woodford Reserve Master\'s Collection Maple Wood Finish'), ('wd-seasoned-oak', 'Woodford Reserve Master\'s Collection Seasoned Oak Finish'), ('wd-classic-malt', 'Woodford Reserve Master\'s Collection Classic Malt / Straight Malt'), ('wd-brandy-cask', 'Woodford Reserve Master\'s Collection American Brandy Cask Finish'), ('wd-five-malt', 'Woodford Reserve Master\'s Collection Five-Malt Stouted Mash'), ('wd-historic-barrel-entry', 'Woodford Reserve Master\'s Collection Historic Barrel Entry'), ('wd-madeira-2024', 'Woodford Reserve Master\'s Collection Madeira Cask Finish (2024)'), ('wd-sweet-oak-2025', 'Woodford Reserve Master\'s Collection Sweet Oak Bourbon (2025)'), ('wd-super-seasoned-oak-2026', 'Woodford Reserve Master\'s Collection Super Seasoned Oak (2026)')]:
    _ov = {'cat': 'malt', 'mash': 'malt', 'fl': ['chocolate', 'nutty', 'oak']} if 'Malt' in _nm else {}
    r('wr', _id, _nm, 90.4, None, 2, 'annual', 130, 52, 'Annual 375ml experimental release; collected as a run, rarely flipped.', ['masters collection'], _ov)
r('wr', 'wd-batch-proof', 'Woodford Reserve Batch Proof (subseries)', None, None, 3, 'annual', 140, 58, 'Barrel-proof Woodford; well regarded.', ['batch proof'])

fam('jd', 'Jack Daniel\'s', 'Jack Daniel\'s', 'american-whiskey', 'traditional', ['caramel', 'vanilla', 'fruit', 'oak'], ['jd', 'jack', 'tennessee'])
r('jd', 'g-jd-old-no7', 'Jack Daniel\'s Old No. 7', 80, None, 1, 'core', 30, 3, 'Mixer.', ['old no 7', 'black label'])
r('jd', 'g-jd-bonded', 'Jack Daniel\'s Bonded', 100, None, 1, 'core', 35, 12, 'Good bonded Tennessee whiskey.', [])
r('jd', 'g-jd-sbbp', 'Jack Daniel\'s Single Barrel Barrel Proof', None, None, 2, 'sb', 70, 35, 'Big banana-caramel single barrel; store picks are good.', ['jdsbbp'])
r('jd', 'g-jd-10', 'Jack Daniel\'s 10 Year', 97, '10 Year', 3, 'limited', 70, 45, 'Returned age statement; limited.', ['jd10'])
r('jd', 'g-jd-12', 'Jack Daniel\'s 12 Year', 107, '12 Year', 3, 'limited', 80, 58, 'Limited batches; collectors chase each batch.', ['jd12'])
r('jd', 'g-jd-14', 'Jack Daniel\'s 14 Year', 126.3, '14 Year', 4, 'limited', 150, 70, 'Oldest JD in decades; scarce.', ['jd14'])
r('jd', 'g-jd-coy-hill', 'Jack Daniel\'s Coy Hill High Proof', None, None, 4, 'limited', None, 84, 'Very high-proof single-barrel from Coy Hill; distillery rarity.', ['coy hill'])
r('jd', 'g-jd-sinatra', 'Jack Daniel\'s Sinatra Select', 90, None, 2, 'core', 180, 30, 'Gift-box bottle; low collector interest.', ['sinatra'])

# ---------------- Willett / KBD ----------------
fam('wil', 'Willett', 'Willett', 'bourbon', 'high-rye', ['caramel', 'oak', 'baking-spice', 'fruit'], ['willett', 'kbd'])
r('wil', 'g-willett-pot-still', 'Willett Pot Still Reserve', 94, None, 1, 'core', 50, 15, 'The pot-still bottle is the attraction; drink it.', ['pot still'], {'fl': ['honey', 'fruit', 'floral', 'caramel']})
r('wil', 'g-willett-family-estate-bourbon', 'Willett Family Estate Single Barrel Bourbon', None, None, 4, 'sb', None, 84, '"Purple top". Small, often distillery-only; older ones are grails.', ['wfe', 'purple top'])
r('wil', 'g-willett-4-rye', 'Willett Family Estate 4 Year Rye', None, '4 Year', 2, 'sb', 70, 45, 'Barrel-proof small-batch rye; widely liked.', ['willett rye', 'wfe rye'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'herbal', 'fruit', 'baking-spice']})
r('wil', 'g-noahs-mill', 'Noah\'s Mill', 114.3, None, 2, 'core', 60, 30, 'Big, rich small batch; under-the-radar.', ['noahs mill'], {'brand': 'Noah\'s Mill'})
r('wil', 'g-rowans-creek', 'Rowan\'s Creek', 100.1, None, 1, 'core', 45, 15, 'Easy sipper.', ['rowans creek'], {'brand': 'Rowan\'s Creek'})

# ---------------- Bardstown Bourbon Co ----------------
fam('bbc', 'Bardstown Bourbon Company', 'Bardstown Bourbon Co.', 'bourbon', 'blend', ['caramel', 'fruit', 'chocolate', 'oak', 'baking-spice'], ['bardstown', 'bbc'])
r('bbc', 'bb-discovery', 'Bardstown Discovery Series (numbered)', None, None, 3, 'limited', 130, 58, 'Numbered blends; fans collect the run.', ['discovery'])
r('bbc', 'bb-fusion', 'Bardstown Fusion Series (numbered)', None, None, 2, 'limited', 60, 35, 'Young own-distillate blends; drink them.', ['fusion'])
r('bbc', 'bb-collaborative', 'Bardstown Collaborative Series', None, None, 3, 'limited', 130, 55, 'Wine/spirit partner finishes; small runs.', ['collaborative'], {'fl': ['fruit', 'chocolate', 'caramel']})
r('bbc', 'bb-distillery-reserve', 'Bardstown Distillery Reserve', None, None, 3, 'limited', None, 50, 'Distillery-only release.', [])
r('bbc', 'bb-origin-bourbon', 'Bardstown Origin Series Bourbon', 96, None, 1, 'core', 45, 15, 'Own-distillate core line.', ['origin'], {'mash': 'traditional'})
r('bbc', 'bb-origin-bib', 'Bardstown Origin Bottled-in-Bond', 100, None, 1, 'core', 55, 18, 'Own-distillate bonded.', ['origin'], {'mash': 'traditional'})
r('bbc', 'bb-origin-high-wheat', 'Bardstown Origin High Wheat', None, None, 2, 'core', 55, 22, 'Own-distillate wheater.', ['origin'], {'mash': 'wheated', 'fl': ['caramel', 'honey', 'vanilla']})
r('bbc', 'bb-origin-rye', 'Bardstown Origin Rye', None, None, 2, 'core', 55, 18, 'Own-distillate rye.', ['origin'], {'cat': 'rye', 'mash': 'rye', 'fl': ['rye-spice', 'herbal', 'baking-spice']})

# ---------------- Angel's Envy ----------------
fam('ae', 'Angel\'s Envy', 'Angel\'s Envy', 'bourbon', 'traditional', ['fruit', 'vanilla', 'caramel', 'chocolate'], ['angels envy', 'ae'])
r('ae', 'ae-port', 'Angel\'s Envy Port Wine Barrel Finish Bourbon', 86.6, None, 1, 'core', 55, 8, 'Port-finished, approachable; drink it.', ['port'])
for _y in (2022, 2023, 2024, 2025, 2026):
    r('ae', 'ae-cs-%d' % _y, 'Angel\'s Envy Cask Strength Bourbon %d' % _y, None, None, 3, 'annual', 250, 66, 'Annual cask-strength port finish; collected yearly.', ['aecs', 'cask strength'])
r('ae', 'ae-rum-rye', 'Angel\'s Envy Rye Finished in Rum Casks', 100, None, 2, 'core', 90, 30, 'Rum-finished rye; sweet.', [], {'cat': 'rye', 'mash': 'rye'})
r('ae', 'ae-cs-rye', 'Angel\'s Envy Cask Strength Rye', None, None, 3, 'limited', None, 60, 'Limited cask-strength rye.', [], {'cat': 'rye', 'mash': 'rye'})
for _id, _nm in [('ae-cellar-oloroso', 'Angel\'s Envy Cellar Collection: Oloroso Sherry'), ('ae-cellar-tawny', 'Angel\'s Envy Cellar Collection: Tawny Port'), ('ae-cellar-madeira', 'Angel\'s Envy Cellar Collection: Madeira'), ('ae-cellar-ice-cider', 'Angel\'s Envy Cellar Collection: Ice Cider Rye'), ('ae-other-cellar', 'Angel\'s Envy other Cellar / special editions')]:
    r('ae', _id, _nm, None, None, 3, 'limited', None, 55, 'Small Cellar Collection finish; distillery-centric.', ['cellar collection'])

# ---------------- Other notable producers ----------------
fam('misc', '', '', 'bourbon', 'traditional', ['caramel', 'vanilla', 'oak'])
def m(id, name, brand, producer, proof, age, av, rel, msrp, sc, take, al, mash='traditional', fl=None, cat='bourbon'):
    r('misc', id, name, proof, age, av, rel, msrp, sc, take, al, {'brand': brand, 'producer': producer, 'mash': mash, 'fl': fl or ['caramel', 'vanilla', 'oak'], 'cat': cat})
m('g-wilderness-trail-sb', 'Wilderness Trail Single Barrel Bottled-in-Bond', 'Wilderness Trail', 'Wilderness Trail', 100, None, 2, 'sb', 60, 30, 'Sweet-mash craft bonded; wheated and high-rye versions.', ['wilderness trail'], fl=['caramel', 'honey', 'vanilla', 'baking-spice'])
m('g-new-riff-bib', 'New Riff Bottled-in-Bond Bourbon', 'New Riff', 'New Riff', 100, None, 1, 'core', 45, 18, 'Respected Northern Kentucky craft bonded.', ['new riff'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-new-riff-sb', 'New Riff Single Barrel', 'New Riff', 'New Riff', None, None, 2, 'sb', 60, 30, 'Barrel-proof single barrels; good picks.', ['new riff'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-old-carter', 'Old Carter Straight Bourbon (batch)', 'Old Carter', 'Old Carter', None, None, 3, 'limited', 150, 70, 'Tiny-batch sourced barrel-proof; cult following.', ['old carter'], fl=['caramel', 'oak', 'cherry', 'baking-spice'])
m('g-kentucky-owl', 'Kentucky Owl', 'Kentucky Owl', 'Kentucky Owl', None, None, 2, 'limited', 150, 45, 'Batched sourced blends; older batches are the collectibles.', ['kentucky owl'])
m('g-stellum-black', 'Stellum Black', 'Stellum', 'Starlight Distillery / Stellum', None, None, 3, 'annual', 90, 50, 'Annual barrel-proof blend; well reviewed.', ['stellum'])
m('g-penelope', 'Penelope Barrel Strength', 'Penelope', 'Penelope', None, None, 1, 'core', 60, 18, 'Four-grain sourced; easy to find.', ['penelope'], mash='four-grain', fl=['caramel', 'fruit', 'vanilla'])
m('g-remus-repeal', 'Remus Repeal Reserve', 'Remus', 'Ross & Squibb (MGP)', None, None, 2, 'annual', 90, 50, 'Annual MGP blend; nicely priced collectible series.', ['remus', 'rrr'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel', 'baking-spice'])
m('g-george-remus', 'George Remus Straight Bourbon', 'Remus', 'Ross & Squibb (MGP)', 94, None, 1, 'core', 45, 10, 'High-rye MGP value pour.', ['remus'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-barrell-bourbon', 'Barrell Bourbon (batch)', 'Barrell', 'Barrell Craft Spirits', None, None, 2, 'limited', 90, 40, 'Numbered sourced blends; some fans collect batches.', ['barrell'], mash='blend', fl=['fruit', 'caramel', 'baking-spice', 'oak'])
m('g-barrell-seagrass', 'Barrell Seagrass Rye', 'Barrell', 'Barrell Craft Spirits', None, None, 1, 'core', 90, 30, 'Finished rye; bright and fruity.', ['seagrass'], mash='rye', fl=['fruit', 'herbal', 'rye-spice'], cat='rye')
m('g-barrell-dovetail', 'Barrell Dovetail', 'Barrell', 'Barrell Craft Spirits', None, None, 1, 'core', 90, 30, 'Rum, port and Cabernet finished.', ['dovetail'], mash='blend', fl=['fruit', 'chocolate', 'caramel'], cat='american-whiskey')
m('g-barrell-vantage', 'Barrell Vantage', 'Barrell', 'Barrell Craft Spirits', None, None, 1, 'core', 90, 30, 'Toasted oak finished blend.', ['vantage'], mash='blend', fl=['caramel', 'vanilla', 'baking-spice', 'oak'])
m('g-smooth-ambler', 'Smooth Ambler Old Scout', 'Smooth Ambler', 'Smooth Ambler', 99, None, 1, 'core', 40, 15, 'Sourced high-rye; store picks are popular.', ['old scout'], mash='high-rye', fl=['rye-spice', 'caramel'])
m('g-jeffersons-ocean', 'Jefferson\'s Ocean Aged at Sea', 'Jefferson\'s', 'Jefferson\'s', 90, None, 1, 'core', 90, 20, 'Story bottle; voyage numbers are mildly collected.', ['ocean'], fl=['caramel', 'fruit', 'vanilla'])
m('g-blood-oath', 'Blood Oath (Pact)', 'Blood Oath', 'Lux Row', 98.6, None, 2, 'annual', 100, 50, 'Annual numbered "Pact"; collected as a run.', ['blood oath', 'pact'], fl=['fruit', 'caramel', 'oak'])
m('g-rebel-10-sb', 'Rebel 10 Year Single Barrel', 'Rebel', 'Lux Row', 100, '10 Year', 2, 'sb', 60, 35, 'Wheated 10 year single barrel; good value.', ['rebel 10'], mash='wheated', fl=['caramel', 'honey', 'vanilla'])
m('g-rebel-100', 'Rebel 100', 'Rebel', 'Lux Row', 100, None, 1, 'core', 22, 3, 'Cheap wheater.', ['rebel'], mash='wheated', fl=['caramel', 'honey', 'vanilla'])
m('g-ezra-brooks-99', 'Ezra Brooks 99', 'Ezra Brooks', 'Lux Row', 99, None, 1, 'core', 25, 5, 'Value pour.', ['ezra'])
m('g-old-ezra-7-bp', 'Old Ezra 7 Year Barrel Strength', 'Ezra Brooks', 'Lux Row', 117, '7 Year', 1, 'core', 40, 12, 'Big-proof value.', ['old ezra'])
m('g-yellowstone-le', 'Yellowstone Limited Edition', 'Yellowstone', 'Limestone Branch', 101, None, 2, 'annual', 100, 45, 'Annual finished release; modest following.', ['yellowstone'], fl=['caramel', 'fruit', 'oak'])
m('g-peerless-sb', 'Kentucky Peerless Single Barrel Bourbon', 'Peerless', 'Kentucky Peerless', None, None, 2, 'sb', 90, 40, 'Barrel-proof craft; fans love the picks.', ['peerless'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-rabbit-hole-cavehill', 'Rabbit Hole Cavehill', 'Rabbit Hole', 'Rabbit Hole', 95, None, 1, 'core', 60, 12, 'Four-grain Louisville craft.', ['rabbit hole'], mash='four-grain', fl=['fruit', 'honey', 'baking-spice'])
m('g-frey-ranch', 'Frey Ranch Straight Bourbon', 'Frey Ranch', 'Frey Ranch', 100, None, 1, 'core', 50, 20, 'Grain-to-glass Nevada four-grain; respected.', ['frey'], mash='four-grain', fl=['caramel', 'fruit', 'baking-spice'])
m('g-garrison-sb', 'Garrison Brothers Small Batch', 'Garrison Brothers', 'Garrison Brothers', 94, None, 1, 'core', 80, 20, 'Texas heat-aged; bold oak and caramel.', ['garrison'], fl=['caramel', 'oak', 'vanilla', 'chocolate'])
m('g-garrison-cowboy', 'Garrison Brothers Cowboy Bourbon', 'Garrison Brothers', 'Garrison Brothers', None, None, 4, 'annual', 250, 80, 'Uncut annual; Texas\'s most collectible bourbon.', ['cowboy bourbon'], fl=['caramel', 'oak', 'chocolate', 'cherry'])
m('g-garrison-balmorhea', 'Garrison Brothers Balmorhea', 'Garrison Brothers', 'Garrison Brothers', 115, None, 3, 'annual', 130, 62, 'Double-barreled annual; sought.', ['balmorhea'], fl=['chocolate', 'caramel', 'oak'])
m('g-uncle-nearest-1856', 'Uncle Nearest 1856', 'Uncle Nearest', 'Uncle Nearest', 100, None, 1, 'core', 60, 10, 'Tennessee whiskey; drink it.', ['uncle nearest'], cat='american-whiskey')
m('g-bulleit', 'Bulleit Bourbon', 'Bulleit', 'Diageo', 90, None, 1, 'core', 30, 2, 'Mixer.', ['bulleit'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-bulleit-bp', 'Bulleit Barrel Strength', 'Bulleit', 'Diageo', None, None, 1, 'core', 50, 12, 'Easy to find; drink it.', ['bulleit bp'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])
m('g-blue-run', 'Blue Run Reflection', 'Blue Run', 'Blue Run', None, None, 2, 'limited', 90, 40, 'Sourced premium blends in a striking bottle.', ['blue run'])
m('g-joseph-magnus', 'Joseph Magnus Bourbon', 'Joseph Magnus', 'Jos. A. Magnus & Co.', 100, None, 2, 'core', 90, 35, 'Triple-finished sourced; Cigar Blend is the rarer sibling.', ['magnus'], fl=['fruit', 'caramel', 'chocolate'])
m('g-whistlepig-10', 'WhistlePig 10 Year Rye', 'WhistlePig', 'WhistlePig', 100, '10 Year', 1, 'core', 80, 20, 'Popular rye; drink it.', ['whistlepig', 'wp10'], mash='rye', fl=['rye-spice', 'herbal', 'caramel'], cat='rye')
m('g-whistlepig-15', 'WhistlePig 15 Year Rye', 'WhistlePig', 'WhistlePig', 92, '15 Year', 3, 'limited', 250, 55, 'Older rye; nice gift-tier collectible.', ['wp15'], mash='rye', fl=['rye-spice', 'oak', 'herbal'], cat='rye')
m('g-whistlepig-boss-hog', 'WhistlePig The Boss Hog', 'WhistlePig', 'WhistlePig', None, None, 4, 'annual', 600, 80, 'Annual themed edition; each one is a collector piece.', ['boss hog'], mash='rye', fl=['rye-spice', 'oak', 'fruit'], cat='rye')
m('g-high-west-rendezvous', 'High West Rendezvous Rye', 'High West', 'High West', 92, None, 1, 'core', 70, 12, 'Blended rye; drink it.', ['high west'], mash='rye', fl=['rye-spice', 'herbal', 'fruit'], cat='rye')
m('g-high-west-midwinter', 'High West A Midwinter Night\'s Dram', 'High West', 'High West', 98.6, None, 2, 'annual', 100, 45, 'Annual port-finished rye; "Acts" are collected.', ['midwinter', 'mwnd'], mash='rye', fl=['fruit', 'rye-spice', 'chocolate'], cat='rye')
m('g-sagamore-cs', 'Sagamore Spirit Cask Strength Rye', 'Sagamore Spirit', 'Sagamore Spirit', None, None, 1, 'core', 70, 15, 'Maryland rye; drink it.', ['sagamore'], mash='rye', fl=['rye-spice', 'fruit', 'caramel'], cat='rye')
m('g-old-elk', 'Old Elk Bourbon', 'Old Elk', 'Old Elk', 88, None, 1, 'core', 50, 8, 'Slow-cut Colorado; drink it.', ['old elk'])
m('g-wyoming-whiskey', 'Wyoming Whiskey Small Batch', 'Wyoming Whiskey', 'Wyoming Whiskey', 88, None, 1, 'core', 40, 8, 'Wheated Wyoming; drink it.', ['wyoming'], mash='wheated', fl=['caramel', 'honey', 'vanilla'])
m('g-balcones-baby-blue', 'Balcones Baby Blue', 'Balcones', 'Balcones', 92, None, 1, 'core', 40, 10, 'Blue-corn Texas whisky.', ['balcones'], mash='corn', fl=['honey', 'caramel', 'vanilla'], cat='corn-whiskey')
m('g-still-austin-cs', 'Still Austin Cask Strength Bourbon', 'Still Austin', 'Still Austin', None, None, 2, 'limited', 70, 30, 'Grain-to-glass Texas; well reviewed.', ['still austin'], fl=['caramel', 'oak', 'chocolate'])
m('g-belle-meade-cs', 'Belle Meade Cask Strength Reserve', 'Belle Meade', 'Nelson\'s Green Brier', None, None, 2, 'limited', 80, 30, 'Sourced cask strength; nice drinker.', ['belle meade'], mash='high-rye', fl=['rye-spice', 'fruit', 'caramel'])

if __name__ == '__main__':
    n = sum(len(f['rows']) for f in F.values())
    print(n, 'rows')
