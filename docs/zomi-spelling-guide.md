# Zomi (Tedim) spelling and style guide

Distilled from the curated CC0 Zomi snapshot by `script/zomi-spell.ts`.
This is a **descriptive** reference: it records how this corpus spells and words
things and normalizes only unambiguous orthography. It is not a dictionary, a
prescriptive standard, or a grammar textbook. Before a "masterpiece" is
published, a native speaker or dialect editor should review the variant tables
and the choices below.

## Current snapshot

- Prose records analyzed: 2,055,387
- Translation records: 499,922
- Conversational records: 517
- Tokens: 31,689,827
- Vocabulary (surface forms): 589,494
- Average record: 80.7 characters / 15.4 tokens

## What this is, and what it is not

Is:

- a deterministic formatter for unambiguous spelling/formatting noise in the corpus;
- a variant-review list generated from observed frequencies;
- a distilled orthography/style note with counts and caveats.

Is not:

- an autocorrector: it does not choose a spelling for a word and never rewrites a lexical form;
- a dialect standard: the corpus contains more than one orthographic habit and a lot of non-Zomi material;
- a grammar description: it has parallel translations but no morphological annotations or treebank.

## Run it

Curate first, then format or regenerate the guide:

```sh
npm run zomi:curate -- --input /path/to/zomi-dataset --out data/zomi-curated
npm run zomi:spell
npm run zomi:spell:check
```

Or directly:

```sh
node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md
node script/zomi-spell.ts guide --input data/zomi-curated --out docs/zomi-spelling-guide.md --check
node script/zomi-spell.ts analyze --input data/zomi-curated --out data/zomi-spell
node script/zomi-spell.ts format --input corpus.txt --output corpus.fmt.txt
node script/zomi-spell.ts format --input corpus.jsonl --output corpus.fmt.jsonl
```

`zomi:spell` defaults to `data/zomi-curated` and
`docs/zomi-spelling-guide.md`. `format` reads stdin and writes stdout when
no output path is given; auto-detects JSONL when the first non-space character
is a JSON object.

## What the formatter changes

1. Normalizes to NFC and repairs the observed mojibake: `â€™` to an apostrophe,
   `â€œ`/`â€` + U+009D to double quotes, `â€˜` to a single quote, and the
   `Â'`/`Â“` variants to ASCII apostrophes/quotes.
2. Removes invisible/control characters: soft hyphen, zero-width and bidi
   controls, BOM, variation selectors, and remaining C0/C1 controls.
3. Canonicalizes apostrophes/quotes (`' ' ‛ ʼ` → `'`,
   `“ ” „ ‟ « »` → `"`), dashes/minus/hyphens (`– — − ‐ ‑ ‒ ―` → `-`),
   and `…` → `...`.
4. Removes spaces before `.,!?;:` and collapses whitespace, trimming the ends.
5. Leaves URLs untouched during the punctuation/whitespace pass.

It does not:

- change word forms, capitalization, or lexical choices;
- fold or remove diacritics; circumflex is genuine in Zomi (`kâng`, `dâl`);
- translate, filter by language, or drop records;
- rewrite URLs.

A prescriptive standard should be a separate, reviewed mapping with a diff and
tests. Do not bake it into this formatter.

## Observed orthography

### What the corpus contains

Issue counts over prose records (a record can have more than one issue, so the
rows sum to more than the record count):

| issue | records | share |
| --- | --- | --- |
| curly quotes | 83,686 | 4.1% |
| space before punctuation | 21,048 | 1.0% |
| braces/code | 17,383 | 0.8% |
| mojibake | 1,529 | 0.1% |
| URLs | 328 | 0.0% |
| bidi/zero-width | 227 | 0.0% |

Script counts over prose records (a record can appear in more than one row):

| script or mark | records | share |
| --- | --- | --- |
| latin-diacritics | 12,375 | 0.6% |
| myanmar | 789 | 0.0% |
| cyrillic | 282 | 0.0% |
| arabic | 185 | 0.0% |
| cjk | 170 | 0.0% |
| armenian | 107 | 0.0% |
| hangul | 97 | 0.0% |
| cyrillic-ext | 53 | 0.0% |
| hebrew | 48 | 0.0% |
| kana | 18 | 0.0% |
| devanagari | 6 | 0.0% |

Most frequent non-ASCII characters in the raw prose:

| character | codepoint | count |
| --- | --- | --- |
| “ | U+201C | 82,873 |
| ” | U+201D | 53,387 |
| – | U+2013 | 16,532 |
| ʼ | U+02BC | 16,260 |
| ‘ | U+2018 | 14,363 |
| â | U+00E2 | 5,950 |
| · | U+00B7 | 3,584 |
| — | U+2014 | 2,724 |
| » | U+00BB | 2,346 |
| ß | U+00DF | 1,842 |
| € | U+20AC | 1,777 |
| • | U+2022 | 1,712 |
| ü | U+00FC | 1,529 |
| ™ | U+2122 | 1,460 |
| ် | U+103A | 1,164 |
| ä | U+00E4 | 1,060 |
| ⦁ | U+2981 | 1,035 |
| ṭ | U+1E6D | 1,000 |
| း | U+1038 | 976 |
| ö | U+00F6 | 959 |
| → | U+2192 | 826 |
| ာ | U+102C | 743 |
| က | U+1000 | 684 |
| î | U+00EE | 666 |
| ေ | U+1031 | 666 |
| မ | U+1019 | 648 |
| င | U+1004 | 630 |
| é | U+00E9 | 594 |
| ု | U+102F | 558 |
| á | U+00E1 | 520 |
| န | U+1014 | 484 |
| ္ | U+1039 | 479 |
| တ | U+1010 | 475 |
| ပ | U+1015 | 475 |
| ိ | U+102D | 442 |
| သ | U+101E | 423 |
| ရ | U+101B | 421 |
| × | U+00D7 | 408 |
| စ | U+1005 | 399 |
| í | U+00ED | 394 |

Interpretation:

- Core Zomi prose here is mostly ASCII Latin. The apostrophe appears in
  several styles (`'`, `’`, `‘`, `ʼ`, and the mojibake `Â'`); the formatter
  maps the observed variants to ASCII `'`.
- Circumflex is genuine, not only noise: `kâng`, `dâl`, and similar forms
  occur. The formatter preserves diacritics.
- The corpus also contains dictionary entries, linguistic notes, Burmese, and
  other languages. The formatter reports those records; it does not silently
  delete them. Decide treatment in review, not in the formatter.

## Variant review

Method: tokenize normalized prose, group surfaces that share a
case-folded/ASCII-folded key, and report groups where every form occurs at
least the minimum count (default 10). "Orthographic" groups are not pure case
differences; "case" groups differ only by case. The formatter never rewrites
these groups.

| key | forms (form × count) | total | example |
| --- | --- | --- | --- |
| `hoih` | hoih × 56,725, Hoih × 1,532, HOIH × 103, hoíh × 10 | 58,370 | Tehran, khuapi hoíh mahmah khat ahi. |
| `khit` | khit × 37,131, Khit × 158, KHIT × 55, khît × 16 | 37,360 | angin note nih in kei siansuahnaah hong huh lo na hi u 2020 KHIT CIANG BELPAWL KUMPI HONG PIANG THEIding HIAM? - T Tulai |
| `sang` | sang × 22,965, Sang × 3,655, SANG × 81, sâng × 13 | 26,714 | Ama pen mi sâng leh mi gâng mahmah khat ahi hi. |
| `kua` | kua × 18,425, Kua × 3,747, KUA × 32, kúa × 11 | 22,215 | gin pum tawh ka kikum kei h Hihbang tunte bulphuah in, NAPA KUA? |
| `kik` | kik × 20,845, Kik × 103, KIK × 48, kîk × 13 | 21,009 | Tom in a banjo kîk kîphân. |
| `dang` | dang × 20,395, Dang × 258, DANG × 19, dâng × 10 | 20,682 | Zatopi lupna tungah sihna bangin a dâng in a lum hi. |
| `dinga` | dinga × 16,042, DINGA × 21, Dinga × 15, dingâ × 10 | 16,088 | g hi to fit in to be able to hold or enclose Cingtakna ngah dingâ hong ci Nuntakna pen haksa ahihlam a tel bek hilo in s |
| `hing` | hing × 3,349, Hing × 122, HING × 12, hîng × 10 | 3,493 | awm leh Khuado ii deihna hong hil ANG TAWH A HOLIM NUAM BEK HING TUNI HONPAN HONG SAM KA BANGK Kei tukverh gualah a om n |
| `mau` | mau × 1,563, Mau × 92, màu × 76 | 1,731 | itluat manin hong thuhilh hi-a, hong it lo hi leh hong Có 7 màu 550,000₫ 275,000₫ -50% DNC15 Đầm ngủ lưới WANNABE D Hih |
| `thit` | thit × 347, Thit × 16, ṭhit × 13 | 376 | Sangpi Golden Jubilee Magazine "Mipa pakhatkhat nih nupi a ṭhit i a ihpi i a huat ṭhan i, Raymondte tawh kimu in WACC z |
| `hatte` | hatte × 205, hätte × 19 | 224 | tung Thuthang Tuamtuam updates Jan 7,2016 Kum 7 ap Ich aber hätte schier gestrauchelt mit meinen Füßen; mein Tritt wäre |
| `del` | del × 84, Del × 28, dèl × 10 | 122 | Migrant tampite, Haiti pan a tamzaw uh ahi a, Del Rio, Texas pan Rio Grande luipi tawnin Ciudad Acunaah ki |
| `bruder` | Brüder × 66, Bruder × 54 | 120 | awngin, "Kei pen Pasian' mi kh Ich ermahne euch aber, liebe Brüder, durch den Namen unsers Veng sungah ka kimuh nanungna |
| `vater` | Vater × 97, Väter × 21 | 118 | namdangte lan daß man lasse suchen in den Chroniken deiner Väter; so wirst Amah koiah pai hi cih mi khempeuh in theidin |
| `una` | UNA × 61, una × 32, Una × 11, unâ × 11 | 115 | âœKuan unâ cihna aw hon ggin cianginah, UKte in India leh Burma hon |
| `sao` | São × 49, Sao × 47 | 96 | Coronavirus hiai natna in gam sunga khuapi lianpen Sao Pauloah inn-omlo mite a kibehlapsak hi. |
| `jose` | Jose × 53, José × 27 | 80 | José inn ka mu hi. |
| `lasst` | läßt × 29, laßt × 17, Laßt × 14 | 60 | er mit dem andern darniederliegt. Da sprachen sie: Wohlauf, laßt uns wieder zu unserm Volk ziehen, in unser Vaterland vo |
| `tochter` | Tochter × 28, Töchter × 15 | 43 | akbuk ninsakkha le-uh amaute in sih Ich beschwöre euch, ihr Töchter Jerusalems, findet ihr meinen Freund, so sagt ihm, d |
| `wurden` | wurden × 29, würden × 14 | 43 | piangsak thei d ein jeglicher warf seinen Stab von sich, da wurden Schlangen Hih pen haksa mahmah banah sauveipi, kum a- |
| `pokemon` | Pokémon × 26, Pokemon × 15 | 41 | Yanni in Pokemon laibu thung khat nei hi. |
| `francois` | Francois × 17, François × 14 | 31 | -century sunga Jean-Baptiste Tavernier, Niccolao Manucci le François Bernierte bang Europe gam khualzinmite' kiciamtehna |
| `naan` | naan × 11, naân × 10 | 21 | n posted on 2 July 2021 at 1:20 pm Lomkholna: Covid, Nuntak naân man nei kei, "Topa' mihonte acing nei lo tuute a bat lo |

Many of these groups are foreign or linguistic material (German, French,
Vietnamese, names, IPA/transliteration) rather than Zomi spelling variants;
the Zomi-looking circumflex pairs are mixed in. Review by source and example,
not frequency alone.

Case differences (sentence-initial and proper-noun capitalization are common;
the formatter preserves case):

| key | forms (form × count) | total | example |
| --- | --- | --- | --- |
| `tom` | Tom × 462,268, tom × 1,969, TOM × 32 | 464,269 | === NUNTAK HUN TOM MAHMAH HI === |
| `pen` | pen × 419,632, Pen × 339, PEN × 99 | 420,070 | KUM A kiKHEN MAT THAI BU PEN CHIN HILLS |
| `leh` | leh × 391,583, LEH × 818, Leh × 724 | 393,125 | BII LEH LO GAMLAK PO |
| `hiam` | hiam × 254,678, Hiam × 231, HIAM × 144 | 255,053 | HIAM CI IN KUMPI LAM PAN HIta LEH BIAK NA LAM |
| `ahi` | ahi × 187,865, Ahi × 17,197, AHI × 35 | 205,097 | tuma AGUKNAah, ZUAUGENTE TUN NADING MUN TUAMPIDIFFERENT END AHI a nuntakna suahtak zo loding hi. |
| `mary` | Mary × 181,561, mary × 104 | 181,665 | ute tungah suahna. numei sung pan suahna hi. zeisu in numei mary gilsung pan khasiangtho vangliatna tawh hong suakkhia h |
| `ciangin` | ciangin × 147,825, Ciangin × 50, CIANGIN × 47 | 147,922 | === Meiilumte Athen Ciangin === |
| `gen` | gen × 121,193, Gen × 1,058, GEN × 75 | 122,326 | KAMSANGTE GEN KHOLte |
| `ahih` | ahih × 93,280, Ahih × 12,510, AHIH × 19 | 105,809 | === NUNGTA AHIH MAN === |
| `dingin` | dingin × 105,061, Dingin × 90, DINGIN × 26 | 105,177 | === TOPA TUNG THUPHA NGEN DINGIN === |
| `khempeuh` | khempeuh × 101,599, Khempeuh × 973, KHEMPEUH × 25 | 102,597 | aktui a kipan tui nam Khempeuh ahi hi. Hih Vitamin D in pumpi |
| `zong` | zong × 97,820, Zong × 249, ZONG × 73 | 98,142 | KHRIS TIAN BIAK NA MA KAIte ZONG ZO GAM HONG |
| `sungah` | sungah × 90,111, Sungah × 315, SUNGah × 39, SUNGAH × 35 | 90,500 | in Zolai sanginnah sin phal lo ahihmanin, imi MITE IN NANG SUNGAH ZEISU A MU DIAM. |
| `hangin` | hangin × 86,704, Hangin × 48, HANGIN × 28 | 86,780 | a latsak dingin amah kiangah a ki-nawtkh A LIAN 4: HEHPIHNA HANGIN GUPNA kiNGAH Salas le Skura pen Berber sianginn siate |
| `hun` | hun × 75,355, Hun × 8,141, HUN × 109 | 83,605 | (25) A HUN LAKNA |
| `bangin` | bangin × 76,056, Bangin × 227, BANGIN × 13 | 76,296 | Bangin a hong bawl ahi hiam ka thei kei hi. |
| `ama` | ama × 41,954, Ama × 32,253, AMA × 21 | 74,228 | ongkiate phawk in, thungetna Articles Knowledge Lai Nasepna AMA THUSIM. |
| `sung` | sung × 59,649, Sung × 356, SUNG × 164 | 60,169 | WAYLAH NGA SUNG JONAH TUNG |
| `deih` | deih × 52,683, Deih × 1,033, DEIH × 47 | 53,763 | === JESUH KA LUNGSIM IN KA DEIH === |
| `sami` | Sami × 52,891, sami × 19 | 52,910 | Sami in lottery ngah a, ahi zongin Layla tungah bangmah hawm |
| `pau` | pau × 40,017, Pau × 11,893, PAU × 142 | 52,052 | TEDIM PAU EI MA PAU |
| `panin` | panin × 44,021, Panin × 49, PANIN × 23 | 44,093 | Previous article JESU KHRIS THAWHKIKNA PANIN (Marka 16:1-14) |
| `maw` | maw × 42,782, Maw × 205, MAW × 35 | 43,022 | === HONG SUPLAWH ZEN MAW! === |
| `khin` | khin × 39,964, Khin × 239, KHIN × 16 | 40,219 | u zanga i-dianna pen nasep thupi ahih mah bangin, zan THUAK KHIN AHIH MANIN "Ama pumpi mahmah in ze-etna le gimna Hih sa |
| `un` | un × 37,114, UN × 2,389, Un × 290 | 39,793 | UN KOI PEEN TAWH LAI BAWL LENG PHA PEENding |
| `mun` | mun × 36,708, Mun × 2,656, MUN × 70 | 39,434 | === JESUH TAWH MUN KHEMPEUH === |
| `nawn` | nawn × 39,255, Nawn × 50, NAWN × 17 | 39,322 | "Nawn mu kik pah ni," amah in ci hi. |
| `loding` | loding × 37,136, LOding × 27, Loding × 10 | 37,173 | === Hong Nusia Loding === |
| `um` | um × 34,657, Um × 189, UM × 18 | 34,864 | UM LE BEEL SIANGding BEEL |
| `lungsim` | lungsim × 31,122, Lungsim × 2,394, LUNGSIM × 39 | 33,555 | === JESUH KA LUNGSIM IN KA DEIH === |
| `loh` | loh × 32,721, Loh × 56, LOH × 12 | 32,789 | hangin tua bang thute piang hiam i cih leh, tupna kicia DIN LOH THEIH LOH Independente pawlpi sunga omte in kha khan Tua |
| `hihding` | hihding × 32,322, Hihding × 425, HIHding × 13 | 32,760 | media - a diak in September 24 legislative ki ZINGSANG TUNG HIHding PAWL KHAT. Agelh David Thangkhek Zomi 7% (Census of |
| `ngah` | ngah × 32,145, Ngah × 311, NGAH × 34 | 32,490 | Subject: Re: [ZOMIFLA] Lia Kham Man Niang in Ph.D. a Ngah |
| `tui` | tui × 27,187, Tui × 4,663, TUI × 31 | 31,881 | KEI TUI NE TANGTHU |
| `kul` | kul × 30,897, Kul × 51, KUL × 13 | 30,961 | 40L bung 10 bang bei himawk hi. I NU IPA I KHOI NADING LEI KUL, A SIH KHIT CIANG KAWHSAH PEUH MUALSUANG PEUH TAWH SUM B |
| `bangmah` | bangmah × 25,737, Bangmah × 3,418 | 29,155 | n, "Nang bang hong piading ka hi hiam?" a ci hi. Jakob in, "Bangmah dang nong pia keiding hi. Hih bangin nong hih nakleh |
| `khia` | khia × 28,528, Khia × 98, KHIA × 27 | 28,653 | === ASIAding HON KHIA IN === |
| `ading` | ading × 28,146, Ading × 214, ADING × 88 | 28,448 | Articles Pasian Thu ZI LEH PASAL NEI NAILOTE ADING: Lai Sian n. 1. gam huamcin sung nai-a vaihawm nading |
| `leitung` | leitung × 17,850, Leitung × 9,262, LEITUNG × 80 | 27,192 | === HIH KA PA' LEITUNG HI === |
| `min` | min × 24,491, Min × 2,191, MIN × 141 | 26,823 | === JESUH' MIN MANPHA NAla IN === |
| `ing` | ing × 26,309, Ing × 151, ING × 48 | 26,508 | === Ngak Ngiungeu Ing === |
| `nadingin` | nadingin × 26,375, Nadingin × 13, NADINGIN × 13 | 26,401 | Church Inc Zomi Agape Church Inc Pra Lailam Dinmun Khantoh Nadingin Tua hun mahin Zeisu'n mihonpite kiangah, "Guta bulu |
| `mawtaw` | mawtaw × 21,036, Mawtaw × 5,030, MAWTAW × 23 | 26,089 | PAWISIM IN VANLENG, MAWTAW TAWH KITUNG ZIAHZIAH: Nidangin i T)te tanu tapa 8 lak |
| `nih` | nih × 24,756, Nih × 499, NIH × 38 | 25,293 | a laphuahte bel hoih kasak vive hin a hiang mipi lakah bel. NIH GEL IT NA. Vung Thian Kim tawh kasak pen uh bel kithei k |
| `note` | note × 17,289, Note × 6,858, NOTE × 14 | 24,161 | NOTE: Laimal khelh kibawl pha hi. |
| `sem` | sem × 23,859, Sem × 239, SEM × 32 | 24,130 | === PAI-IN SEM IN === |
| `taktak` | taktak × 22,804, Taktak × 191, TAKTAK × 15 | 23,010 | Articles CHRISTMAS I CIH BANG TAKTAK AHI HIAM Nopna leh dahna a kipan a kisam khempeuh kip |
| `nuntakna` | nuntakna × 19,892, Nuntakna × 2,267, NUNTAKNA × 57 | 22,216 | === NUNTAKNA KHOMUN === |
| `tapa` | tapa × 18,599, Tapa × 3,243, TAPA × 13 | 21,855 | anhuai kisa phalo ahi Articles Knowledge Lai Nasepna PASIAN TAPA SON OF GOD. |
| `sim` | sim × 21,075, Sim × 432, SIM × 86 | 21,593 | === NA THUPHATE SIM IN === |
| `hilh` | hilh × 20,537, Hilh × 119, HILH × 35 | 20,691 | === LAM HONG HILH IN, TUNG PASIAN AW === |
| `piang` | piang × 19,732, Piang × 790, PIANG × 26 | 20,548 | TATAta, PIANG THAKta |
| `laibu` | laibu × 16,200, Laibu × 3,807, LAIBU × 82 | 20,089 | LAIBU THUM BAWL NADING SUMBUL HONG PIATE |
| `neih` | neih × 19,480, Neih × 240, NEIH × 41 | 19,761 | 'n mapang khawma sep khopna a hoihna thu leh a kisa ZOLAI I NEIH MANIN I HAMPHATNA: Cope topa in Roman alphabet Pope Fra |
| `thil` | thil × 17,324, Thil × 1,777 | 19,101 | anlio thil, thil hlun; e.g. He is a collector of antiques = Thil hlun khawmtu a si |
| `eite` | eite × 12,644, Eite × 6,397, EITE × 14 | 19,055 | YEHOVA PASIAN EITE PASIAN |
| `lungdam` | lungdam × 16,349, Lungdam × 2,529, LUNGDAM × 137 | 19,015 | === PASIAN TUNG I LUNGDAM HI === |
| `ngaihsut` | ngaihsut × 18,518, Ngaihsut × 364, NGAIHSUT × 10 | 18,892 | === LIM NGAIHSUT DIDE KHAT === |
| `lampi` | lampi × 16,893, Lampi × 1,831, LAMPI × 62 | 18,786 | === LAMPI KHIAL LOding === |
| `ngaihsutna` | ngaihsutna × 16,969, Ngaihsutna × 1,612, NGAIHSUTNA × 14 | 18,595 | e) ahi, Chou-kou-tien minpua NI 34 NI: SILA KHAT BANGIN THU NGAIHSUTNA(Ngimna' Tasawn Nu thuman mite' thungetnaah lungda |
| `lamen` | lamen × 18,421, Lamen × 16 | 18,437 | Lamen sa mah bangin, hih pen gimhuai mahmah hi. |
| `siangtho` | Siangtho × 10,234, siangtho × 7,541, SIANGTHO × 62 | 17,837 | === SIANGTHO,SIANGTHO, SIANGTHO === |
| `lamah` | lamah × 17,218, Lamah × 93, LAMAH × 13, LAMah × 11 | 17,335 | g phut thei p Tags Zam Khat Kham Previous article SIAMSINNA LAMAH MAINA Mittaw khatna pa' Saipi muhzia/ telzia Hih pa'n |
| `ut` | ut × 16,860, Ut × 144, UT × 28 | 17,032 | l hawm ve," a cih leh a nau in, "Ut keng, i nute i pate hong tun ' |
| `k` | k × 15,338, K × 1,671 | 17,009 | cbd..."te pen "k" aw, suak hetloin, puah tuan selo leh lai |
| `khan` | Khan × 9,147, khan × 7,764, KHAN × 57 | 16,968 | tna in eite khempeuh maw Tua ahih manin "TUKHANG KHANGNOTE' KHAN" cih thulu bulhin ka Zomite bangin thukhual liamliam sa |
| `laitak` | laitak × 16,733, LAITAK × 45, Laitak × 37 | 16,815 | === I NGAK LAITAK HONG TUAK DIAM? === |
| `biakna` | biakna × 13,977, Biakna × 2,631, BIAKNA × 52 | 16,660 | BIAKNA LEH NGEINA [ VII ] NUNTAK KHUASAKZIA ZOLAAM Tom leh M |
| `keimah` | keimah × 9,795, Keimah × 6,281, KEIMAH × 22 | 16,098 | === KEIMAH HONG BUSAK === |
| `amaute'n` | Amaute'n × 15,343, amaute'n × 672 | 16,015 | Hih kidemnaah kihel nuam lo ka hi zongin, amaute'n kei a hong zol uh hi. |
| `dawn` | dawn × 15,055, Dawn × 313, DAWN × 27 | 15,395 | === DAWN UN JESUH' MIN VANGLIATNA === |
| `theihna` | theihna × 15,032, Theihna × 324, THEIHNA × 10 | 15,366 | t ciangin, vanleng pen kithei lo v Sawm Lian NAUPANGTE SIAT THEIHNA:: A thupi lo a i ngaihsutt hawng buhvaai buhhuum vaa |
| `naupang` | naupang × 11,687, Naupang × 3,643, NAUPANG × 12 | 15,342 | NAUPANG LE UIPHUK THU |
| `french` | French × 14,937, french × 27 | 14,964 | Tuipi singpi in Tom a theipi panin french fry khat a gu hi. |
| `bangci` | bangci × 12,666, Bangci × 1,712, BANGCI × 13 | 14,391 | huai lim Na lupna khansungah nupa kiit mahmah lim a ADANGAH BANGCI GEN HIAM? |
| `hihna` | hihna × 14,139, Hihna × 183, HIHNA × 32 | 14,354 | IH HIHNA MANN HONG KIPHOLAK CIANG. |
| `pasian'` | Pasian' × 13,996, pasian' × 149, PASIAN' × 24 | 14,169 | === KUAN UN, PASIAN' MITE === |
| `khatpeuh` | khatpeuh × 13,795, Khatpeuh × 365 | 14,160 | Mi khatpeuh in hong thah le ama tungah sihna dan ka piading hi. |
| `itna` | itna × 10,693, Itna × 3,122, ITNA × 126, ItNa × 18 | 13,959 | khempeuh lakpan in Zomi Khangno kipawlna (ZYA)te' Hih pen "ItNa" ziau ahi hi. |
| `tawm` | tawm × 13,461, Tawm × 394, TAWM × 12 | 13,867 | TAWM KHAT (Beginning of Christianity in Mizoram |
| `nong` | nong × 11,947, Nong × 1,728, NONG × 33 | 13,708 | aaklam Innkuan Malaysia RM200 ZOMI ZOGAM Sumkhakna Tedim-To NONG SIMSAK MAN IN LUNGDAM "Ka mite aw, ka biakinn a siacipi |
| `zi` | zi × 12,494, Zi × 1,118, ZI × 58 | 13,670 | Articles Pasian Thu ZI LEH PASAL NEI NAILOTE ADING: Lai Sian n. 1. gam huamcin s |
| `mihing` | mihing × 8,416, Mihing × 5,112, MIHING × 19 | 13,547 | Tom hih laiah a hong pai leh, nangman a thakhatin kong hilh MIHING GUH kiMAN Bangkokah naungek khut leh khete U.S pua St |
| `haksatna` | haksatna × 11,418, Haksatna × 1,710, HAKSATNA × 29 | 13,157 | SYNOPTIC SUNG HAKSATNA (SOURCE CRITICISM) gelh Lian Muan Kha adj. 1. set t |
| `khatah` | khatah × 13,049, Khatah × 21, KHATah × 11 | 13,081 | === SIHNA GUNGAL KHATah === |
| `piak` | piak × 12,954, Piak × 80, PIAK × 11 | 13,045 | pi tawh March 9, 2015 ni in i UNHCR TAWH KISAI A VEK IN SUM PIAK KULLO HI UNHCR zumpi pan v. hai et; mihaite' et banga e |
| `hiai` | Hiai × 8,101, hiai × 4,814 | 12,915 | Hiai mun pan ka paikhiat ciangin, bangmah ka phukhiat loh na |
| `kammal` | kammal × 11,393, Kammal × 1,465, KAMMAL × 22 | 12,880 | KAMMAL NIH A KITHUAPTE GAWMding |
| `zawh` | zawh × 12,821, Zawh × 37, ZAWH × 13 | 12,871 | MUAN ZAWH LOHNA KHAT Mi khempeuh zahtak bawlin thu up pih mite na |
| `zah` | zah × 12,761, Zah × 40, ZAH × 15 | 12,816 | Zah zum lua ing. |
| `topa'` | Topa' × 12,249, topa' × 517, TOPA' × 24 | 12,790 | hukhenna bawl-a, tua lai mahah a sin hi. Amahin, "Na Pasian TOPA' aw na zak a, ama muhnaah a dik na hih a, a thupiakte n |
| `omna` | omna × 12,480, Omna × 225, OMNA × 30 | 12,735 | === NA OMNA MUNAH TAANGSAK IN === |
| `phawk` | phawk × 12,360, Phawk × 174, PHAWK × 17 | 12,551 | hsehlaw a tuahmi kha Na Khangno Lai in NANG HONG PIANGSAKPA PHAWK IN. |
| `ngeina` | ngeina × 10,768, Ngeina × 1,605, NGEINA × 42 | 12,415 | ing, lungmuang taka Kipawlna Min: Hih kipawlna min in, ZOMI NGEINA ZUUN KIPAWLN "A siangtho nate uite pia kei un. Kepsua |
| `pilna` | pilna × 9,551, Pilna × 2,639, PILNA × 41 | 12,231 | PILNA SIN LIMTAK SIN /PI LE PU HUAah TU |
| `natna` | natna × 11,147, Natna × 968, NATNA × 45 | 12,160 | X - RAY NATNA THEI |
| `lawm` | lawm × 10,324, Lawm × 1,683, LAWM × 21 | 12,028 | LAWM LE GUAL LUNG KIHUAL |
| `zui` | zui × 11,883, Zui × 57, ZUI × 23 | 11,963 | === MAWHNA' ZOL ZUI KEI IN === |
| `bangzah` | bangzah × 10,979, Bangzah × 785, BANGZAH × 24 | 11,788 | ta: Lungmuanna pen hehpihna hangin a kin Articles AHOIH BEK BANGZAH CIANG Muslimte pen Christiante sangin Lai Siangtho t |
| `mawhna` | mawhna × 10,284, Mawhna × 1,442, MAWHNA × 11 | 11,737 | Tatoeba: I site a mu bang peuhmah leh, Big Brother in a kap MAWHNA BAWLNADING LETMAT AHIAM? |
| `jesu` | Jesu × 11,528, JESU × 72, jesu × 45 | 11,645 | tan tankhia sum tawh tan ngah kik gum gumkhia jesu in leitung mite a sisan tawh hong gumkhia hi Kei hong s |
| `kia` | kia × 11,219, KIA × 231, Kia × 39 | 11,489 | in a hih leh a neihsa sungpan in, a hoihpente, ganno ci Tua KIA te'n Kachin State sung aom kumpi galkapte phualpi "M Na |
| `innkuan` | innkuan × 7,434, Innkuan × 3,981, INNKUAN × 67 | 11,482 | === INNKUAN KI-IT LENG === |
| `khak` | khak × 11,289, Khak × 60, KHAK × 12 | 11,361 | tawh kihal biakna, Topa-a' dingi 3) NATNA I NEI (POSITIVE) KHAK ZENZEN LEH COVID-19 test baw Friend Request (Cial) Na f |
| `sep` | sep × 10,462, Sep × 486, SEP × 36 | 10,984 | Version.. hita [ SEP WED] |
| `gelh` | gelh × 10,609, Gelh × 85, GELH × 22 | 10,716 | MAI VEI LAM KHAWKah HIH BANG IN GELH HI MI |
| `upna` | upna × 9,050, Upna × 1,492, UPNA × 48 | 10,590 | UPNA TAWH GUP NGAH LAWH |
| `lungdamna` | Lungdamna × 5,460, lungdamna × 5,084, LUNGDAMNA × 37 | 10,581 | === LUNGDAMNA NI === |
| `thuak` | thuak × 10,374, Thuak × 91, THUAK × 17 | 10,482 | zui uh a, "url": " "depth": 1 --- GALKAP UKNA KUM 60 BANG A THUAK MYAN Tom leh Mary kikhen thei nawn loding khop in om k |
| `nung` | nung × 9,194, Nung × 1,161, NUNG × 37 | 10,392 | === NUNG CIANGIN A NOPNA === |
| `thupha` | thupha × 8,993, Thupha × 1,248, THUPHA × 80 | 10,321 | === TOPA AW, NANGMA THUPHA TAWH === |
| `kihel` | kihel × 10,220, Kihel × 53, KIHEL × 27 | 10,300 | BWA KHAWMPIteah ZOMIte KIHEL THEI TAding:. |
| `pumpi` | pumpi × 9,278, Pumpi × 918, PUMPI × 29 | 10,225 | j GILPI LE PUMPI NATE TANGTHU |
| `gending` | gending × 9,812, Gending × 255, GENding × 12 | 10,079 | === MITE TUNG GENding THU KHAT I NEI HI === |
| `kibawl` | kibawl × 9,932, Kibawl × 88, KIBAWL × 26 | 10,046 | ] UTONG A KIBAWL VA-AK THU |
| `pawi` | pawi × 7,742, Pawi × 2,232, PAWI × 58 | 10,032 | naupang in bangmah thei lo hi; Jonathan leh Davi ZSM KUMCIN PAWI Ading SAPNA Topa hong tonpih na leh mimal k mi ngongtat |
| `thugen` | thugen × 9,332, Thugen × 563, THUGEN × 25 | 9,920 | in bawnghon panin ahi a, tuulekeel hon panin ahi MIHON LAK THUGEN NAMNIH ( T wo Types of Public Addresss) M Pasian thup |
| `ngen` | ngen × 9,726, Ngen × 152, NGEN × 13 | 9,891 | === TOPA TUNG THUPHA NGEN DINGIN === |
| `tangthu` | tangthu × 7,464, Tangthu × 2,208, TANGTHU × 132 | 9,804 | KEI TUI NE TANGTHU |
| `zu` | zu × 8,098, Zu × 1,564, ZU × 32 | 9,694 | ZU LE SA SIAT THEIH NA PAISANta, |
| `nasepna` | nasepna × 8,445, Nasepna × 1,218, NASEPNA × 16 | 9,679 | PIANNA, SANGKAHNA, NASEPNA 1952 kum kipat lamin Gamlai pan T Myanmar gamsungah |
| `vei` | vei × 9,424, Vei × 152, VEI × 21 | 9,597 | MAI VEI LAM KHAWKah HIH BANG IN GELH HI MI |
| `vai` | vai × 8,834, Vai × 588, VAI × 117 | 9,539 | Musicsung na kidiah zawh asawtta na. Nong gentheiding hiam? VAI: Neu lai bel Biakinnah Choirding zel, Tan 9 pawl pan bel |
| `hau` | Hau × 6,345, hau × 3,061, HAU × 52 | 9,458 | k Pasian in hehnepna kicing hong pia tahen. Amen. Sd/- (Dr. HAU ZA CIN SUANTE) President Zomi Innkuan (Singapore) Sd/- ( |
| `tawntung` | tawntung × 8,917, Tawntung × 422, TAWNTUNG × 18 | 9,357 | === LAM TAWNTUNG A HONG PAIPIH HI === |
| `ke'n` | Ke'n × 6,510, ke'n × 2,823, KE'N × 10 | 9,343 | === A SINGLAMTEH KE'N VELVEL LENG === |
| `deihna` | deihna × 9,128, Deihna × 167, DEIHNA × 22 | 9,317 | === JESUHah DEIHNA TENGcing HI === |
| `nusia` | nusia × 9,231, Nusia × 49, NUSIA × 13 | 9,293 | sak in, aliang, akh ➤ HPAKAN TOWNSHIPah KIDONA HANG IN HONG NUSIA LEH A LIAM A USA, Battle Creek panPa Pau Khan Kap (Tui |
| `galkap` | galkap × 7,302, Galkap × 1,730, GALKAP × 83 | 9,115 | === SINGLAMTEH GALKAP === |
| `kuan` | kuan × 8,555, Kuan × 530, KUAN × 12 | 9,097 | === KUAN UN, PASIAN' MITE === |
| `b` | b × 5,523, B × 3,346 | 8,869 | ah ma kum za kua kimtan panin leilu lam kumpi gam a bei hun B.C. 721 ciangdong kumpi gam nihte' thu ahi hi. 2. Israel ku |
| `ning` | ning × 8,115, Ning × 637, NING × 55 | 8,807 | === HONG ITZAW NING TOPA === |
| `diam` | diam × 8,533, DIAM × 54, Diam × 47 | 8,634 | Diam = Lai in i gelh ciang "diam" mah ci in gelh |
| `m` | m × 6,528, M × 2,085 | 8,613 | Mang (Yangon),(7) Tg Mang Sian Kim (Sum zong) Yangon,(8) S/m Vung Lam Mang + Sia Bu Mana Ling (Yangon). 10.8.2017 ni in |
| `hehpihna` | hehpihna × 5,196, Hehpihna × 3,330, HEHPIHNA × 60 | 8,586 | === IPA HONG HEHPIHNA MEIVAK === |
| `buaina` | buaina × 7,594, Buaina × 926, BUAINA × 13 | 8,533 | EMC Worship) - C PALESTINE GAMAH JUDAHTE HONG PEEMNA HANGIN BUAINA: Palestine salte mawh neite in a hot sak nidang grik |
| `apa` | apa × 6,521, Apa × 1,603, aPa × 290, APa × 81, APA × 13 | 8,508 | u-bawl dangte mah bangin, SAB hop zang in African Pale Ale [APA] kici zu a thak in bawl hi. |
| `pua` | pua × 8,048, Pua × 403, PUA × 15 | 8,466 | ng tam tektek pah ahih 3) Pandemic Unemployment Assistance (PUA) Hih pen State Unem Topa'n hong hopih a, "Jeremiah aw, b |
| `nop` | nop × 8,197, Nop × 84, NOP × 11 | 8,292 | space om: Khial Zolai Gelhmaan Ka lawm UNah PHONE kiUPDATE NOP LEH:: Malaysia UNHCR zumpiah nap 1956 kumin Kawlpi pan ( |
| `kah` | kah × 8,016, Kah × 225, KAH × 33 | 8,274 | NAILAP IN SANG KAH IN |
| `mit` | mit × 7,706, Mit × 435, MIT × 99 | 8,240 | e sung pan 20.5.1973 kum in Tedim zatopiah suak hi. 1991-95 MIT Insein pan B.Th. ngah hi. Dr. Chit Maung outstanding awa |
| `ciah` | ciah × 7,996, Ciah × 126, CIAH × 30 | 8,152 | Mary in Boston khuapi pen bit hin um uh ahihlam kei INN-AH CIAH NI (Joshua 24: 14-15, Luke 8:38-39) |
| `vantung` | vantung × 5,318, Vantung × 2,738, VANTUNG × 49 | 8,105 | VANTUNG GAM PASIAN GAM |
| `ung` | ung × 8,017, Ung × 59, UNG × 15 | 8,091 | lly demanding Zoland T Sibu Hospital director, Dr Ngiam Hie Ung in agenkhiatnaah m {"url": " "depth": 1} --- Zomi tawh k |
| `malaysia` | Malaysia × 7,990, MALAYSIA × 47, malaysia × 20 | 8,057 | malaysia ringgit khat leh sen 100 kikim sumtang(atom in c) |
| `nasem` | nasem × 7,365, Nasem × 576, NASEM × 50 | 7,991 | === NASEM UN === |
| `khen` | khen × 5,770, Khen × 2,168, KHEN × 42 | 7,980 | THU KHEN SIAMPA TANGTHU N |
| `ahihna` | ahihna × 7,846, Ahihna × 16 | 7,862 | Ahihna tua bang lian ahihna pammaih mahmah ing. |
| `paikhia` | paikhia × 7,595, Paikhia × 198 | 7,793 | Tua ciangin amah in, "Paikhia inla, mualtung, Topa' mai ahding in," a ci hi. Tua c |
| `hen` | hen × 7,375, Hen × 350, HEN × 34 | 7,759 | === PASIAN A MINTHANG HEN === |
| `ong` | ong × 7,335, Ong × 382, ONG × 23 | 7,740 | lorida sungaom High School khatahzong abeisa February khasu ONG KEM DEN AW Gospel 12:40:00 PM Anbang hongit ka Topa, Na |
| `kumin` | kumin × 7,691, Kumin × 29 | 7,720 | in amaute mit panin a khitui khempeuh uh a nulsak din 1925 Kumin a kizosa laibute, Tanli Zolai sangteah kizangpah a min |
| `pusuak` | pusuak × 7,570, Pusuak × 94 | 7,664 | Pusuak in, tua hi kei leh na kisikding hi. |
| `silh` | silh × 7,497, Silh × 67 | 7,564 | Silh leh teen an leh tui dawn |
| `biakinn` | biakinn × 5,779, Biakinn × 1,643, BIAKINN × 36 | 7,458 | le thuneite maiah a huang umna temsat kido siamna 44 VEINA BIAKINN Tu in ngaihsutna thak hongnei-uha, khua tu Jesuh in, |
| `semsem` | semsem × 7,323, Semsem × 35, SEMSEM × 34 | 7,392 | === A Nisimin Khum Semsem === |
| `thupiang` | thupiang × 6,911, Thupiang × 469 | 7,380 | Thupiang tuamtuamte |
| `url` | url × 7,215, URL × 66 | 7,281 | Tu-a ka sep laitak nasepte na tel nadingin [url]ah va hawh in. |
| `banga` | banga × 7,243, Banga × 21 | 7,264 | Banga kigelh thute ka sim thei hi. |
| `sihna` | sihna × 5,847, Sihna × 1,331, SIHNA × 39 | 7,217 | === SIHNA GUNGAL KHATah === |
| `panpih` | panpih × 7,009, Panpih × 153, PANPIH × 20 | 7,182 | ZSM PANPIH NA HONG PIA TENG. |
| `nuntak` | nuntak × 6,416, Nuntak × 617, NUNTAK × 51 | 7,084 | === LAM DANG NUNTAK NA THU === |
| `zat` | zat × 6,895, Zat × 147, ZAT × 23 | 7,065 | (6) LAIMAL GAWMZIA LE ZAT NADING MUNTE |
| `adj` | adj × 6,948, Adj × 50 | 6,998 | Thu (noun) Pha (adj) = thupha, thuhoih, thusia, thulamdang* |
| `theilo` | theilo × 6,869, Theilo × 32, THEILO × 14 | 6,915 | ngah uh hi: ahang pen amaute Pasian [2] HOMOSEXUALte KIKHEL THEILO Mi tampi te'n Homosexualte Hong paikhiatna gam zong t |
| `siamna` | siamna × 6,485, Siamna × 364, SIAMNA × 17 | 6,866 | isa in SRC International Sdn Next article PILNA, CIIMNA LEH SIAMNA "Jerusalem panin Babylonah a hong kipuakkhia saltang |
| `state` | State × 5,074, state × 1,695, STATE × 64 | 6,833 | amah a zat sa thetedimpost September 13, 2020 Articles CHIN STATE A MI TAM Gam Khantohna (Infra-structure Development): |
| `makai` | makai × 5,271, Makai × 1,455, MAKAI × 78 | 6,804 | guak in hih kisam khading hi ti Articles Lai Nasepna Laibu MAKAI KHAT IN A NEIHTHEIH A LAUHU Anon in a gennaah, "Pasian |
| `dinmun` | dinmun × 6,171, Dinmun × 544, DINMUN × 73 | 6,788 | nungkum sangin sum ngah tamzaw u 0 (TUHUN LEITUNG KHANTOHNA DINMUN) Agelh ~ Khup Lian Thang B Jerusalem pawlpi kipat in |
| `mimal` | mimal × 5,483, Mimal × 1,172, MIMAL × 39 | 6,694 | Myanmar gam... ➤ KITEELPI HUHAU-IN MIMAL 300 VAL THU KIBAWL Kaptel pan Len Nupa lampi zong tuku |
| `gamsung` | gamsung × 5,993, Gamsung × 615, GAMSUNG × 12 | 6,620 | ampang a hihlouh ziakin, pansahna pen HAKHA TOWNSHIP KIIM A GAMSUNG TENGah MIPITE PAILOH NADING C Ziri in Rima kham khat |
| `uk` | uk × 5,952, UK × 509, Uk × 159 | 6,620 | y, (2) Tg Lian Than Tuang B.Sc (Net Working) Honas England, UK.(3) Lia Vung Tawi Lun B.Sc (Zoology) Mandalay.(4) Tg Mang |
| `lui` | lui × 6,162, Lui × 437, LUI × 19 | 6,618 | laai Leitung Thuthang Tuamtuam Updates Feb 21,2016 - ZOMI A LUI A THAK KILAMDANG LO Kawlpi zato a oxygen thunna setpi- T |
| `ngaih` | ngaih × 5,074, Ngaih × 1,471, NGAIH × 31 | 6,576 | LEH BIAK NA LAM MA KAIte NGAIH SUT NA PAN IN |
| `daily` | DAILY × 5,830, Daily × 651, daily × 22 | 6,503 | tul thum leh za t Zokam cidamnading L3 Mungpi Khupson ZOMI DAILY. |
| `buai` | buai × 6,409, Buai × 76, BUAI × 13 | 6,498 | n Thomas, Didymus a kicipa in, a lawm nungzuite k THONG LAM BUAI PIH TENG Tom in kei kiangah amah in Lunkhat ni tengin t |
| `zeisu` | Zeisu × 4,700, zeisu × 1,636, ZEISU × 154 | 6,490 | Tom' ulianpa in ama nasepna tawh kisai deih bang acing nai ZEISU (YESHUA) in Amah a-umte khempeuh ading in Lawm Hoih pe |
| `omlo` | omlo × 6,314, Omlo × 82, OMLO × 33 | 6,429 | CI OMLO SA LIMLO |
| `zingciang` | Zingciang × 3,239, zingciang × 3,099 | 6,338 | Gtn. Zingciang ciang khat tawh nong pai ciang kimu ni. Tua ciang |
| `zogam` | Zogam × 6,061, ZOGAM × 173, zogam × 57 | 6,291 | bia un; bang *IH GAMah A LAMDANG KHANLAWHNA HONG TUNGKIK IN ZOGAM HONG P Israel mite aw, "Topa a lung tomta a, hihte khe |
| `khuaah` | khuaah × 6,023, Khuaah × 204, KHUAah × 33 | 6,260 | ➤TEDIM TOWNSHIP ZANGZAWL KHUAah SACTE IN VANLAM TAWH A DONA Tua ciangin Saul in David |
| `vanleng` | vanleng × 4,504, Vanleng × 1,717, VANLENG × 11 | 6,232 | PAWISIM IN VANLENG, MAWTAW TAWH KITUNG ZIAHZIAH: Nidangin i T)te tanu t |
| `minthang` | minthang × 5,830, Minthang × 304, MINTHANG × 16 | 6,150 | === PASIAN A MINTHANG HEN === |
| `lung` | lung × 5,454, Lung × 655, LUNG × 38 | 6,147 | LAWM LE GUAL LUNG KIHUAL |
| `on` | on × 5,713, On × 415, ON × 13 | 6,141 | ry in zani in tua hih lo hiam cih Tom in thei l INFORMATION ON NEW TEDIM LITERATURE ZCD Kawlgam Prime Minister or Forein |
| `hat` | hat × 5,685, Hat × 202, HAT × 10 | 5,897 | === HAT IN, ZION === |
| `zam` | ZAM × 3,274, Zam × 2,346, zam × 229 | 5,849 | . CIN THANG LE TUAI ZAM TANGTHU |
| `beh` | beh × 4,647, Beh × 1,088, BEH × 45 | 5,780 | bulphuh luatna ~ Gin Kam Lian Zomi it teng: Ih Minam sungah BEH kithupit Ngaih sun in khang kan na hi in hoih veve hi. L |
| `zum` | zum × 5,089, Zum × 525, ZUM × 63 | 5,677 | kkhit na lengin Laipian Biakna sungah omlai uh hi NISIM ZAM ZUM 9:00 AM PAN 6:00 PM KIHONG DEN HI Note:: PDF Dimpi Khua |
| `piading` | piading × 5,644, Piading × 16, PIAding × 11 | 5,671 | === JESUH KIANGAH KA PIAding HI === |
| `australia` | Australia × 5,391, australia × 37, AUSTRALIA × 23 | 5,451 | Tua ciangin a teeknu in ama kiangah, "Tuni in koiah tawm na AUSTRALIA MP DEAN SMITH TAWH KIMUH KHOPNA Malaysia gam a om |
| `tuang` | Tuang × 3,046, tuang × 2,384, TUANG × 12 | 5,442 | innkapeek dalnih apheilama kikhunga akidawh pen, tuangdung (TUANG) kici hi. Tua hunlai in tutnading tokhom, sabuai (dawh |
| `amaute'` | amaute' × 3,940, Amaute' × 1,492 | 5,432 | ng khempeuh na neih tawntung dingun kong piading a, kei pen amaute' Pasian ka hiding hi," a ci hi. |
| `com` | com × 5,307, Com × 108, COM × 14 | 5,429 | Hih motherboard tungah COM port a om kei hi. |
| `ciat` | ciat × 5,319, Ciat × 24, CIAT × 18 | 5,361 | ' NA KHEMPEUH IN HUN NEI CIAT H] |
| `val` | val × 5,284, Val × 30, VAL × 26 | 5,340 | & hiam?" ci-aa dot ciangin: "Val ta'hi,? & i uh hi. Tua ciangin api |
| `kh` | kh × 4,763, Kh × 507, KH × 18 | 5,288 | - Ngul Khan Pau By: LAIBUSAAL Date: March 21, 2022 KHAT LEH KH Vum Son Japante hong tuntoh khit deuh vua kipanin, lai th |
| `zia` | zia × 5,047, Zia × 169, ZIA × 69 | 5,285 | KHAM TUNG GAM A PASIAN THU LUT ZIA |
| `tawpnaah` | tawpnaah × 5,201, Tawpnaah × 80 | 5,281 | Tawpnaah i hihding a deih uh ahi hi. |
| `laisiangtho` | Laisiangtho × 4,242, laisiangtho × 923, LaiSiangtho × 57, LAISIANGTHO × 24 | 5,246 | lo dingin a khaktan zawhding uh Tom leh Mary Catholic Nisim LaiSiangtho, Hun Nautaang NipiKaal (28) Na, Oct 16, 2021 (FR |

How to review:

1. Choose the dialect/orthography standard (for example Tedim) and whether
   diacritics are used.
2. Read the examples. Frequency alone can favor an OCR error or a foreign
   borrowing.
3. Decide per family, then apply reviewed mappings in a separate step with a
   diff and tests. Keep rejected variants in this report for audit.

## Formatting observations

Final punctuation over prose records:

| final mark | records | share |
| --- | --- | --- |
| `.` | 1,765,684 | 85.9% |
| `?` | 196,553 | 9.6% |
| other/no terminal mark | 71,164 | 3.5% |
| `!` | 21,986 | 1.1% |

Final tokens (top 20):

| final token | count | share of records |
| --- | --- | --- |
| `hi` | 1,449,871 | 70.5% |
| `hiam` | 142,941 | 7.0% |
| `in` | 58,755 | 2.9% |
| `maw` | 34,902 | 1.7% |
| `uhi` | 28,659 | 1.4% |
| `kei` | 21,839 | 1.1% |
| `ing` | 15,835 | 0.8% |
| `ni` | 8,859 | 0.4% |
| `ahi` | 8,187 | 0.4% |
| `un` | 7,590 | 0.4% |
| `uh` | 7,586 | 0.4% |
| `a` | 6,842 | 0.3% |
| `diam` | 6,388 | 0.3% |
| `lo` | 4,226 | 0.2% |
| `hia` | 4,180 | 0.2% |
| `ning` | 3,287 | 0.2% |
| `mi` | 2,943 | 0.1% |
| `ung` | 2,727 | 0.1% |
| `ci` | 2,694 | 0.1% |
| `hen` | 2,682 | 0.1% |

Observations:

- `hi` dominates the final-token profile, with `hiam`, `in`, `maw`, and
  others following. That is a surface observation about clause/sentence-final
  particles, not a complete grammar.
- Most prose ends in `.`; a smaller share ends in `?` or `!`, and a notable
  share has no terminal punctuation (often short, list, or dictionary lines).
- Token frequencies mix prose, dictionary entries, linguistic notes, and foreign
  material, so use them as a profile, not as a frequency dictionary.

## Core word profile

Top 200 tokens by corpus frequency:

| token | count |
| --- | --- |
| `hi` | 2,045,656 |
| `a` | 1,670,996 |
| `in` | 1,588,748 |
| `ka` | 595,341 |
| `Tom` | 462,268 |
| `uh` | 423,511 |
| `pen` | 419,632 |
| `na` | 412,597 |
| `leh` | 391,583 |
| `hong` | 282,253 |
| `khat` | 277,481 |
| `kei` | 272,014 |
| `hiam` | 254,678 |
| `lo` | 254,658 |
| `tawh` | 253,176 |
| `Tua` | 218,348 |
| `thei` | 198,652 |
| `om` | 196,074 |
| `ahi` | 187,865 |
| `ci` | 181,733 |
| `Mary` | 181,561 |
| `hih` | 181,463 |
| `tua` | 165,435 |
| `mahmah` | 153,006 |
| `cih` | 148,427 |
| `ciangin` | 147,825 |
| `bang` | 138,620 |
| `i` | 126,667 |
| `A` | 124,841 |
| `thu` | 123,312 |
| `mi` | 123,057 |
| `gen` | 121,193 |
| `Hih` | 110,797 |
| `nei` | 109,186 |
| `dingin` | 105,061 |
| `khempeuh` | 101,599 |
| `tungah` | 100,442 |
| `zong` | 97,820 |
| `amah` | 94,155 |
| `ahih` | 93,280 |
| `pan` | 91,875 |
| `Ka` | 90,185 |
| `sungah` | 90,111 |
| `le` | 86,953 |
| `hangin` | 86,704 |
| `nuam` | 86,398 |
| `Na` | 83,780 |
| `lai` | 82,881 |
| `pai` | 82,792 |
| `bangin` | 76,056 |
| `hun` | 75,355 |
| `ni` | 71,767 |
| `kiangah` | 71,640 |
| `bawl` | 67,598 |
| `mite` | 66,208 |
| `manin` | 59,755 |
| `sung` | 59,649 |
| `gam` | 58,386 |
| `mah` | 58,209 |
| `Pasian` | 56,889 |
| `hoih` | 56,725 |
| `theih` | 55,283 |
| `Sami` | 52,891 |
| `deih` | 52,683 |
| `sa` | 50,845 |
| `kum` | 50,487 |
| `sak` | 49,343 |
| `tampi` | 49,131 |
| `nading` | 48,104 |
| `bek` | 46,456 |
| `lam` | 45,185 |
| `nang` | 45,050 |
| `ngei` | 44,517 |
| `panin` | 44,021 |
| `Bang` | 42,848 |
| `maw` | 42,782 |
| `ama` | 41,954 |
| `hang` | 41,628 |
| `Ziri` | 41,394 |
| `pau` | 40,017 |
| `khin` | 39,964 |
| `pia` | 39,627 |
| `mu` | 39,459 |
| `nawn` | 39,255 |
| `Nang` | 38,611 |
| `Zomi` | 37,634 |
| `loding` | 37,136 |
| `khit` | 37,131 |
| `Amah` | 37,128 |
| `un` | 37,114 |
| `zongin` | 37,061 |
| `mun` | 36,708 |
| `inn` | 36,423 |
| `kha` | 35,677 |
| `Topa` | 35,544 |
| `zaw` | 35,455 |
| `aw` | 35,306 |
| `um` | 34,657 |
| `I` | 33,997 |
| `ngaihsun` | 33,549 |
| `nasep` | 33,065 |
| `uhi` | 32,919 |
| `loh` | 32,721 |
| `ciang` | 32,382 |
| `hihding` | 32,322 |
| `Ama` | 32,253 |
| `ngah` | 32,145 |
| `takin` | 32,113 |
| `tung` | 32,009 |
| `lungsim` | 31,122 |
| `sangin` | 31,032 |
| `kul` | 30,897 |
| `kong` | 30,647 |
| `Kei` | 30,110 |
| `tu` | 29,864 |
| `zo` | 29,527 |
| `sum` | 29,476 |
| `man` | 28,787 |
| `khia` | 28,528 |
| `amaute` | 28,353 |
| `ading` | 28,146 |
| `nai` | 27,777 |
| `amau` | 27,722 |
| `Mi` | 27,634 |
| `nu` | 27,413 |
| `an` | 27,322 |
| `tui` | 27,187 |
| `keiding` | 27,159 |
| `thupi` | 26,625 |
| `nadingin` | 26,375 |
| `ing` | 26,309 |
| `bangmah` | 25,737 |
| `khua` | 25,639 |
| `theiding` | 25,527 |
| `h` | 24,936 |
| `nih` | 24,756 |
| `Tu` | 24,740 |
| `min` | 24,491 |
| `teng` | 24,276 |
| `sawm` | 24,154 |
| `lua` | 24,060 |
| `sem` | 23,859 |
| `ih` | 23,845 |
| `lei` | 23,750 |
| `dong` | 23,584 |
| `Yanni` | 23,510 |
| `lakah` | 23,481 |
| `en` | 23,314 |
| `kici` | 23,106 |
| `sang` | 22,965 |
| `taktak` | 22,804 |
| `zang` | 22,185 |
| `siam` | 22,174 |
| `kisai` | 22,055 |
| `laiah` | 22,030 |
| `thak` | 21,998 |
| `thum` | 21,828 |
| `tam` | 21,810 |
| `aa` | 21,150 |
| `sim` | 21,075 |
| `mawtaw` | 21,036 |
| `kik` | 20,845 |
| `hilh` | 20,537 |
| `numei` | 20,489 |
| `Amah'n` | 20,440 |
| `khawm` | 20,415 |
| `dang` | 20,395 |
| `si` | 20,302 |
| `adingin` | 20,240 |
| `va` | 20,034 |
| `nuntakna` | 19,892 |
| `ma` | 19,890 |
| `piang` | 19,732 |
| `n` | 19,721 |
| `thute` | 19,637 |
| `kisam` | 19,482 |
| `neih` | 19,480 |
| `za` | 19,423 |
| `ne` | 19,215 |
| `Layla` | 18,690 |
| `Algeria` | 18,605 |
| `tapa` | 18,599 |
| `ngaihsut` | 18,518 |
| `kua` | 18,425 |
| `lamen` | 18,421 |
| `Amau` | 18,399 |
| `hon` | 18,219 |
| `lian` | 18,024 |
| `John` | 17,856 |
| `leitung` | 17,850 |
| `Ama'n` | 17,551 |
| `den` | 17,452 |
| `thil` | 17,324 |
| `note` | 17,289 |
| `tak` | 17,278 |
| `lamah` | 17,218 |
| `Ahi` | 17,197 |
| `pha` | 17,183 |
| `ngaihsutna` | 16,969 |
| `pasal` | 16,945 |

This is corpus frequency, not dictionary frequency. It includes function words,
names, and foreign tokens. It is a starting point for a core lexicon, not a
lexicon: a real core list needs glosses, parts of speech, and dialect notes.

## Grammar notes (surface only)

- The final-particle and final-punctuation tables above are the strongest
  grammar-adjacent signals in this data: `hi` and its compounds dominate
  final position, and most sentences end in a period.
- The corpus lacks morphology, syntax annotations, a treebank, dialect labels,
  and native-speaker judgments. The translation file gives parallel text but no
  alignment. This guide therefore does not claim word order, case marking,
  negation, or tense rules.
- For grammar tooling next, add an annotation layer (POS/morphology/parallel
  alignment) and derive patterns with held-out validation. Do not infer rules
  from raw frequency alone.

## Before a masterpiece: checklist

- [ ] Choose the dialect/orthography standard and whether diacritics are used.
- [ ] Run `npm run zomi:curate` and `npm run zomi:spell` on the exact snapshot.
- [ ] Review the variant tables with a native speaker or dialect editor and record decisions.
- [ ] Decide treatment of foreign/linguistic material, proper nouns, and abbreviations.
- [ ] Apply reviewed mappings separately; diff the output; spot-check URLs, code, quotes, and apostrophes.
- [ ] Run `npm run zomi:spell:check` after any data or guide change.
- [ ] Record provenance, license, and snapshot hashes.

## Limitations and provenance

- Descriptive, not prescriptive; no auto-correct.
- The corpus mixes Zomi prose with dictionary/linguistic material and other
  languages; contamination counts are reported, not removed.
- The guide is generated from the curated snapshot. It goes stale when the data
  or thresholds change; `--check` fails until regenerated.
- The Zomi snapshot is CC0-1.0 (verify the dataset card/license for your use);
  raw and curated data are gitignored.
