const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const text = (value, max, min = 1) => typeof value === "string" && value.trim().length >= min && value.trim().length <= max;
const optionalText = (value, max) => value == null || text(value, max, 0);
const numeric = (value) => (typeof value === "number" || (typeof value === "string" && value.trim() !== "")) && Number.isFinite(Number(value));
const id = (value) => numeric(value) && Number.isInteger(Number(value)) && Number(value) > 0 && Number(value) <= 2147483647;
const amount = (value, min, max) => numeric(value) && Number(value) >= min && Number(value) <= max && Math.abs(Number(value) * 100 - Math.round(Number(value) * 100)) < 0.00001;
const ids = (value) => Array.isArray(value) && value.every(id);
const uuid = (value) => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const email = (value) => text(value, 120) && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
function date(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + "T00:00:00Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function validProduct(b) {
  return isObject(b) && text(b.name, 120) && optionalText(b.description, 10000) &&
    amount(b.price, 0.01, 99999999.99) && id(b.categoryId) && id(b.cuisineId) &&
    (b.allergenIds === undefined || ids(b.allergenIds));
}
const rules = {
  qr: [(req) => uuid(req.params.token), "Geçerli bir masa QR kodu gerekli."],
  tableNumber: [(req) => id(req.params.tableNumber), "Geçerli bir masa numarası gerekli."],
  menu: [(req) => req.query.cuisine === undefined || text(req.query.cuisine, 80, 0), "Geçerli bir mutfak seç."],
  chat: [(req) => isObject(req.body) && text(req.body.message, 4000), "1–4000 karakter arasında bir mesaj yaz."],
  login: [(req) => isObject(req.body) && email(req.body.email) && typeof req.body.password === "string" && req.body.password.length > 0 && req.body.password.length <= 128, "Geçerli e-posta ve şifre gerekli."],
  order: [(req) => isObject(req.body) && uuid(req.body.tableToken) && Array.isArray(req.body.items) && req.body.items.length > 0 && req.body.items.every((item) => isObject(item) && id(item.productId) && id(item.quantity) && Number(item.quantity) <= 20 && optionalText(item.note, 300) && (item.expectedUnitPrice == null || amount(item.expectedUnitPrice, 0, 99999999.99))), "Masa, ürün, adet veya fiyat bilgisi geçersiz."],
  orderStatus: [(req) => id(req.params.id) && isObject(req.body) && ["yeni", "hazırlanıyor", "hazır", "teslim edildi", "hesap istendi", "odendi", "iptal"].includes(req.body.status), "Geçerli bir sipariş ve durum gerekli."],
  payment: [(req) => uuid(req.params.token) && isObject(req.body) && text(req.body.cardHolder, 120) && typeof req.body.cardNumber === "string" && /^\d{16}$/.test(req.body.cardNumber.replace(/\s/g, "")) && typeof req.body.expiry === "string" && /^(0[1-9]|1[0-2])\/\d{2}$/.test(req.body.expiry.trim()) && typeof req.body.cvv === "string" && /^\d{3,4}$/.test(req.body.cvv.trim()), "Demo kart bilgileri eksik veya geçersiz."],
  availability: [(req) => id(req.params.id) && isObject(req.body) && typeof req.body.isAvailable === "boolean", "Geçerli ürün ve satış durumu gerekli."],
  product: [(req) => validProduct(req.body), "Ürün adı, fiyat, kategori, mutfak veya alerjen bilgisi geçersiz."],
  productEdit: [(req) => id(req.params.id) && validProduct(req.body), "Ürün bilgilerini doğru gir."],
  productId: [(req) => id(req.params.id), "Geçerli bir ürün seç."],
  table: [(req) => isObject(req.body) && id(req.body.tableNumber) && id(req.body.capacity), "Geçerli masa numarası ve kapasitesi gerekli."],
  capacity: [(req) => id(req.params.id) && isObject(req.body) && id(req.body.capacity), "Geçerli masa ve kapasite gerekli."],
  campaign: [(req) => {
    const b = req.body;
    if (!isObject(b) || !text(b.name, 120) || !optionalText(b.description, 10000) ||
        !amount(b.discountPercent, 0.01, 100) || !date(b.startDate) || !date(b.endDate) || b.endDate < b.startDate) return false;
    const scope = b.appliesTo || "all";
    if (scope === "all") return true;
    if (scope === "cuisine") return id(b.cuisineId);
    if (scope === "category") return id(b.categoryId);
    return scope === "products" && ids(b.productIds) && b.productIds.length > 0;
  }, "Kampanya adı, tarih, indirim veya kapsam bilgisi geçersiz."],
  campaignStatus: [(req) => id(req.params.id) && isObject(req.body) && typeof req.body.isActive === "boolean", "Geçerli kampanya ve durum gerekli."],
  staff: [(req) => {
    const b = req.body;
    return isObject(b) && text(b.firstName, 100) && text(b.lastName, 100) &&
      (b.firstName.trim() + " " + b.lastName.trim()).replace(/\s+/g, " ").length <= 100 &&
      email(b.email) && (b.phone === undefined || b.phone === "" || (typeof b.phone === "string" && /^05\d{9}$/.test(b.phone.trim()))) &&
      ["waiter", "admin"].includes(b.role) && typeof b.password === "string" && b.password.length >= 6 && b.password.length <= 128;
  }, "Personel adı, e-posta, telefon, rol veya şifre bilgisi geçersiz."],
};

function validate(name) {
  const [check, message] = rules[name];
  return (req, res, next) => {
    if (!check(req)) return res.status(400).json({ message });
    next();
  };
}
function validateProductImage(req, res, next) {
  const image = req.body.image;
  if (image === undefined) return next();

  const match = typeof image === "string" && /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(image);
  if (match) {
    const content = Buffer.from(match[2], "base64");
    const mime = match[1];
    const validSignature =
      (mime === "image/jpeg" && content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) ||
      (mime === "image/png" && content.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
      (mime === "image/webp" && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP");
    if (content.length <= 2 * 1024 * 1024 && content.toString("base64") === match[2] && validSignature) {
      req.productImage = { content_type: mime, content };
      return next();
    }
  }
  return res.status(400).json({ message: "En fazla 2 MB boyutunda geçerli bir JPG, PNG veya WebP görseli yükle." });
}

module.exports = { validate, validateProductImage };
