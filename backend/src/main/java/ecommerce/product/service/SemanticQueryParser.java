package ecommerce.product.service;

import java.text.Normalizer;
import java.util.*;

/**
 * Phân tích truy vấn tìm kiếm tiếng Việt / tiếng Anh sang các khái niệm thời trang
 * và câu truy vấn tiếng Anh chuẩn để đưa vào Fashion-CLIP + Qdrant.
 */
public final class SemanticQueryParser {

    public record Concept(List<String> terms, String genderCode, String englishTerm) {}

    public record ParsedQuery(List<Concept> concepts, String englishSemanticQuery) {}

    private record PhraseRule(String phraseNoAccent, List<String> terms, String genderCode, String englishTerm) {}

    private static final List<PhraseRule> PHRASE_RULES = buildRules();

    private static final Set<String> STOP_WORDS = Set.of(
            "mau", "cho", "cua", "kieu", "loai", "danh", "hieu", "hang",
            "phong", "cach", "dep", "gia", "re", "chinh", "san", "pham",
            "thoi", "trang", "moi", "nhat", "cao", "cap", "the", "for", "with"
    );

    private SemanticQueryParser() {}

    public static ParsedQuery parse(String rawKeyword) {
        if (rawKeyword == null || rawKeyword.isBlank()) {
            return new ParsedQuery(Collections.emptyList(), "");
        }

        String normalized = normalizeNoAccent(rawKeyword);
        String padded = " " + normalized + " ";

        List<Concept> concepts = new ArrayList<>();
        List<String> englishParts = new ArrayList<>();

        // Match longest Vietnamese/English phrases first
        for (PhraseRule rule : PHRASE_RULES) {
            String needle = " " + rule.phraseNoAccent + " ";
            if (padded.contains(needle)) {
                padded = padded.replace(needle, " ");
                concepts.add(new Concept(rule.terms, rule.genderCode, rule.englishTerm));
                if (rule.englishTerm != null && !rule.englishTerm.isBlank()) {
                    englishParts.add(rule.englishTerm);
                }
            }
        }

        // Remaining tokens (brands, model names, English words, etc.)
        for (String token : padded.trim().split("\\s+")) {
            if (token.isBlank() || STOP_WORDS.contains(token)) {
                continue;
            }
            concepts.add(new Concept(List.of(token), null, token));
            englishParts.add(token);
        }

        // Fallback if everything was stripped as stopwords
        if (concepts.isEmpty()) {
            String trimmed = rawKeyword.trim().toLowerCase(Locale.ROOT);
            concepts.add(new Concept(List.of(trimmed), null, trimmed));
            englishParts.add(trimmed);
        }

        String englishQuery = String.join(" ", new LinkedHashSet<>(englishParts)).trim();
        return new ParsedQuery(concepts, englishQuery);
    }

    public static String normalizeNoAccent(String input) {
        if (input == null) return "";
        String lower = input.toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replace('Đ', 'd');
        String decomposed = Normalizer.normalize(lower, Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "");
        return decomposed.replaceAll("[^a-z0-9\\s.-]", " ")
                .replaceAll("\\s+", " ")
                .trim();
    }

    private static List<PhraseRule> buildRules() {
        List<PhraseRule> rules = new ArrayList<>();

        // --- Gender ---
        rules.add(new PhraseRule("phu nu", List.of("nữ", "women", "woman", "female", "ladies"), "WOMEN", "women"));
        rules.add(new PhraseRule("nu", List.of("nữ", "women", "woman", "female", "ladies"), "WOMEN", "women"));
        rules.add(new PhraseRule("women", List.of("women", "nữ"), "WOMEN", "women"));
        rules.add(new PhraseRule("nam", List.of("nam", "men", "male"), "MEN", "men"));
        rules.add(new PhraseRule("men", List.of("men", "nam"), "MEN", "men"));
        rules.add(new PhraseRule("unisex", List.of("unisex"), "UNISEX", "unisex"));

        // --- Bags & Wallets ---
        rules.add(new PhraseRule("tui deo cheo", List.of("túi đeo chéo", "messenger bag", "crossbody", "bag"), null, "messenger bag"));
        rules.add(new PhraseRule("tui du lich", List.of("túi du lịch", "duffel bag", "trolley", "bag"), null, "duffel bag"));
        rules.add(new PhraseRule("tui laptop", List.of("túi laptop", "laptop bag"), null, "laptop bag"));
        rules.add(new PhraseRule("tui xach", List.of("túi xách", "handbag", "bag", "tote", "clutch"), null, "handbag"));
        rules.add(new PhraseRule("vi cam tay", List.of("ví cầm tay", "clutch"), null, "clutch"));
        rules.add(new PhraseRule("ba lo", List.of("balo", "backpack", "rucksack"), null, "backpack"));
        rules.add(new PhraseRule("balo", List.of("balo", "backpack", "rucksack"), null, "backpack"));
        rules.add(new PhraseRule("tui", List.of("túi", "handbag", "bag", "clutch", "pouch", "backpack"), null, "handbag bag"));
        rules.add(new PhraseRule("vi", List.of("ví", "wallet", "clutch"), null, "wallet"));
        rules.add(new PhraseRule("bop", List.of("ví", "wallet", "clutch"), null, "wallet"));

        // --- Tops & Outerwear ---
        rules.add(new PhraseRule("ao khoac gio", List.of("áo khoác", "jacket", "windbreaker", "rain jacket"), null, "jacket"));
        rules.add(new PhraseRule("ao khoac", List.of("áo khoác", "jacket", "blazer", "coat", "hoodie"), null, "jacket"));
        rules.add(new PhraseRule("ao so mi", List.of("áo sơ mi", "sơ mi", "shirt"), null, "shirt"));
        rules.add(new PhraseRule("so mi", List.of("sơ mi", "shirt"), null, "shirt"));
        rules.add(new PhraseRule("ao thun", List.of("áo thun", "tshirt", "t-shirt", "tee", "polo"), null, "tshirt"));
        rules.add(new PhraseRule("ao phong", List.of("áo thun", "tshirt", "t-shirt", "tee"), null, "tshirt"));
        rules.add(new PhraseRule("ao polo", List.of("polo", "tshirt"), null, "polo tshirt"));
        rules.add(new PhraseRule("ao ni", List.of("áo nỉ", "sweatshirt", "hoodie"), null, "sweatshirt"));
        rules.add(new PhraseRule("ao len", List.of("áo len", "sweater", "pullover"), null, "sweater"));
        rules.add(new PhraseRule("ao kieu", List.of("áo kiểu", "tops", "top", "tunic"), null, "top"));
        rules.add(new PhraseRule("ao gile", List.of("áo gile", "waistcoat"), null, "waistcoat"));
        rules.add(new PhraseRule("ao", List.of("áo", "tshirt", "shirt", "top", "jacket", "sweater", "sweatshirt", "tunic", "polo"), null, "shirt top"));

        // --- Bottoms & Dresses ---
        rules.add(new PhraseRule("quan the thao", List.of("quần thể thao", "track pants", "jogger", "tracksuit"), null, "track pants"));
        rules.add(new PhraseRule("quan jeans", List.of("jeans", "jean", "denim"), null, "jeans"));
        rules.add(new PhraseRule("quan jean", List.of("jeans", "jean", "denim"), null, "jeans"));
        rules.add(new PhraseRule("quan bo", List.of("jeans", "jean", "denim"), null, "jeans"));
        rules.add(new PhraseRule("quan short", List.of("quần short", "shorts", "short"), null, "shorts"));
        rules.add(new PhraseRule("quan dui", List.of("quần short", "shorts", "short"), null, "shorts"));
        rules.add(new PhraseRule("quan lung", List.of("quần lửng", "capris", "capri"), null, "capris"));
        rules.add(new PhraseRule("quan au", List.of("quần âu", "trousers", "trouser"), null, "trousers"));
        rules.add(new PhraseRule("quan tay", List.of("quần âu", "trousers", "trouser"), null, "trousers"));
        rules.add(new PhraseRule("quan kaki", List.of("kaki", "khaki", "trousers", "chino"), null, "khaki trousers"));
        rules.add(new PhraseRule("quan", List.of("quần", "jeans", "trousers", "shorts", "pants", "leggings", "capris"), null, "pants trousers"));
        rules.add(new PhraseRule("chan vay", List.of("chân váy", "skirt"), null, "skirt"));
        rules.add(new PhraseRule("vay lien", List.of("váy liền", "dress"), null, "dress"));
        rules.add(new PhraseRule("vay", List.of("váy", "đầm", "dress", "skirt", "jumpsuit"), null, "dress skirt"));
        rules.add(new PhraseRule("dam", List.of("đầm", "váy", "dress", "jumpsuit"), null, "dress"));

        // --- Footwear ---
        rules.add(new PhraseRule("giay the thao", List.of("giày thể thao", "giày sneaker", "sports shoes", "casual shoes", "sneaker"), null, "sports shoes"));
        rules.add(new PhraseRule("giay chay bo", List.of("giày thể thao", "sports shoes", "running"), null, "running sports shoes"));
        rules.add(new PhraseRule("giay cao got", List.of("giày cao gót", "heels", "heel"), null, "heels"));
        rules.add(new PhraseRule("cao got", List.of("cao gót", "heels", "heel"), null, "heels"));
        rules.add(new PhraseRule("giay tay", List.of("giày tây", "formal shoes"), null, "formal shoes"));
        rules.add(new PhraseRule("giay cong so", List.of("giày tây", "formal shoes"), null, "formal shoes"));
        rules.add(new PhraseRule("giay bet", List.of("giày bệt", "flats", "flat"), null, "flats"));
        rules.add(new PhraseRule("giay", List.of("giày", "shoes", "shoe", "sneaker", "heels", "flats"), null, "shoes"));
        rules.add(new PhraseRule("dep xo ngon", List.of("dép xỏ ngón", "flip flops"), null, "flip flops"));
        rules.add(new PhraseRule("xang dan", List.of("sandal", "sandals"), null, "sandals"));
        rules.add(new PhraseRule("dep", List.of("dép", "flip flops", "sandals", "sandal"), null, "sandals flip flops"));

        // --- Watches, Eyewear, Jewelry, Accessories ---
        rules.add(new PhraseRule("dong ho", List.of("đồng hồ", "watch", "watches"), null, "watch"));
        rules.add(new PhraseRule("kinh mat", List.of("kính mát", "sunglasses"), null, "sunglasses"));
        rules.add(new PhraseRule("kinh ram", List.of("kính mát", "sunglasses"), null, "sunglasses"));
        rules.add(new PhraseRule("kinh", List.of("kính", "sunglasses", "glasses"), null, "sunglasses"));
        rules.add(new PhraseRule("that lung", List.of("thắt lưng", "belt", "belts"), null, "belt"));
        rules.add(new PhraseRule("day nit", List.of("thắt lưng", "belt", "belts"), null, "belt"));
        rules.add(new PhraseRule("mu luoi trai", List.of("mũ lưỡi trai", "cap", "caps"), null, "cap"));
        rules.add(new PhraseRule("mu", List.of("mũ", "nón", "cap", "hat"), null, "cap hat"));
        rules.add(new PhraseRule("non", List.of("nón", "mũ", "cap", "hat"), null, "cap hat"));
        rules.add(new PhraseRule("bong tai", List.of("bông tai", "earring", "earrings"), null, "earrings"));
        rules.add(new PhraseRule("khuyen tai", List.of("bông tai", "earring", "earrings"), null, "earrings"));
        rules.add(new PhraseRule("day chuyen", List.of("dây chuyền", "necklace", "pendant"), null, "necklace"));
        rules.add(new PhraseRule("vong co", List.of("dây chuyền", "necklace", "pendant"), null, "necklace"));
        rules.add(new PhraseRule("vong tay", List.of("vòng tay", "lắc tay", "bracelet", "bangle"), null, "bracelet"));
        rules.add(new PhraseRule("lac tay", List.of("lắc tay", "vòng tay", "bracelet", "bangle"), null, "bracelet"));
        rules.add(new PhraseRule("nhan", List.of("nhẫn", "ring"), null, "ring"));
        rules.add(new PhraseRule("trang suc", List.of("trang sức", "jewellery", "jewelry", "earrings", "necklace", "ring", "bracelet"), null, "jewellery"));
        rules.add(new PhraseRule("ca vat", List.of("cà vạt", "tie", "ties"), null, "tie"));
        rules.add(new PhraseRule("khan", List.of("khăn", "scarf", "scarves", "stole", "muffler"), null, "scarf"));
        rules.add(new PhraseRule("phu kien", List.of("phụ kiện", "accessories", "belt", "cap", "tie", "scarf"), null, "accessories"));

        // --- Colors ---
        rules.add(new PhraseRule("xanh duong", List.of("xanh dương", "blue"), null, "blue"));
        rules.add(new PhraseRule("xanh lam", List.of("xanh dương", "blue"), null, "blue"));
        rules.add(new PhraseRule("xanh navy", List.of("xanh navy", "navy"), null, "navy blue"));
        rules.add(new PhraseRule("xanh la", List.of("xanh lá", "green"), null, "green"));
        rules.add(new PhraseRule("xanh reu", List.of("xanh rêu", "olive", "green"), null, "olive green"));
        rules.add(new PhraseRule("xanh ngoc", List.of("xanh ngọc", "turquoise", "teal"), null, "turquoise"));
        rules.add(new PhraseRule("xanh", List.of("xanh", "blue", "navy", "green", "teal"), null, "blue"));
        rules.add(new PhraseRule("do do", List.of("đỏ đô", "maroon", "burgundy"), null, "maroon"));
        rules.add(new PhraseRule("den", List.of("đen", "black"), null, "black"));
        rules.add(new PhraseRule("trang", List.of("trắng", "white"), null, "white"));
        rules.add(new PhraseRule("do", List.of("đỏ", "red", "maroon", "burgundy"), null, "red"));
        rules.add(new PhraseRule("vang", List.of("vàng", "yellow", "gold", "mustard"), null, "yellow gold"));
        rules.add(new PhraseRule("nau", List.of("nâu", "brown", "tan", "coffee"), null, "brown"));
        rules.add(new PhraseRule("hong", List.of("hồng", "pink", "rose", "peach", "magenta"), null, "pink"));
        rules.add(new PhraseRule("xam", List.of("xám", "grey", "gray", "charcoal"), null, "grey"));
        rules.add(new PhraseRule("ghi", List.of("xám", "grey", "gray"), null, "grey"));
        rules.add(new PhraseRule("tim", List.of("tím", "purple", "lavender", "mauve"), null, "purple"));
        rules.add(new PhraseRule("cam", List.of("cam", "orange"), null, "orange"));
        rules.add(new PhraseRule("bac", List.of("bạc", "silver", "steel"), null, "silver"));
        rules.add(new PhraseRule("kem", List.of("kem", "cream", "beige"), null, "cream"));
        rules.add(new PhraseRule("be", List.of("be", "beige"), null, "beige"));

        // --- Usage / Style ---
        rules.add(new PhraseRule("the thao", List.of("thể thao", "sports", "sport"), null, "sports"));
        rules.add(new PhraseRule("cong so", List.of("công sở", "formal"), null, "formal"));
        rules.add(new PhraseRule("du tiec", List.of("dự tiệc", "party"), null, "party"));
        rules.add(new PhraseRule("di tiec", List.of("dự tiệc", "party"), null, "party"));
        rules.add(new PhraseRule("thuong ngay", List.of("thường ngày", "casual"), null, "casual"));
        rules.add(new PhraseRule("mac nha", List.of("mặc nhà", "lounge", "home"), null, "lounge"));
        rules.add(new PhraseRule("mua he", List.of("hè", "summer"), null, "summer"));
        rules.add(new PhraseRule("mua dong", List.of("đông", "winter"), null, "winter"));

        // Sort longest phrase first so multi-word phrases always match before single words
        rules.sort((a, b) -> Integer.compare(b.phraseNoAccent.length(), a.phraseNoAccent.length()));
        return Collections.unmodifiableList(rules);
    }
}
