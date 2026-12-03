"""Nhập sản phẩm thật từ bộ dữ liệu Myntra (styles.csv + images.csv) vào MariaDB.

Mỗi sản phẩm được gom từ các mã Myntra cùng thương hiệu / giới tính / loại đồ / tên
nhưng khác màu -> mỗi màu là một biến thể có ảnh riêng, nhờ đó thẻ sản phẩm có ảnh
thứ hai để hiển thị khi rê chuột.

Cách dùng:
    python scripts/import_myntra_products.py --dry-run     # chỉ thống kê
    python scripts/import_myntra_products.py               # nhập đủ 10.000 sản phẩm
    python scripts/import_myntra_products.py --reset       # xóa dữ liệu đã nhập rồi nhập lại
"""

import argparse
import os
import random
import re
import subprocess
import sys
import unicodedata
from collections import OrderedDict
from datetime import datetime, timedelta

import pandas as pd

if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")

ROOT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT_DIR, "ai-service", "evaluation", "data")
OUTPUT_SQL = os.path.join(ROOT_DIR, "scripts", "myntra_import.sql")

MYSQL_BIN = os.environ.get("MYSQL_BIN", r"C:\xampp\mysql\bin\mysql.exe")
DB_NAME = os.environ.get("DB_NAME", "ecommerce_fashion_db")
DB_USER = os.environ.get("DB_USER", "root")
DB_PASS = os.environ.get("DB_PASS", "")

TARGET_TOTAL = 10000
MAX_COLORS_PER_PRODUCT = 4
SLUG_MARKER = "-mn"
SKU_PREFIX = "MN-"

# slug -> (tên, mô tả, icon, khoảng giá VND, loại size)
CATEGORIES = OrderedDict([
    ("ao-thun-polo", ("Áo Thun & Polo", None, "shirt", (150, 450), "top")),
    ("ao-so-mi", ("Áo Sơ Mi", None, "shirt-open", (250, 650), "top")),
    ("quan-jeans-kaki", ("Quần Jeans & Kaki", None, "scissors", (350, 900), "pants")),
    ("ao-khoac-hoodie", ("Áo Khoác & Hoodie", None, "layers", (450, 1500), "top")),
    ("giay-sneaker-the-thao", ("Giày Sneaker & Thể Thao", None, "footprints", (700, 2500), "shoe")),
    ("phu-kien-thoi-trang", ("Phụ Kiện Thời Trang", None, "watch", (100, 500), "free")),
    ("vay-dam", ("Váy & Đầm", "Váy liền, chân váy và jumpsuit nữ", "sparkles", (300, 900), "top")),
    ("quan-short-the-thao", ("Quần Short & Thể Thao", "Quần short, quần jogger, legging và quần thể thao", "activity", (200, 550), "top")),
    ("giay-tay-cao-got", ("Giày Tây & Cao Gót", "Giày tây công sở, giày cao gót và giày bệt", "footprints", (500, 1800), "shoe")),
    ("dep-sandal", ("Dép & Sandal", "Dép xỏ ngón, sandal thời trang và sandal thể thao", "footprints", (150, 600), "shoe")),
    ("tui-xach-vi", ("Túi Xách & Ví", "Túi xách, balo, ví da và túi du lịch", "shopping-bag", (300, 1500), "free")),
    ("dong-ho", ("Đồng Hồ", "Đồng hồ thời trang nam nữ", "watch", (800, 4000), "free")),
    ("kinh-mat", ("Kính Mát", "Kính mát thời trang chống tia UV", "glasses", (300, 1500), "free")),
    ("trang-suc", ("Trang Sức", "Bông tai, dây chuyền, nhẫn và vòng tay", "gem", (150, 900), "free")),
])

ARTICLE_MAP = {
    "Tshirts": ("ao-thun-polo", "Áo thun"), "Tops": ("ao-thun-polo", "Áo kiểu"), "Tunics": ("ao-thun-polo", "Áo tunic"),
    "Shirts": ("ao-so-mi", "Áo sơ mi"),
    "Jeans": ("quan-jeans-kaki", "Quần jeans"), "Trousers": ("quan-jeans-kaki", "Quần âu"), "Jeggings": ("quan-jeans-kaki", "Quần jegging"),
    "Jackets": ("ao-khoac-hoodie", "Áo khoác"), "Sweatshirts": ("ao-khoac-hoodie", "Áo nỉ"), "Sweaters": ("ao-khoac-hoodie", "Áo len"),
    "Blazers": ("ao-khoac-hoodie", "Áo blazer"), "Rain Jacket": ("ao-khoac-hoodie", "Áo khoác đi mưa"), "Waistcoat": ("ao-khoac-hoodie", "Áo gile"),
    "Casual Shoes": ("giay-sneaker-the-thao", "Giày sneaker"), "Sports Shoes": ("giay-sneaker-the-thao", "Giày thể thao"),
    "Dresses": ("vay-dam", "Váy liền"), "Skirts": ("vay-dam", "Chân váy"), "Jumpsuit": ("vay-dam", "Jumpsuit"),
    "Shorts": ("quan-short-the-thao", "Quần short"), "Track Pants": ("quan-short-the-thao", "Quần thể thao"),
    "Capris": ("quan-short-the-thao", "Quần lửng"), "Leggings": ("quan-short-the-thao", "Quần legging"),
    "Lounge Shorts": ("quan-short-the-thao", "Quần short mặc nhà"), "Lounge Pants": ("quan-short-the-thao", "Quần dài mặc nhà"),
    "Tracksuits": ("quan-short-the-thao", "Bộ thể thao"),
    "Formal Shoes": ("giay-tay-cao-got", "Giày tây"), "Heels": ("giay-tay-cao-got", "Giày cao gót"), "Flats": ("giay-tay-cao-got", "Giày bệt"),
    "Sandals": ("dep-sandal", "Sandal"), "Flip Flops": ("dep-sandal", "Dép xỏ ngón"), "Sports Sandals": ("dep-sandal", "Sandal thể thao"),
    "Handbags": ("tui-xach-vi", "Túi xách"), "Wallets": ("tui-xach-vi", "Ví"), "Backpacks": ("tui-xach-vi", "Balo"),
    "Clutches": ("tui-xach-vi", "Ví cầm tay"), "Duffel Bag": ("tui-xach-vi", "Túi du lịch"), "Laptop Bag": ("tui-xach-vi", "Túi laptop"),
    "Messenger Bag": ("tui-xach-vi", "Túi đeo chéo"), "Mobile Pouch": ("tui-xach-vi", "Túi điện thoại"), "Waist Pouch": ("tui-xach-vi", "Túi đeo hông"),
    "Rucksacks": ("tui-xach-vi", "Balo du lịch"), "Trolley Bag": ("tui-xach-vi", "Vali kéo"),
    "Watches": ("dong-ho", "Đồng hồ"),
    "Sunglasses": ("kinh-mat", "Kính mát"),
    "Earrings": ("trang-suc", "Bông tai"), "Pendant": ("trang-suc", "Mặt dây chuyền"), "Necklace and Chains": ("trang-suc", "Dây chuyền"),
    "Ring": ("trang-suc", "Nhẫn"), "Bangle": ("trang-suc", "Vòng tay"), "Bracelet": ("trang-suc", "Lắc tay"), "Jewellery Set": ("trang-suc", "Bộ trang sức"),
    "Belts": ("phu-kien-thoi-trang", "Thắt lưng"), "Caps": ("phu-kien-thoi-trang", "Mũ lưỡi trai"), "Ties": ("phu-kien-thoi-trang", "Cà vạt"),
    "Scarves": ("phu-kien-thoi-trang", "Khăn quàng"), "Stoles": ("phu-kien-thoi-trang", "Khăn choàng"), "Mufflers": ("phu-kien-thoi-trang", "Khăn len"),
    "Cufflinks": ("phu-kien-thoi-trang", "Khuy măng sét"), "Suspenders": ("phu-kien-thoi-trang", "Dây đeo quần"),
    "Hat": ("phu-kien-thoi-trang", "Mũ"), "Gloves": ("phu-kien-thoi-trang", "Găng tay"), "Accessory Gift Set": ("phu-kien-thoi-trang", "Set quà tặng phụ kiện"),
}

GENDER_MAP = {"Men": ("MEN", "nam"), "Women": ("WOMEN", "nữ"), "Unisex": ("UNISEX", "unisex")}
GENDER_WORDS = {"men", "women", "unisex", "boys", "girls", "kids", "men's", "women's"}

COLOR_VI = {
    "Black": "Đen", "White": "Trắng", "Blue": "Xanh Dương", "Navy Blue": "Xanh Navy", "Grey": "Xám", "Red": "Đỏ",
    "Green": "Xanh Lá", "Brown": "Nâu", "Pink": "Hồng", "Purple": "Tím", "Yellow": "Vàng", "Beige": "Be",
    "Maroon": "Đỏ Đô", "Orange": "Cam", "Olive": "Xanh Rêu", "Silver": "Bạc", "Gold": "Vàng Gold", "Cream": "Kem",
    "Charcoal": "Xám Than", "Off White": "Trắng Ngà", "Khaki": "Kaki", "Tan": "Nâu Nhạt", "Teal": "Xanh Két",
    "Magenta": "Hồng Sen", "Peach": "Hồng Đào", "Lavender": "Tím Lavender", "Turquoise Blue": "Xanh Ngọc",
    "Multi": "Nhiều Màu", "Grey Melange": "Xám Melange", "Copper": "Đồng", "Rust": "Đỏ Gạch", "Steel": "Bạc Thép",
    "Mustard": "Vàng Mù Tạt", "Coffee Brown": "Nâu Cà Phê", "Sea Green": "Xanh Biển", "Bronze": "Đồng Thau",
    "Burgundy": "Đỏ Burgundy", "Mauve": "Tím Hoa Cà", "Rose": "Hồng Phấn", "Skin": "Màu Da", "Nude": "Nude",
    "Metallic": "Ánh Kim", "Lime Green": "Xanh Chanh", "Fluorescent Green": "Xanh Dạ Quang", "Mushroom Brown": "Nâu Nấm",
    "Taupe": "Nâu Xám", "Champagne": "Champagne", "Rose Gold": "Vàng Hồng", "Gold Silver": "Vàng Bạc",
}

USAGE_VI = {"Casual": "thường ngày", "Sports": "thể thao", "Formal": "công sở", "Ethnic": "truyền thống",
            "Party": "dự tiệc", "Smart Casual": "lịch sự", "Travel": "du lịch", "Home": "mặc nhà"}
SEASON_VI = {"Summer": "hè", "Winter": "đông", "Fall": "thu", "Spring": "xuân"}

SIZE_SETS = {
    "top": ["S", "M", "L", "XL"],
    "pants": ["29", "30", "31", "32", "34"],
    "free": ["Free Size"],
}
SHOE_SIZES = {"MEN": ["39", "40", "41", "42", "43"], "WOMEN": ["36", "37", "38", "39"], "UNISEX": ["38", "39", "40", "41", "42"]}


def q(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


def slugify(text):
    text = unicodedata.normalize("NFKD", text.replace("đ", "d").replace("Đ", "D"))
    text = text.encode("ascii", "ignore").decode("ascii").lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")


def run_mysql(sql=None, sql_file=None):
    cmd = [MYSQL_BIN, f"-u{DB_USER}", "--default-character-set=utf8mb4", "-N", "-B", DB_NAME]
    if DB_PASS:
        cmd.insert(2, f"-p{DB_PASS}")
    if sql_file:
        with open(sql_file, "rb") as f:
            res = subprocess.run(cmd, stdin=f, capture_output=True)
    else:
        res = subprocess.run(cmd + ["-e", sql], capture_output=True)
    if res.returncode != 0:
        raise RuntimeError(res.stderr.decode("utf-8", "ignore"))
    return res.stdout.decode("utf-8", "ignore").strip()


def extract_brand(name):
    tokens = name.split()
    for idx, tok in enumerate(tokens):
        if tok.lower() in GENDER_WORDS:
            if 0 < idx <= 3:
                return " ".join(tokens[:idx])
            break
    return tokens[0] if tokens else "Unknown"


def strip_color(name, colour):
    colour_words = {w.lower() for w in str(colour).split()}
    kept = [t for t in name.split() if t.lower().strip(",-") not in colour_words]
    return re.sub(r"\s+", " ", " ".join(kept)).strip() or name


def load_dataset():
    styles = pd.read_csv(os.path.join(DATA_DIR, "styles.csv"), on_bad_lines="skip")
    images = pd.read_csv(os.path.join(DATA_DIR, "images.csv"))
    images["id"] = pd.to_numeric(images["filename"].str.replace(".jpg", "", regex=False), errors="coerce")
    df = styles.merge(images, on="id", how="inner")
    df = df.dropna(subset=["productDisplayName", "link", "baseColour", "articleType"])
    df = df[df["link"].str.startswith("http")]
    df = df[df["gender"].isin(GENDER_MAP.keys())]
    df = df[df["articleType"].isin(ARTICLE_MAP.keys())]
    df["productDisplayName"] = df["productDisplayName"].str.strip()
    df = df[df["productDisplayName"].str.len() > 5]
    df["link"] = df["link"].str.replace("http://", "https://", regex=False)
    return df.sort_values("id").reset_index(drop=True)


def build_groups(df):
    buckets = OrderedDict()
    for row in df.itertuples(index=False):
        brand = extract_brand(row.productDisplayName)
        base = strip_color(row.productDisplayName, row.baseColour)
        key = (brand.lower(), row.gender, row.articleType, base.lower())
        buckets.setdefault(key, []).append(row)

    groups = []
    for key, rows in buckets.items():
        subgroups = []
        for row in rows:
            placed = False
            for sg in subgroups:
                if len(sg) < MAX_COLORS_PER_PRODUCT and all(r.baseColour != row.baseColour for r in sg):
                    sg.append(row)
                    placed = True
                    break
            if not placed:
                subgroups.append([row])
        groups.extend(subgroups)
    return groups


def select_groups(groups, target, seed=42):
    rng = random.Random(seed)
    multi = [g for g in groups if len(g) > 1]
    single = [g for g in groups if len(g) == 1]
    rng.shuffle(multi)
    rng.shuffle(single)
    selected = multi[:target]
    if len(selected) < target:
        selected += single[: target - len(selected)]
    return selected


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--reset", action="store_true")
    args = parser.parse_args()

    df = load_dataset()
    groups = build_groups(df)
    multi_count = sum(1 for g in groups if len(g) > 1)
    print(f"Mẫu hợp lệ: {len(df):,} | Nhóm sản phẩm: {len(groups):,} | Nhóm nhiều màu: {multi_count:,}")

    if not args.dry_run:
        imported = int(run_mysql(f"SELECT COUNT(*) FROM products WHERE slug LIKE '%{SLUG_MARKER}%'") or 0)
        if imported and not args.reset:
            print(f"Đã có {imported} sản phẩm Myntra trong DB. Dùng --reset để nhập lại.")
            return
        if args.reset and imported:
            run_mysql(
                f"DELETE FROM cart_items WHERE product_variant_id IN (SELECT id FROM product_variants WHERE sku LIKE '{SKU_PREFIX}%');"
                f"DELETE FROM wishlists WHERE product_id IN (SELECT id FROM products WHERE slug LIKE '%{SLUG_MARKER}%');"
                f"DELETE FROM products WHERE slug LIKE '%{SLUG_MARKER}%';"
            )
        existing_products = int(run_mysql("SELECT COUNT(*) FROM products"))
        max_ids = run_mysql(
            "SELECT IFNULL(MAX(id),0) FROM products UNION ALL SELECT IFNULL(MAX(id),0) FROM product_images "
            "UNION ALL SELECT IFNULL(MAX(id),0) FROM product_variants UNION ALL SELECT IFNULL(MAX(id),0) FROM brands "
            "UNION ALL SELECT IFNULL(MAX(id),0) FROM categories"
        ).split()
        next_pid, next_img, next_var, next_brand, next_cat = (int(x) + 1 for x in max_ids)
        brand_rows = run_mysql("SELECT id, name, slug FROM brands")
        cat_rows = run_mysql("SELECT id, slug FROM categories")
    else:
        existing_products, next_pid, next_img, next_var, next_brand, next_cat = 30, 1, 1, 1, 1, 1
        brand_rows, cat_rows = "", ""

    target = max(0, TARGET_TOTAL - existing_products)
    selected = select_groups(groups, target)
    print(f"Sản phẩm hiện có: {existing_products} | Sẽ nhập thêm: {len(selected):,} "
          f"(nhiều màu: {sum(1 for g in selected if len(g) > 1):,})")
    if args.dry_run:
        return

    brand_ids, brand_by_slug = {}, {}
    for line in brand_rows.splitlines():
        bid, bname, bslug = line.split("\t", 2)
        brand_ids[bname.lower()] = int(bid)
        brand_by_slug[bslug] = int(bid)
    brand_slugs = set(brand_by_slug)
    cat_ids = {}
    for line in cat_rows.splitlines():
        cid, cslug = line.split("\t", 1)
        cat_ids[cslug] = int(cid)

    sql = ["SET NAMES utf8mb4;", "SET FOREIGN_KEY_CHECKS=1;", "START TRANSACTION;"]

    for slug, (name, desc, icon, _, _) in CATEGORIES.items():
        if slug not in cat_ids:
            cat_ids[slug] = next_cat
            sql.append(
                f"INSERT INTO categories (id, name, slug, description, icon, status) VALUES "
                f"({next_cat}, {q(name)}, {q(slug)}, {q(desc)}, {q(icon)}, 'ACTIVE');"
            )
            next_cat += 1

    new_brands = []
    for group in selected:
        bname = extract_brand(group[0].productDisplayName)
        if bname.lower() not in brand_ids and slugify(bname) in brand_by_slug:
            brand_ids[bname.lower()] = brand_by_slug[slugify(bname)]
        if bname.lower() not in brand_ids:
            bslug = slugify(bname) or f"brand-{next_brand}"
            if bslug in brand_slugs:
                bslug = f"{bslug}-{next_brand}"
            brand_slugs.add(bslug)
            brand_ids[bname.lower()] = next_brand
            new_brands.append(f"({next_brand}, {q(bname)}, {q(bslug)}, NULL, 'ACTIVE')")
            next_brand += 1
    for i in range(0, len(new_brands), 500):
        sql.append("INSERT INTO brands (id, name, slug, logo_url, status) VALUES " + ",".join(new_brands[i:i + 500]) + ";")

    rng = random.Random(2026)
    now = datetime(2026, 12, 1, 10, 0, 0)
    product_rows, image_rows, variant_rows = [], [], []

    for group in selected:
        first = group[0]
        cat_slug, article_vi = ARTICLE_MAP[first.articleType]
        _, _, _, (pmin, pmax), size_kind = CATEGORIES[cat_slug]
        gender_code, gender_vi = GENDER_MAP[first.gender]
        brand = extract_brand(first.productDisplayName)

        name = strip_color(first.productDisplayName, first.baseColour) if len(group) > 1 else first.productDisplayName
        name = name[:200]
        slug = f"{slugify(name)[:180]}{SLUG_MARKER}{first.id}"

        base_price = rng.randint(pmin // 10, pmax // 10) * 10000 - 1000
        discount = None
        if rng.random() < 0.35:
            discount = int(base_price * (1 - rng.choice([0.1, 0.15, 0.2, 0.25, 0.3, 0.4])) // 1000 * 1000)

        colours_vi = ", ".join(COLOR_VI.get(r.baseColour, r.baseColour) for r in group)
        usage_vi = USAGE_VI.get(str(first.usage), "thường ngày")
        season_vi = SEASON_VI.get(str(first.season), "quanh năm")
        description = (f"{article_vi} {gender_vi} {brand} chính hãng, màu {colours_vi}. "
                       f"Phong cách {usage_vi}, phù hợp mùa {season_vi}.")[:255]
        short_desc = f"{article_vi} {gender_vi} {brand} - {colours_vi}"[:255]
        tags = ",".join(dict.fromkeys([first.articleType, first.subCategory, str(first.usage), brand]))[:255]
        created = now - timedelta(days=rng.randint(0, 180), minutes=rng.randint(0, 1440))

        pid = next_pid
        next_pid += 1
        product_rows.append(
            f"({pid}, {cat_ids[cat_slug]}, {brand_ids[brand.lower()]}, {q(name)}, {q(slug)}, {q(description)}, "
            f"{base_price}, {q(discount)}, {q(gender_code)}, 'ACTIVE', {q(created.strftime('%Y-%m-%d %H:%M:%S'))}, "
            f"{q(short_desc)}, {q(tags)}, {rng.randint(0, 800)})"
        )

        sizes = SHOE_SIZES[gender_code] if size_kind == "shoe" else SIZE_SETS[size_kind]
        for order, row in enumerate(group):
            image_rows.append(f"({next_img}, {pid}, {q(row.link)}, {1 if order == 0 else 0}, {order})")
            next_img += 1
            colour_vi = COLOR_VI.get(row.baseColour, row.baseColour)
            for size in sizes:
                sku = f"{SKU_PREFIX}{row.id}-{slugify(size).upper() or 'FS'}"
                variant_rows.append(
                    f"({next_var}, {pid}, {q(size)}, {q(colour_vi)}, {q(sku)}, {rng.randint(0, 80)}, 'ACTIVE')"
                )
                next_var += 1

    def batched(prefix, rows, size=500):
        for i in range(0, len(rows), size):
            sql.append(prefix + ",".join(rows[i:i + size]) + ";")

    batched("INSERT INTO products (id, category_id, brand_id, name, slug, description, base_price, discount_price, "
            "gender, status, created_at, short_description, tags, view_count) VALUES ", product_rows)
    batched("INSERT INTO product_images (id, product_id, image_url, is_primary, display_order) VALUES ", image_rows)
    batched("INSERT INTO product_variants (id, product_id, size, color, sku, stock_quantity, status) VALUES ", variant_rows)
    sql.append("COMMIT;")

    with open(OUTPUT_SQL, "w", encoding="utf-8") as f:
        f.write("\n".join(sql))

    print(f"Đang nhập: {len(product_rows):,} sản phẩm, {len(image_rows):,} ảnh, "
          f"{len(variant_rows):,} biến thể, {len(new_brands):,} thương hiệu mới...")
    run_mysql(sql_file=OUTPUT_SQL)
    total = run_mysql("SELECT COUNT(*) FROM products")
    print(f"Hoàn tất. Tổng số sản phẩm trong DB: {total}")


if __name__ == "__main__":
    main()
