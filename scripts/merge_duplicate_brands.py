import subprocess
import sys

if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

MYSQL_CMD = [
    r"C:\xampp\mysql\bin\mysql.exe",
    "-uroot",
    "--default-character-set=utf8mb4",
    "-N",
    "-B",
    "ecommerce_fashion_db",
]

MERGE_MAP = {
    "adidas": [
        "adidas originals",
        "adidas neo",
        "adidas original",
        "adidas pune warriors",
        "adidas ess black",
    ],
    "allen solly": ["allen"],
    "american tourister": ["american"],
    "arrow": ["arrow sport", "arrow new york"],
    "buckaroo": ["buckaroo jefe"],
    "bulchee": ["bulchee ufficio"],
    "carlton london": ["carlton"],
    "casio": [
        "casio enticer",
        "casio edifice",
        "casio g-shock",
        "casio sheen",
        "casio youth series",
        "casio outdoor",
        "casio youth digital",
        "casio youth",
    ],
    "classic polo": ["classic"],
    "crocs": ["crocs kid's", "crocs beach"],
    "flying machine": ["flying"],
    "french connection": ["french"],
    "gini and jony": ["gini"],
    "hidekraft": ["hidekraft casual"],
    "inc 5": ["inc. 5"],
    "ivory tag": ["ivory"],
    "jockey": ["jockey sport"],
    "kalenji": ["kalenji ekiden 50"],
    "lino perros": ["lino perros black", "lino perros purple", "lino perros brown"],
    "marvel": ["marvel comics"],
    "maxima": ["maxima ssteele", "maxima attivo", "maxima aqua"],
    "mod'acc": ["mod-acc"],
    "newhide": ["newhide black"],
    "nike": ["nike light green"],
    "numero uno": ["numero uno black"],
    "park avenue": ["park"],
    "q&q": ["q&q attractive"],
    "ray-ban": ["rayban"],
    "red tape": ["red tape black"],
    "reebok": ["reebok track pants"],
    "rocky s": ["rocky"],
    "scullers": ["scullers for her"],
    "skagen": ["skagen denmark"],
    "tantra": ["tantra kid's"],
    "timex": ["timex expedition", "timex helix"],
    "titan": ["titan edge", "titan raga", "titan obahu"],
    "turtle": ["turtle check", "turtle solid", "turtle stripes"],
    "u.s. polo assn.": ["u.s.", "u.s.polo assn.", "u.s.polo assn"],
    "van heusen": ["van"],
    "warner bros": ["warner"],
    "wildcraft": ["wildcraft wiki 3", "wildcraft wiki"],
    "wills lifestyle": ["wills lifetsyle"],
    "wrangler": ["wrangler leather", "wrangler stitch"],
}


def query(sql: str) -> str:
    return subprocess.check_output(MYSQL_CMD + ["-e", sql]).decode("utf-8").strip()


def main():
    rows = query("SELECT id, name FROM brands").splitlines()
    name_to_id = {}
    for row in rows:
        bid, name = row.split("\t", 1)
        name_to_id[name.strip().lower()] = (int(bid), name.strip())

    sql_lines = ["START TRANSACTION;"]
    merged_count = 0

    for canon, dupes in MERGE_MAP.items():
        if canon not in name_to_id:
            continue
        target_id = name_to_id[canon][0]
        for dupe in dupes:
            if dupe in name_to_id and name_to_id[dupe][0] != target_id:
                old_id = name_to_id[dupe][0]
                sql_lines.append(f"UPDATE products SET brand_id = {target_id} WHERE brand_id = {old_id};")
                sql_lines.append(f"DELETE FROM brands WHERE id = {old_id};")
                merged_count += 1

    sql_lines.append("COMMIT;")
    subprocess.run(MYSQL_CMD, input="\n".join(sql_lines).encode("utf-8"), check=True)

    total_brands = query("SELECT COUNT(*) FROM brands")
    sample = query(
        "SELECT b.name, COUNT(p.id) FROM brands b "
        "JOIN products p ON p.brand_id = b.id "
        "WHERE b.name IN ('Adidas','Nike','Casio','Arrow','U.S. Polo Assn.','Titan','Wrangler','Lino Perros') "
        "GROUP BY b.name ORDER BY b.name"
    )
    print(f"Đã gộp {merged_count} thương hiệu con/trùng lặp. Tổng thương hiệu còn lại: {total_brands}")
    print(sample)


if __name__ == "__main__":
    main()
