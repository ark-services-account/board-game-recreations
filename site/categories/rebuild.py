#!/usr/bin/env python3
"""Build the deterministic answer-bank snapshot from reviewed source editions."""
import argparse
import csv
import gzip
import hashlib
import io
import json
from pathlib import Path
import re
import subprocess
import unicodedata
from zipfile import ZipFile

import openpyxl

DATA = Path(__file__).with_name("bank-data")
ONS = "https://www.ons.gov.uk"
GEO = "https://download.geonames.org/export/dump/"
URLS = {
    "cities.zip": GEO + "cities15000.zip",
    "gb.zip": GEO + "GB.zip",
    "countries.tsv": GEO + "countryInfo.txt",
    "names.xlsx": ONS + "/file?uri=/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/datasets/babynamesinenglandandwalesfrom1996/1996tocurrent/babynames1996to2021.xlsx",
    "jobs.xlsx": ONS + "/file?uri=/methodology/classificationsandstandards/standardoccupationalclassificationsoc/standardoccupationalclassificationsocextensionproject/soc2020volume2thecodingindexexcel20260827v4.xlsx",
    "rivers.geojson": "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_10m_rivers_lake_centerlines.geojson",
    "colours.html": "https://www.w3.org/TR/2022/REC-css-color-3-20220118/",
    "plants.zip": "https://hosted-datasets.gbif.org/datasets/grin.zip",
    "seafood.csv": "https://hfpappexternal.fda.gov/scripts/fdcc/cfc/XMLService.cfm?method=downloadxls&set=SeafoodList",
    "birds.zip": "https://hosted-datasets.gbif.org/datasets/ioc.zip",
    "mammals.csv": "https://zenodo.org/api/records/21654811/files/MDD_v2.5_6904species.csv/content",
}
REFERENCES = {
    "county": "UK lieutenancy legislation (see SOURCES.md)",
    "country": "UN membership and observer states (see SOURCES.md)",
    "river": "Natural Earth and named river maps (see SOURCES.md)",
    "plant": "Kew/RHS plant reference (see SOURCES.md)",
    "fruit": "Culinary usage references (see SOURCES.md)",
    "vegetable": "Culinary usage references (see SOURCES.md)",
    "bird": "IOC and BTO bird references (see SOURCES.md)",
    "aquatic": "FAO/FishBase/NOAA references (see SOURCES.md)",
    "animal": "Mammal Diversity Database and zoological references (see SOURCES.md)",
    "household": "Standard English dictionary headwords (see SOURCES.md)",
    "occupation": "Curated UK occupation terms (see SOURCES.md)",
    "colour": "W3C and standard English colour terms (see SOURCES.md)",
    "sport": "IOC and national sports councils (see SOURCES.md)",
    "car": "Vehicle and marque registers (see SOURCES.md)",
    "instrument": "Musical instrument collections (see SOURCES.md)",
}
UN_STATES = set("""
AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI CV KH CM CA
CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE
DE GH GR GD GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KP KR KW KG LA LV LB
LS LR LY LI LT LU MG MW MY MV ML MT MH MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG
MK NO OM PK PW PA PG PY PE PH PL PT QA RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO
ZA SS ES LK SD SR SE CH SY TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VE VN YE ZM ZW
PS VA
""".split())
assert len(UN_STATES) == 195


def key(label, category=""):
    value = "".join(c for c in unicodedata.normalize("NFKD", label.lower()) if not unicodedata.category(c).startswith("M"))
    value = re.sub(r"[’‘'.]", "", value.strip())
    value = re.sub(r"[‐‑–—-]", " ", value)
    value = re.sub(r"\s+", " ", value)
    value = re.sub(r"^saint ", "st ", value)
    if category == "river":
        value = re.sub(r" river$", "", re.sub(r"^river ", "", value))
    return value


def slug(label):
    return re.sub(r"[^a-z0-9]+", "-", key(label)).strip("-")


def lines(path):
    for line in path.read_text().splitlines():
        if line and not line.startswith("#"):
            yield [part.strip() for part in line.split("|")]


def zip_rows(path, member):
    with ZipFile(path) as archive, io.TextIOWrapper(archive.open(member), encoding="utf-8-sig") as stream:
        yield from csv.reader(stream, delimiter="\t")


def download(directory):
    for name, url in URLS.items():
        target = directory / name
        if not target.exists():
            temporary = target.with_suffix(target.suffix + ".part")
            subprocess.run(["curl", "--fail", "--location", "--silent", "--show-error",
                            "--retry", "2", "--max-time", "120", url, "-o", temporary], check=True)
            temporary.replace(target)


def compile_entries(directory):
    entries = {}
    index = {}

    def add(identity, label, categories, source, familiar=False, scope="all", aliases=(), clues=(), description="",
            allow_homonyms=False):
        categories = sorted(set(categories))
        aliases = sorted({a.strip() for a in aliases if a.strip() and a.strip() != label})
        if not label.strip() or len(label) > 100 or not re.match(r"^[a-z]", key(label, categories[0])):
            return
        if not identity.startswith("curated:") and not allow_homonyms and any(
            (category, key(label, category)) in index for category in categories
        ):
            return
        if identity in entries:
            raise ValueError(f"Repeated answer ID: {identity}")
        for category in categories:
            for alias in [label, *aliases]:
                index.setdefault((category, key(alias, category)), identity)
        if any(len(alias) > 100 for alias in aliases):
            raise ValueError(f"Oversize alias: {identity}")
        entries[identity] = [identity,label,categories,source,int(familiar),scope,aliases,list(clues),description]

    for parts in lines(DATA / "curated.tsv"):
        category_list, names, source, easy, hard, familiarity = (parts + [""] * 6)[:6]
        categories = category_list.split(",")
        label, *aliases = names.split(";")
        category = categories[0]
        clues = [(level, clue) for level, clue in [("easy", easy), ("hard", hard)] if clue]
        reference = f"Bible — {source}" if category == "bible" else source or REFERENCES[category]
        add("curated:" + category + ":" + slug(label), label, categories, reference, familiarity != "uncommon", aliases=aliases, clues=clues)

    countries = {row[0]: row for row in csv.reader((directory / "countries.tsv").open(), delimiter="\t")
                 if row and not row[0].startswith("#")}
    preferred = {
        "BS": "Bahamas", "CV": "Cabo Verde", "CZ": "Czechia", "SZ": "Eswatini",
        "GB": "United Kingdom", "GM": "Gambia", "LA": "Laos", "FM": "Micronesia",
        "MD": "Moldova", "MK": "North Macedonia", "CG": "Republic of the Congo",
        "CD": "Democratic Republic of the Congo", "VA": "Vatican City", "KR": "South Korea",
        "KP": "North Korea", "TL": "Timor-Leste", "TR": "Türkiye", "PS": "Palestine",
        "CI": "Côte d’Ivoire", "MM": "Myanmar", "RU": "Russia", "TZ": "Tanzania",
        "US": "United States", "VN": "Viet Nam",
    }
    for code in sorted(UN_STATES):
        row = countries[code]
        label = preferred.get(code, row[4])
        add(f"country:{code.lower()}", label, ["country"], f"UN states & GeoNames countryInfo ({code})", True)

    settled = {"PPL","PPLA","PPLA2","PPLA3","PPLA4","PPLC","PPLG"}
    london_towns = {"London","Croydon","Kingston upon Thames","Richmond","Romford","Uxbridge",
                    "Twickenham","Bromley","Enfield","Hounslow","Wimbledon"}
    for filename, member in [("gb.zip","GB.txt"),("cities.zip","cities15000.txt")]:
        for row in zip_rows(directory / filename, member):
            identity, label, ascii_name, _, _, _, feature, code, iso = row[:9]
            if feature != "P" or code not in settled or (iso == "GB") != (filename == "gb.zip"):
                continue
            population = int(row[14])
            if iso == "GB" and (population < 2500 or (row[11] == "GLA" and label not in london_towns)):
                continue
            if not any(c.isascii() and c.isalpha() for c in label):
                continue
            region = countries.get(iso, [""] * 5)[4]
            add(f"geo:{identity}", label, ["town"], f"https://www.geonames.org/{identity}/",
                population >= (30_000 if iso == "GB" else 300_000) or code == "PPLC",
                "uk" if iso == "GB" else "world", aliases=[ascii_name or label], description=region,
                allow_homonyms=True)

    rivers = json.loads((directory / "rivers.geojson").read_text())
    for feature in rivers["features"]:
        row = feature["properties"]
        english = row.get("name_en")
        if row["featurecla"] != "River" or not english or re.search(r"\b(Delta|Canal|Channel|Lake)\b", english, re.I):
            continue
        add("river:" + hashlib.sha256(key(english,"river").encode()).hexdigest()[:24], english, ["river"], "Natural Earth v5.1.2 – 1:10m river centrelines",
            row["scalerank"] <= 2, aliases=[row.get("name") or english])

    names = openpyxl.load_workbook(directory / "names.xlsx", read_only=True, data_only=True)
    combined = {}
    for sheet, category in [("1","boy"),("2","girl")]:
        for row in names[sheet].iter_rows(min_row=9, values_only=True):
            label = row[0]
            frequencies = [count for count in row[2::2] if type(count) is int]
            if not isinstance(label,str) or len(label.strip()) < 2 or not frequencies or not re.fullmatch(r"[^\W\d_]+(?:[ .’'-][^\W\d_]+)*", label.strip(), re.UNICODE):
                continue
            entry = combined.setdefault(key(label),[set(),set(),False])
            entry[0].add(category)
            entry[1].add(label.strip())
            entry[2] |= max(frequencies) >= 100
    names.close()
    for normalized, (categories, variants, familiar) in sorted(combined.items()):
        label = sorted(variants,key=lambda value: (key(value) != value.lower(),value))[0]
        # Punctuation variants share an ID. Different attested given names keep distinct IDs.
        identity = "name:" + hashlib.sha256(normalized.encode()).hexdigest()[:24]
        add(identity,label,categories,"ONS baby names, England and Wales 1996–2021",familiar,aliases=variants)

    jobs = openpyxl.load_workbook(directory / "jobs.xlsx",read_only=True,data_only=True)
    job_names = set()
    for row in jobs["SOC2020 coding index"].iter_rows(min_row=2,values_only=True):
        label = row[8]
        # Only plain standalone titles. Qualified index keys may be fragments or abbreviations.
        if row[2] or any(row[i] for i in (9,10,11)) or not isinstance(label,str):
            continue
        if not re.fullmatch(r"[A-Za-z][a-z]{2,}(?:[ -][a-zA-Z][a-z]{1,})*",label):
            continue
        if label.lower() in {"unknown","worker","other","none","trainee","apprentice","assistant",
                             "manageress","work experience","unemployed","student","retired","own account"}:
            continue
        job_names.add(label)
    jobs.close()
    for label in sorted(job_names):
        add("soc:" + hashlib.sha256(key(label).encode()).hexdigest()[:24],label,["occupation"],"ONS SOC 2020 coding index – standalone titles")

    colours = (directory / "colours.html").read_text()
    for name in re.findall(r'<td><dfn id=([a-z]+)>\1</dfn>',colours):
        spaced = re.sub(r"^(dark|light|medium|pale|deep|slate|steel|royal|dodger|cornflower)(?=\w)", r"\1 ", name)
        if spaced != name and any(value == spaced for value in ["dark gray","light gray","slate gray","dark slategray"]):
            aliases = [spaced, name.replace("gray","grey"), spaced.replace("gray","grey")]
        else:
            aliases = [name] if spaced != name else []
        if "grey" in name and name.replace("grey","gray") in colours:
            continue
        if "gray" in name:
            aliases.extend([name.replace("gray","grey"), spaced.replace("gray","grey")])
        add("css:" + name,spaced.capitalize(),["colour"],"W3C CSS Color Module Level 3 named colours",aliases=aliases)

    plants = directory / "plants.zip"
    plant_taxa = {row[0]: row for row in zip_rows(plants,"NameUsage.tsv")
                  if len(row) > 10 and row[3] in {"species","genus","family","tribe","subfamily","subtribe"}
                  and not row[6]}
    ornamental = {row[0] for row in zip_rows(plants,"TaxonProperty.tsv")
                  if len(row) == 3 and row[1] == "Economic Use - Environmental" and row[2] == "ornamental"}
    floral_families = {"Asteraceae","Iridaceae","Orchidaceae","Amaryllidaceae","Campanulaceae",
                       "Balsaminaceae","Begoniaceae","Caryophyllaceae","Gesneriaceae","Paeoniaceae",
                       "Ranunculaceae","Primulaceae","Violaceae","Papaveraceae"}
    plant_names = {}
    for identity,label,language in zip_rows(plants,"VernacularName.tsv"):
        if language == "eng" and identity in plant_taxa and plant_taxa[identity][3] == "species":
            if len(label) <= 100 and re.fullmatch(r"[\w’' -]+",label,re.UNICODE):
                plant_names.setdefault(identity,[]).append(label)
    for identity, labels in sorted(plant_names.items()):
        label, *aliases = labels
        taxon = plant_taxa[identity]
        checked = {identity}
        while taxon[1] in plant_taxa and taxon[1] not in checked:
            checked.add(taxon[1])
            taxon = plant_taxa[taxon[1]]
        categories = ["plant"]
        if identity in ornamental and taxon[4] in floral_families:
            categories.append("flower")
        if any(("plant",key(name)) in index for name in labels):
            curated = next(index["plant",key(name)] for name in labels if ("plant",key(name)) in index)
            if curated.startswith("curated:"):
                entries[curated][8] = entries[curated][8] or plant_taxa[identity][4]
                continue
        add("grin:" + identity,label[0].upper() + label[1:],categories,
            plant_taxa[identity][10] or "USDA GRIN Taxonomy (GBIF)",
            aliases=[name for name in aliases if not any((c,key(name,c)) in index for c in categories)],
            description=plant_taxa[identity][4])

    with (directory / "seafood.csv").open(encoding="cp1252",errors="replace") as seafood:
        next(seafood)
        next(seafood)
        for row in csv.DictReader(seafood):
            label = (row.get("Common Name") or "").strip()
            scientific = (row.get("Scientific Name") or "").strip()
            if row.get("Type","").strip() not in {"I","V"} or not scientific or not label:
                continue
            if not re.fullmatch(r"[\w’' .-]+",label,re.UNICODE):
                continue
            identity = "fda:" + hashlib.sha256(scientific.casefold().encode()).hexdigest()[:24]
            if identity not in entries:
                add(identity,label,["aquatic","animal"],"US FDA Seafood List",
                    description=scientific)

    bird_file = directory / "birds.zip"
    scientific = {row[0]: row[5] for row in zip_rows(bird_file,"NameUsage.tsv")
                  if len(row) > 8 and row[3] == "accepted" and row[4] == "species" and row[8] != "true"}
    bird_names = {}
    for identity,label,language in zip_rows(bird_file,"VernacularName.tsv"):
        if language == "eng" and identity in scientific:
            bird_names.setdefault(identity, []).append(label)
    for identity, labels in sorted(bird_names.items()):
        label, *aliases = labels
        add("ioc:" + slug(identity),label,["bird","animal"],"IOC World Bird List v15.2 (GBIF)",
            aliases=aliases,description=scientific[identity])

    aquatic_families = {"Balaenidae","Balaenopteridae","Delphinidae","Eschrichtiidae","Kogiidae",
                        "Lipotidae","Iniidae","Monodontidae","Neobalaenidae","Odobenidae","Otariidae",
                        "Phocidae","Phocoenidae","Physeteridae","Platanistidae","Pontoporiidae",
                        "Trichechidae","Dugongidae","Ziphiidae"}
    for row in csv.DictReader((directory / "mammals.csv").open()):
        label = row["mainCommonName"]
        if row["extinct"] == "1" or row["sciName"].startswith("Homo_") or not label or label == "NA":
            continue
        aliases = [alias.strip() for alias in row["otherCommonNames"].split("|") if alias.strip() not in {"","NA"}]
        categories = ["animal"] + (["aquatic"] if row["family"] in aquatic_families else [])
        matches = {index["animal",key(alias)] for alias in [label,*aliases] if ("animal",key(alias)) in index}
        if len(matches) == 1 and next(iter(matches)).startswith("curated:"):
            curated = entries[next(iter(matches))]
            curated[2] = sorted(set(curated[2]) | set(categories))
            curated[6] = sorted(set(curated[6]) | set([label,*aliases]) - {curated[1]})
            curated[8] = row["sciName"].replace("_"," ")
            continue
        add("mdd:" + row["id"],label,categories,"ASM Mammal Diversity Database v2.5",
            aliases=[alias for alias in aliases if ("animal",key(alias)) not in index],
            description=row["sciName"].replace("_"," "))

    for parts in lines(DATA / "overlays.tsv"):
        category, name, easy, hard, aliases = (parts + [""] * 5)[:5]
        identity = index.get((category,key(name,category)))
        if not identity:
            raise ValueError(f"Overlay target missing: {category} {name}")
        entry = entries[identity]
        if category == "town" and entry[5] != "uk":
            raise ValueError(f"Overlay matched a non-UK town: {name}")
        entry[6].extend(aliases.split(";") if aliases else [])
        entry[7].extend((level, clue) for level, clue in [("easy",easy),("hard",hard)] if clue)

    return [entries[k] for k in sorted(entries)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("sources", type=Path)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--verify", action="store_true", help="require the bytes recorded in snapshot.json")
    parser.add_argument("--output", type=Path, default=DATA)
    args = parser.parse_args()
    args.sources.mkdir(parents=True, exist_ok=True)
    if args.download:
        download(args.sources)
    fingerprints = {name: hashlib.sha256((args.sources / name).read_bytes()).hexdigest() for name in URLS}
    if args.verify and fingerprints != json.loads((DATA / "snapshot.json").read_text())["sha256"]:
        parser.error("source files differ from the recorded snapshot")
    entries = compile_entries(args.sources)
    args.output.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(entries, separators=(",",":"), ensure_ascii=False).encode()
    (args.output / "answers.json.gz").write_bytes(gzip.compress(payload,compresslevel=9,mtime=0))
    (args.output / "snapshot.json").write_text(json.dumps({
        "entries": len(entries), "sha256": fingerprints, "sources": URLS,
    },indent=2,sort_keys=True) + "\n")
    print(f"Built {len(entries):,} canonical entries")


if __name__ == "__main__":
    main()
