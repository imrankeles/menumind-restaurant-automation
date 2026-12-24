const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const QRCode = require("qrcode");
const { networkInterfaces } = require("node:os");
const { requireRole } = require("../middleware/auth");
const { validate } = require("../middleware/validation");

router.get("/api/tables/qr/:token", validate("qr"), async (req, res) => {
  try {
    const result = await queries.resultOf(
      db("restaurant_tables")
        .where("qr_token", req.params.token)
        .select("id", "table_number", "capacity", "status"),
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı.",
      });
    }

    const table = result.rows[0];

    res.json({
      message: "Masa bulundu.",
      table: {
        id: table.id,
        tableNumber: table.table_number,
        capacity: table.capacity,
        status: table.status,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Masa bilgisi getirilemedi.",
    });
  }
});
function getQrLink(req, token) {
  const configuredBase = process.env.QR_BASE_URL?.trim();
  const url = new URL(configuredBase || `${req.protocol}://${req.get("host")}`);

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("QR_BASE_URL bir HTTP veya HTTPS adresi olmalıdır.");
  }

  if (!configuredBase && /^(localhost|127\..*|\[::1\])$/i.test(url.hostname)) {
    const interfaces = Object.entries(networkInterfaces())
      .filter(([name]) => !/vmware|virtual|vethernet|hyper-v|wsl|docker|loopback|bluetooth|vpn|tunnel|tailscale|vbox/i.test(name));
    const wifi = interfaces.filter(([name]) => /wi-?fi|wlan|wireless/i.test(name));
    const ethernet = interfaces.filter(([name]) => /ethernet|^eth|^en/i.test(name));
    const addresses = [...wifi, ...ethernet, ...interfaces].flatMap(([, entries]) => entries);
    const localAddress = addresses.find(({ family, internal, address }) =>
      family === "IPv4" && !internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address),
    );

    if (localAddress) {
      url.hostname = localAddress.address;
    }
  }

  url.pathname = "/";
  url.search = "";
  url.hash = "";
  url.searchParams.set("table", token);
  return url.toString();
}

async function sendTableQrCode(req, res, shouldDownload = false) {
  try {
    const result = await queries.resultOf(
      db("restaurant_tables")
        .where("table_number", req.params.tableNumber)
        .select("table_number", "qr_token"),
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Masa bulunamadı.",
      });
    }

    const table = result.rows[0];

    const qrLink = getQrLink(req, table.qr_token);

    const qrImage = await QRCode.toBuffer(qrLink, {
      type: "png",
      width: 320,
      margin: 2,
      color: {
        dark: "#19372f",
        light: "#fffaf5",
      },
    });

    res.set("Content-Type", "image/png");

    if (shouldDownload) {
      res.set(
        "Content-Disposition",
        `attachment; filename="menumind-masa-${table.table_number}-qr.png"`,
      );
    }

    res.send(qrImage);
  } catch (error) {
    res.status(500).json({
      message: "QR kodu oluşturulamadı.",
    });
  }
}

router.get("/api/tables/:tableNumber/qr-image", validate("tableNumber"), (req, res) => sendTableQrCode(req, res));

router.get("/api/tables/:tableNumber/qr-download", validate("tableNumber"), (req, res) => sendTableQrCode(req, res, true));

router.get("/api/admin/tables", requireRole("admin"), async (req, res) => {
  try {
    const result = await queries.resultOf(queries.getTableStates());

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Yönetici masa listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});

router.get("/api/admin/table-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await queries.resultOf(queries.getTableStates(false, true));

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Masa yönetimi listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});

router.post("/api/admin/tables", requireRole("admin"), validate("table"), async (req, res) => {
  const tableNumber = Number(req.body.tableNumber);
  const capacity = Number(req.body.capacity);

  if (
    !Number.isInteger(tableNumber) ||
    tableNumber <= 0 ||
    !Number.isInteger(capacity) ||
    capacity <= 0
  ) {
    return res.status(400).json({
      message: "Geçerli masa numarası ve kapasite girilmelidir.",
    });
  }

  try {
    const existingTable = await queries.resultOf(
      db("restaurant_tables").where("table_number", tableNumber).select("id"),
    );

    if (existingTable.rowCount) {
      return res.status(409).json({
        message: "Bu masa numarası zaten kayıtlı.",
      });
    }

    const result = await queries.resultOf(
      db("restaurant_tables")
        .insert({ table_number: tableNumber, capacity, status: "bos" })
        .returning(["id", "table_number", "capacity", "status", "qr_token"]),
    );

    res.status(201).json({
      message: `Masa ${tableNumber} oluşturuldu. QR kodu hazır.`,
      table: result.rows[0],
    });
  } catch (error) {
    if (error.code === "23505") return res.status(409).json({ message: "Masa numarası zaten kayıtlı." });
    console.error("Masa ekleme hatası:", error);
    res.status(500).json({
      message: "Masa oluşturulamadı.",
    });
  }
});

router.patch("/api/admin/tables/:id/capacity", requireRole("admin"), validate("capacity"), async (req, res) => {
  const tableId = Number(req.params.id);
  const capacity = Number(req.body.capacity);

  if (!Number.isInteger(tableId) || !Number.isInteger(capacity) || capacity <= 0) {
    return res.status(400).json({
      message: "Geçerli bir kapasite girilmelidir.",
    });
  }

  try {
    const result = await queries.resultOf(
      db("restaurant_tables")
        .where("id", tableId)
        .update({ capacity })
        .returning(["id", "table_number", "capacity", "status"]),
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Masa bulunamadı.",
      });
    }

    res.json({
      message: `Masa ${result.rows[0].table_number} kapasitesi güncellendi.`,
      table: result.rows[0],
    });
  } catch (error) {
    console.error("Masa kapasite güncelleme hatası:", error);
    res.status(500).json({
      message: "Masa kapasitesi güncellenemedi.",
    });
  }
});
// -------------------- KAMPANYA YÖNETİMİ --------------------

module.exports = router;
