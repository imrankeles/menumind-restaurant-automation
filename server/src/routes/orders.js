const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const { requireRole } = require("../middleware/auth");
const { syncTableStatus } = queries;
const { randomUUID } = require("crypto");
const { validate } = require("../middleware/validation");

router.post("/api/orders", validate("order"), async (req, res) => {
  const { tableToken, items } = req.body;

  if (!tableToken) {
    return res.status(400).json({
      message: "Sipariş için masa QR bilgisi gerekli.",
    });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({
      message: "Sepet boş olduğu için sipariş oluşturulamadı.",
    });
  }

  let databaseClient;

  try {
    databaseClient = await db.transaction();

    const tableResult = await queries.resultOf(
      databaseClient("restaurant_tables")
        .where("qr_token", tableToken)
        .select("id", "table_number", "status")
        .forUpdate(),
    );

    if (tableResult.rowCount === 0) {
      const error = new Error("Geçersiz QR kodu veya masa bulunamadı.");
      error.statusCode = 404;
      throw error;
    }

    const table = tableResult.rows[0];

    const preparedItems = [];
    let totalCents = 0;
    const changedPrices = [];

    for (const item of items) {
      const productId = Number(item.productId);
      const quantity = Number(item.quantity);

      if (
        !Number.isInteger(productId) ||
        !Number.isInteger(quantity) ||
        quantity < 1 ||
        quantity > 20
      ) {
        const error = new Error("Sepette geçersiz ürün veya adet bilgisi var.");
        error.statusCode = 400;
        throw error;
      }

      const productResult = await queries.resultOf(
        queries.getPricedProduct(databaseClient, productId),
      );

      if (productResult.rowCount === 0) {
        const error = new Error("Sepetteki ürünlerden biri artık menüde yok.");
        error.statusCode = 400;
        throw error;
      }

      const product = productResult.rows[0];
      const unitPrice = Number(product.price);
      const unitCents = Math.round(unitPrice * 100);
      if (
        item.expectedUnitPrice != null &&
        Math.round(Number(item.expectedUnitPrice) * 100) !== unitCents
      ) {
        changedPrices.push({ productId, unitPrice });
      }
      const note = typeof item.note === "string" ? item.note.trim().slice(0, 300) : null;

      totalCents += unitCents * quantity;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        note: note || null,
      });
    }

    if (changedPrices.length) {
      await queries.rollback(databaseClient);
      return res.status(409).json({
        message:
          "Sepetteki fiyatlar güncellendi. Yeni toplamı kontrol edip siparişi tekrar gönder.",
        changedPrices,
      });
    }

    const orderResult = await queries.resultOf(
      databaseClient("orders")
        .insert({ restaurant_table_id: table.id, status: "yeni", total_amount: totalCents / 100 })
        .returning(["id", "status", "total_amount", "created_at"]),
    );

    const order = orderResult.rows[0];

    for (const item of preparedItems) {
      await databaseClient("order_items").insert({
        order_id: order.id,
        product_id: item.productId,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        note: item.note,
      });
    }

    await databaseClient("restaurant_tables").where("id", table.id).update({ status: "dolu" });

    await databaseClient.commit();

    res.status(201).json({
      message: "Sipariş başarıyla oluşturuldu.",
      order: {
        id: order.id,
        status: order.status,
        totalAmount: Number(order.total_amount),
        createdAt: order.created_at,
        tableNumber: table.table_number,
        items: preparedItems,
      },
    });
  } catch (error) {
    if (databaseClient) {
      await queries.rollback(databaseClient);
    }

    res.status(error.statusCode || 500).json({
      message: error.message || "Sipariş oluşturulamadı.",
    });
  }
});

router.get("/api/tables/qr/:token/orders", validate("qr"), async (req, res) => {
  try {
    const tableResult = await queries.resultOf(
      db("restaurant_tables").where("qr_token", req.params.token).select("id", "table_number"),
    );

    if (!tableResult.rowCount) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı.",
      });
    }

    const table = tableResult.rows[0];
    const ordersResult = await queries.resultOf(queries.getOrders(table.id));

    res.json({
      tableNumber: table.table_number,
      orders: ordersResult.rows,
    });
  } catch (error) {
    console.error("Müşteri sipariş takibi alınamadı:", error);
    res.status(500).json({
      message: "Sipariş bilgileri alınamadı.",
    });
  }
});

router.get("/api/waiter/orders", requireRole("waiter", "admin"), async (req, res) => {
  try {
    const [orders, tables] = await Promise.all([
      queries.resultOf(queries.getOrders()),
      queries.resultOf(queries.getTableStates(true)),
    ]);

    res.json({ orders: orders.rows, tables: tables.rows });
  } catch (error) {
    res.status(500).json({
      message: "Garson siparişleri getirilemedi.",
    });
  }
});

router.patch("/api/waiter/orders/:id/status", requireRole("waiter", "admin"), validate("orderStatus"), async (req, res) => {
  const nextStatus = String(req.body.status || "");

  const validTransitions = {
    yeni: ["hazırlanıyor", "iptal"],
    hazırlanıyor: ["hazır", "iptal"],
    hazır: ["teslim edildi"],
    "teslim edildi": ["hesap istendi"],
    "hesap istendi": [],
    iptal: [],
    odendi: [],
  };

  try {
    const result = await db.transaction(async (trx) => {
      const order = await trx("orders")
        .where("id", req.params.id)
        .first("id", "restaurant_table_id");
      if (!order) {
        return { status: 404, message: "Sipariş bulunamadı." };
      }

      // Sipariş ve ödeme işlemleri masayı aynı sırada kilitler.
      await trx("restaurant_tables").where("id", order.restaurant_table_id).forUpdate().first("id");
      const currentOrder = await trx("orders").where("id", order.id).forUpdate().first("status");
      const currentStatus = currentOrder.status;
      const allowedNextStatuses = validTransitions[currentStatus] || [];
      if (!allowedNextStatuses.includes(nextStatus)) {
        return {
          status: 409,
          message: `"${currentStatus}" durumundaki sipariş "${nextStatus}" olarak güncellenemez.`,
        };
      }

      const changes = { status: nextStatus };
      if (nextStatus === "iptal") changes.closed_at = trx.fn.now();
      const [updated] = await trx("orders")
        .where("id", order.id)
        .update(changes)
        .returning(["id", "status"]);
      await syncTableStatus(order.restaurant_table_id, trx);
      return { order: updated };
    });
    if (result.status) return res.status(result.status).json({ message: result.message });
    res.json({ message: "Sipariş durumu güncellendi.", order: result.order });
  } catch (error) {
    console.error("Sipariş durumu güncelleme hatası:", error);

    res.status(500).json({
      message: "Sipariş durumu güncellenemedi.",
    });
  }
});
router.get("/api/tables/qr/:token/bill", validate("qr"), async (req, res) => {
  try {
    const tableResult = await queries.resultOf(
      db("restaurant_tables").where("qr_token", req.params.token).select("id", "table_number"),
    );

    if (tableResult.rowCount === 0) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı.",
      });
    }

    const table = tableResult.rows[0];

    const ordersResult = await queries.resultOf(
      db("orders")
        .where({ restaurant_table_id: table.id, status: "hesap istendi" })
        .select("id", "total_amount", "status", "created_at")
        .orderBy("created_at"),
    );

    const orders = ordersResult.rows;
    const totalAmount = orders.reduce((total, order) => total + Number(order.total_amount), 0);

    res.json({
      tableNumber: table.table_number,
      orders,
      totalAmount,
    });
  } catch (error) {
    res.status(500).json({
      message: "Hesap bilgisi getirilemedi.",
    });
  }
});

router.post("/api/tables/qr/:token/request-bill", validate("qr"), async (req, res) => {
  const client = await db.transaction();

  try {
    const tableResult = await queries.resultOf(
      client("restaurant_tables")
        .where("qr_token", req.params.token)
        .select("id", "table_number")
        .forUpdate(),
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    await client("orders")
      .where({ restaurant_table_id: table.id, status: "teslim edildi" })
      .update({ status: "hesap istendi" });

    const ordersResult = await queries.resultOf(
      client("orders")
        .where({ restaurant_table_id: table.id, status: "hesap istendi" })
        .select("id", "total_amount")
        .forUpdate(),
    );

    if (ordersResult.rowCount === 0) {
      throw new Error(
        "Ödemeye hazır sipariş bulunamadı. Önce garsonun siparişi teslim etmesi gerekir.",
      );
    }

    const totalAmount = ordersResult.rows.reduce(
      (total, order) => total + Number(order.total_amount),
      0,
    );

    await client.commit();

    res.json({
      message: "Hesap talebin alındı.",
      tableNumber: table.table_number,
      totalAmount,
      orderCount: ordersResult.rowCount,
    });
  } catch (error) {
    await queries.rollback(client);

    res.status(400).json({
      message: error.message || "Hesap talebi oluşturulamadı.",
    });
  }
});

router.post("/api/tables/qr/:token/demo-payment", validate("payment"), async (req, res) => {
  const cardHolder = String(req.body.cardHolder || "").trim();
  const cardNumber = String(req.body.cardNumber || "").replace(/\s/g, "");
  const expiry = String(req.body.expiry || "").trim();
  const cvv = String(req.body.cvv || "").trim();
  const demoCard = {
    holder: process.env.DEMO_CARD_HOLDER,
    number: process.env.DEMO_CARD_NUMBER,
    expiry: process.env.DEMO_CARD_EXPIRY,
    cvv: process.env.DEMO_CARD_CVV,
  };

  if (Object.values(demoCard).some((value) => !value)) {
    return res.status(503).json({
      message: "Demo ödeme bilgileri sunucuda ayarlanmamış.",
    });
  }

  if (
    cardHolder.toLocaleUpperCase("tr-TR") !== demoCard.holder.toLocaleUpperCase("tr-TR") ||
    cardNumber !== demoCard.number.replace(/\s/g, "") ||
    expiry !== demoCard.expiry ||
    cvv !== demoCard.cvv
  ) {
    return res.status(400).json({
      message:
        "Demo kart bilgileri eşleşmiyor. VS Code'daki server/.env dosyasındaki demo değerleri kullan.",
    });
  }

  const client = await db.transaction();

  try {
    const tableResult = await queries.resultOf(
      client("restaurant_tables")
        .where("qr_token", req.params.token)
        .select("id", "table_number")
        .forUpdate(),
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    const ordersResult = await queries.resultOf(
      client("orders")
        .where({ restaurant_table_id: table.id, status: "hesap istendi" })
        .select("id", "total_amount")
        .forUpdate(),
    );

    if (ordersResult.rowCount === 0) {
      throw new Error("Ödenecek açık hesap bulunamadı.");
    }

    const cardLast4 = cardNumber.slice(-4);
    let totalAmount = 0;

    for (const order of ordersResult.rows) {
      totalAmount += Number(order.total_amount);

      await client("payments").insert({
        order_id: order.id,
        amount: order.total_amount,
        payment_method: "demo_card",
        payment_status: "odendi",
        card_last4: cardLast4,
        payment_reference: `DEMO-${table.table_number}-${order.id}-${randomUUID().slice(0, 8)}`,
      });
    }

    const orderIds = ordersResult.rows.map((order) => order.id);

    await client("orders")
      .whereIn("id", orderIds)
      .update({
        status: "odendi",
        payment_status: "odendi",
        payment_method: "demo_card",
        closed_at: client.fn.now(),
      });

    await syncTableStatus(table.id, client);

    await client.commit();

    res.json({
      message: "Demo ödeme başarıyla tamamlandı.",
      tableNumber: table.table_number,
      totalAmount,
      paidOrderCount: ordersResult.rowCount,
      cardLast4,
    });
  } catch (error) {
    await queries.rollback(client);

    res.status(400).json({
      message: error.message || "Demo ödeme tamamlanamadı.",
    });
  }
});
// -------------------- YÖNETİCİ PANELİ --------------------

module.exports = router;
