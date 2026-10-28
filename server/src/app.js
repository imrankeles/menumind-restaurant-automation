const express = require("express");
const cors = require("cors");
const path = require("path");
const OpenAI = require("openai");
const pool = require("./db");
const QRCode = require("qrcode");
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const bcrypt = require("bcryptjs");
const { randomUUID } = require("crypto");

const app = express();
app.use(
  session({
    store: new PgSession({
      pool,
      tableName: "user_sessions",
      createTableIfMissing: true
    }),
    name: "menumind.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: false,
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

app.use(cors());
app.use(express.json());

app.use(express.static(path.join(__dirname, "../../client")));

async function getMenuProducts(cuisine = "") {
  const values = [];
  let cuisineFilter = "";

  if (cuisine) {
    values.push(cuisine);
    cuisineFilter = "AND cuisines.name = $1";
  }

  const result = await pool.query(
    `
      SELECT
        products.id,
        products.name,
        categories.name AS category,
        cuisines.name AS cuisine,
        products.price,
        products.description,
        COALESCE(
          json_agg(DISTINCT allergens.name)
          FILTER (WHERE allergens.id IS NOT NULL),
          '[]'::json
        ) AS allergens
      FROM products
      JOIN categories ON categories.id = products.category_id
      JOIN cuisines ON cuisines.id = products.cuisine_id
      LEFT JOIN product_allergens
        ON product_allergens.product_id = products.id
      LEFT JOIN allergens
        ON allergens.id = product_allergens.allergen_id
      WHERE products.is_available = TRUE
      ${cuisineFilter}
      GROUP BY
        products.id,
        categories.name,
        cuisines.name
      ORDER BY products.id;
    `,
    values
  );

  return result.rows;
}

function parseAiAnswer(text) {
  const cleanedText = text
    .replace(/^```json/i, "")
    .replace(/^```/i, "")
    .replace(/```$/i, "")
    .trim();

  try {
    const result = JSON.parse(cleanedText);

    return {
      reply: String(result.reply || "Sana yardımcı olabilirim."),
      productIds: Array.isArray(result.productIds)
        ? result.productIds.map(Number)
        : [],
    };
  } catch {
    return {
      reply: text || "Şu anda yanıt oluşturamadım. Tekrar deneyebilirsin.",
      productIds: [],
    };
  }
}
app.get("/api/tables/qr/:token", async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          id,
          table_number,
          capacity,
          status
        FROM restaurant_tables
        WHERE qr_token = $1
      `,
      [req.params.token]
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
app.get("/api/tables/:tableNumber/qr-image", async (req, res) => {
  try {
    const result = await pool.query(
      `
        SELECT
          table_number,
          qr_token
        FROM restaurant_tables
        WHERE table_number = $1
      `,
      [req.params.tableNumber]
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        message: "Masa bulunamadı.",
      });
    }

    const table = result.rows[0];

    const qrLink =
      `${req.protocol}://${req.get("host")}` +
      `/?table=${table.qr_token}`;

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
    res.send(qrImage);
  } catch (error) {
    res.status(500).json({
      message: "QR kodu oluşturulamadı.",
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({
    message: "MenuMind API calisiyor",
    status: "ok",
  });
});

app.get("/api/database-check", async (req, res) => {
  try {
    const result = await pool.query("SELECT NOW() AS current_time");

    res.json({
      message: "PostgreSQL baglantisi basarili",
      currentTime: result.rows[0].current_time,
    });
  } catch (error) {
    res.status(500).json({
      message: "PostgreSQL baglantisi kurulamadi",
    });
  }
});

app.get("/api/cuisines", async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT id, name FROM cuisines ORDER BY id"
    );

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({
      message: "Mutfaklar getirilemedi.",
    });
  }
});

app.get("/api/menu", async (req, res) => {
  try {
    const products = await getMenuProducts(req.query.cuisine || "");
    res.json(products);
  } catch (error) {
    res.status(500).json({
      message: "Menü ürünleri getirilemedi.",
    });
  }
});

app.post("/api/chat", async (req, res) => {
  const message = req.body.message?.trim();

  if (!message) {
    return res.status(400).json({
      message: "Lütfen bir mesaj yaz.",
    });
  }

  try {
    const products = await getMenuProducts();

    const menuContext = products.map((product) => ({
      id: product.id,
      name: product.name,
      cuisine: product.cuisine,
      category: product.category,
      price: product.price,
      description: product.description,
      allergens: product.allergens,
    }));

    const response = await openai.responses.create({
      model: process.env.OPENAI_MODEL || "gpt-5.6-luna",
      instructions: `
Sen MenuMind isimli bir restoranın Türkçe konuşan menü asistanısın.

Görevin müşterinin doğal dilde yazdığı isteği anlamak ve SADECE aşağıdaki gerçek menü ürünlerini kullanarak yardımcı olmaktır.

Kurallar:
- Türkçe, sıcak, kısa ve yardımcı bir üslupla cevap ver.
- Kullanıcı ne yazarsa yazsın isteğini anlamaya çalış.
- Menüde olmayan bir ürün istenirse, ürünün menüde olmadığını açıkça söyle.
- Menüde yoksa, benzer veya isteğe uygun gerçek ürünleri öner.
- Alerjen sorularında yalnızca menü bilgisinde yer alan alerjenleri kullan.
- Kesin sağlık veya alerji güvenliği garantisi verme; şüpheli alerjilerde restoran personeline danışmasını öner.
- En fazla 3 ürün öner.
- Sadece aşağıdaki menüdeki id değerlerini kullan.
- Kullanıcı genel bir soru sorarsa, yine restoran ve menü bağlamında nazikçe yanıt ver.
- Yanıtını SADECE geçerli JSON biçiminde üret. Markdown, açıklama veya kod bloğu ekleme.

Yanıt biçimi:
{
  "reply": "Müşteriye verilecek Türkçe cevap",
  "productIds": [1, 2]
}

Güncel menü:
${JSON.stringify(menuContext)}
      `,
      input: message,
    });

    const aiAnswer = parseAiAnswer(response.output_text);

    const recommendedProducts = aiAnswer.productIds
      .slice(0, 3)
      .map((id) => products.find((product) => product.id === id))
      .filter(Boolean);

    res.json({
      reply: aiAnswer.reply,
      recommendations: recommendedProducts,
    });
  } catch (error) {
    console.error("Yapay zeka hatasi:", error.message);

    res.status(500).json({
      message:
        "Asistan şu anda yanıt veremiyor. Lütfen birkaç saniye sonra tekrar dene.",
    });
  }
});
app.post("/api/orders", async (req, res) => {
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
    databaseClient = await pool.connect();

    await databaseClient.query("BEGIN");

    const tableResult = await databaseClient.query(
      `
        SELECT id, table_number, status
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [tableToken]
    );

    if (tableResult.rowCount === 0) {
      const error = new Error("Geçersiz QR kodu veya masa bulunamadı.");
      error.statusCode = 404;
      throw error;
    }

    const table = tableResult.rows[0];

    const preparedItems = [];
    let totalAmount = 0;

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

      const productResult = await databaseClient.query(
        `
          SELECT id, name, price
          FROM products
          WHERE id = $1
            AND is_available = TRUE
        `,
        [productId]
      );

      if (productResult.rowCount === 0) {
        const error = new Error("Sepetteki ürünlerden biri artık menüde yok.");
        error.statusCode = 400;
        throw error;
      }

      const product = productResult.rows[0];
      const unitPrice = Number(product.price);
      const note =
        typeof item.note === "string" ? item.note.trim().slice(0, 300) : null;

      totalAmount += unitPrice * quantity;

      preparedItems.push({
        productId: product.id,
        productName: product.name,
        quantity,
        unitPrice,
        note: note || null,
      });
    }

    const orderResult = await databaseClient.query(
      `
        INSERT INTO orders (
          restaurant_table_id,
          status,
          total_amount
        )
        VALUES ($1, 'yeni', $2)
        RETURNING id, status, total_amount, created_at
      `,
      [table.id, totalAmount]
    );

    const order = orderResult.rows[0];

    for (const item of preparedItems) {
      await databaseClient.query(
        `
          INSERT INTO order_items (
            order_id,
            product_id,
            quantity,
            unit_price,
            note
          )
          VALUES ($1, $2, $3, $4, $5)
        `,
        [
          order.id,
          item.productId,
          item.quantity,
          item.unitPrice,
          item.note,
        ]
      );
    }

    await databaseClient.query(
      `
        UPDATE restaurant_tables
        SET status = 'dolu'
        WHERE id = $1
      `,
      [table.id]
    );

    await databaseClient.query("COMMIT");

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
      await databaseClient.query("ROLLBACK");
    }

    res.status(error.statusCode || 500).json({
      message: error.message || "Sipariş oluşturulamadı.",
    });
  } finally {
    if (databaseClient) {
      databaseClient.release();
    }
  }
});
function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.session.user) {
      return res.status(401).json({
        message: "Bu işlem için giriş yapmalısın."
      });
    }

    if (!allowedRoles.includes(req.session.user.role)) {
      return res.status(403).json({
        message: "Bu sayfaya erişim yetkin yok."
      });
    }

    next();
  };
}

app.post("/api/auth/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!email || !password) {
    return res.status(400).json({
      message: "E-posta ve şifre zorunludur."
    });
  }

  try {
    const result = await pool.query(
      `
        SELECT
          users.id,
          users.full_name,
          users.email,
          users.password_hash,
          roles.name AS role
        FROM users
        JOIN roles ON roles.id = users.role_id
        WHERE LOWER(users.email) = $1
      `,
      [email]
    );

    if (result.rowCount === 0) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı."
      });
    }

    const user = result.rows[0];
    const passwordMatches = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        message: "E-posta veya şifre hatalı."
      });
    }

    req.session.user = {
      id: user.id,
      fullName: user.full_name,
      email: user.email,
      role: user.role
    };

    res.json({
      message: "Giriş başarılı.",
      user: req.session.user
    });
  } catch (error) {
    res.status(500).json({
      message: "Giriş işlemi sırasında bir hata oluştu."
    });
  }
});

app.get("/api/auth/me", (req, res) => {
  res.json({
    user: req.session.user || null
  });
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        message: "Çıkış yapılamadı."
      });
    }

    res.clearCookie("menumind.sid");
    res.json({
      message: "Çıkış yapıldı."
    });
  });
});
app.get(
  "/api/waiter/orders",
  requireRole("waiter", "admin"),
  async (req, res) => {
    try {
      const result = await pool.query(`
        SELECT
          orders.id,
          orders.status,
          orders.total_amount,
          orders.created_at,
          restaurant_tables.table_number,
          COALESCE(
            json_agg(
              json_build_object(
                'name', products.name,
                'quantity', order_items.quantity,
                'note', order_items.note
              )
            ) FILTER (WHERE order_items.id IS NOT NULL),
            '[]'
          ) AS items
        FROM orders
        JOIN restaurant_tables
          ON restaurant_tables.id = orders.restaurant_table_id
        LEFT JOIN order_items
          ON order_items.order_id = orders.id
        LEFT JOIN products
          ON products.id = order_items.product_id
        GROUP BY
          orders.id,
          orders.status,
          orders.total_amount,
          orders.created_at,
          restaurant_tables.table_number
        ORDER BY
          CASE orders.status
            WHEN 'yeni' THEN 1
            WHEN 'hazırlanıyor' THEN 2
            WHEN 'hazır' THEN 3
            WHEN 'teslim edildi' THEN 4
            ELSE 5
          END,
          orders.created_at ASC;
      `);

      res.json({ orders: result.rows });
    } catch (error) {
      res.status(500).json({
        message: "Garson siparişleri getirilemedi."
      });
    }
  }
);

app.patch(
  "/api/waiter/orders/:id/status",
  requireRole("waiter", "admin"),
  async (req, res) => {
    const nextStatus = String(req.body.status || "");

    const validTransitions = {
      yeni: ["hazırlanıyor", "iptal"],
      hazırlanıyor: ["hazır", "iptal"],
      hazır: ["teslim edildi"],
      "teslim edildi": ["hesap istendi"],
      "hesap istendi": [],
      iptal: [],
      odendi: []
    };

    try {
      const currentOrder = await pool.query(
        `SELECT id, status FROM orders WHERE id = $1`,
        [req.params.id]
      );

      if (currentOrder.rowCount === 0) {
        return res.status(404).json({
          message: "Sipariş bulunamadı."
        });
      }

      const currentStatus = currentOrder.rows[0].status;
      const allowedNextStatuses = validTransitions[currentStatus] || [];

      if (!allowedNextStatuses.includes(nextStatus)) {
        return res.status(409).json({
          message: `"${currentStatus}" durumundaki sipariş "${nextStatus}" olarak güncellenemez.`
        });
      }

      const result = await pool.query(
        `
          UPDATE orders
          SET
            status = $1::varchar,
            closed_at = CASE
              WHEN $1::varchar = 'iptal' THEN CURRENT_TIMESTAMP
              ELSE closed_at
            END
          WHERE id = $2
          RETURNING id, status
        `,
        [nextStatus, req.params.id]
      );

      res.json({
        message: "Sipariş durumu güncellendi.",
        order: result.rows[0]
      });
    } catch (error) {
      console.error("Sipariş durumu güncelleme hatası:", error);

      res.status(500).json({
        message: "Sipariş durumu güncellenemedi."
      });
    }
  }
);
app.get("/api/tables/qr/:token/bill", async (req, res) => {
  try {
    const tableResult = await pool.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      return res.status(404).json({
        message: "Geçersiz QR kodu veya masa bulunamadı."
      });
    }

    const table = tableResult.rows[0];

    const ordersResult = await pool.query(
      `
        SELECT id, total_amount, status, created_at
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        ORDER BY created_at ASC
      `,
      [table.id]
    );

    const orders = ordersResult.rows;
    const totalAmount = orders.reduce(
      (total, order) => total + Number(order.total_amount),
      0
    );

    res.json({
      tableNumber: table.table_number,
      orders,
      totalAmount
    });
  } catch (error) {
    res.status(500).json({
      message: "Hesap bilgisi getirilemedi."
    });
  }
});

app.post("/api/tables/qr/:token/request-bill", async (req, res) => {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tableResult = await client.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    await client.query(
      `
        UPDATE orders
        SET status = 'hesap istendi'
        WHERE restaurant_table_id = $1
          AND status = 'teslim edildi'
      `,
      [table.id]
    );

    const ordersResult = await client.query(
      `
        SELECT id, total_amount
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        FOR UPDATE
      `,
      [table.id]
    );

    if (ordersResult.rowCount === 0) {
      throw new Error(
        "Ödemeye hazır sipariş bulunamadı. Önce garsonun siparişi teslim etmesi gerekir."
      );
    }

    const totalAmount = ordersResult.rows.reduce(
      (total, order) => total + Number(order.total_amount),
      0
    );

    await client.query("COMMIT");

    res.json({
      message: "Hesap talebin alındı.",
      tableNumber: table.table_number,
      totalAmount,
      orderCount: ordersResult.rowCount
    });
  } catch (error) {
    await client.query("ROLLBACK");

    res.status(400).json({
      message: error.message || "Hesap talebi oluşturulamadı."
    });
  } finally {
    client.release();
  }
});

app.post("/api/tables/qr/:token/demo-payment", async (req, res) => {
  const cardHolder = String(req.body.cardHolder || "").trim();
  const cardNumber = String(req.body.cardNumber || "").replace(/\s/g, "");
  const expiry = String(req.body.expiry || "").trim();
  const cvv = String(req.body.cvv || "").trim();

  if (
    cardHolder.length < 3 ||
    !/^\d{16}$/.test(cardNumber) ||
    !/^\d{2}\/\d{2}$/.test(expiry) ||
    !/^\d{3,4}$/.test(cvv)
  ) {
    return res.status(400).json({
      message: "Demo kart bilgilerini kontrol et."
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const tableResult = await client.query(
      `
        SELECT id, table_number
        FROM restaurant_tables
        WHERE qr_token = $1
        FOR UPDATE
      `,
      [req.params.token]
    );

    if (tableResult.rowCount === 0) {
      throw new Error("Geçersiz QR kodu veya masa bulunamadı.");
    }

    const table = tableResult.rows[0];

    const ordersResult = await client.query(
      `
        SELECT id, total_amount
        FROM orders
        WHERE restaurant_table_id = $1
          AND status = 'hesap istendi'
        FOR UPDATE
      `,
      [table.id]
    );

    if (ordersResult.rowCount === 0) {
      throw new Error("Ödenecek açık hesap bulunamadı.");
    }

    const cardLast4 = cardNumber.slice(-4);
    let totalAmount = 0;

    for (const order of ordersResult.rows) {
      totalAmount += Number(order.total_amount);

      await client.query(
        `
          INSERT INTO payments (
            order_id,
            amount,
            payment_method,
            payment_status,
            card_last4,
            payment_reference
          )
          VALUES ($1, $2, 'demo_card', 'odendi', $3, $4)
        `,
        [
          order.id,
          order.total_amount,
          cardLast4,
          `DEMO-${table.table_number}-${order.id}-${randomUUID().slice(0, 8)}`
        ]
      );
    }

    const orderIds = ordersResult.rows.map((order) => order.id);

    await client.query(
      `
        UPDATE orders
        SET
          status = 'odendi',
          payment_status = 'odendi',
          payment_method = 'demo_card',
          closed_at = CURRENT_TIMESTAMP
        WHERE id = ANY($1::int[])
      `,
      [orderIds]
    );

    await client.query(
      `
        UPDATE restaurant_tables
        SET status = 'bos'
        WHERE id = $1
      `,
      [table.id]
    );

    await client.query("COMMIT");

    res.json({
      message: "Demo ödeme başarıyla tamamlandı.",
      tableNumber: table.table_number,
      totalAmount,
      paidOrderCount: ordersResult.rowCount,
      cardLast4
    });
  } catch (error) {
    await client.query("ROLLBACK");

    res.status(400).json({
      message: error.message || "Demo ödeme tamamlanamadı."
    });
  } finally {
    client.release();
  }
});
// -------------------- YÖNETİCİ PANELİ --------------------

app.get("/api/admin/dashboard", requireRole("admin"), async (req, res) => {
  try {
    const [orderSummaryResult, tableSummaryResult, revenueResult, recentOrdersResult] =
      await Promise.all([
        pool.query(`
          SELECT
            COUNT(*) FILTER (WHERE status = 'yeni')::integer AS new_orders,
            COUNT(*) FILTER (WHERE status = 'hazırlanıyor')::integer AS preparing_orders,
            COUNT(*) FILTER (WHERE status = 'hazır')::integer AS ready_orders,
            COUNT(*) FILTER (WHERE status = 'hesap istendi')::integer AS bill_requested_orders,
            COUNT(*) FILTER (
              WHERE status NOT IN ('iptal', 'odendi')
            )::integer AS active_orders,
            COUNT(*)::integer AS total_orders
          FROM orders
        `),

        pool.query(`
          SELECT
            status,
            COUNT(*)::integer AS count
          FROM restaurant_tables
          GROUP BY status
        `),

        pool.query(`
          SELECT COALESCE(SUM(amount), 0) AS total_revenue
          FROM payments
          WHERE payment_status = 'odendi'
        `),

        pool.query(`
          SELECT
            orders.id,
            orders.status,
            orders.total_amount,
            orders.created_at,
            restaurant_tables.table_number
          FROM orders
          JOIN restaurant_tables
            ON restaurant_tables.id = orders.restaurant_table_id
          ORDER BY orders.created_at DESC
          LIMIT 8
        `),
      ]);

    const tableSummary = {
      bos: 0,
      dolu: 0,
      rezerve: 0,
    };

    tableSummaryResult.rows.forEach((table) => {
      tableSummary[table.status] = Number(table.count);
    });

    res.json({
      orderSummary: orderSummaryResult.rows[0],
      tableSummary,
      totalRevenue: revenueResult.rows[0].total_revenue,
      recentOrders: recentOrdersResult.rows,
    });
  } catch (error) {
    console.error("Yönetici özet hatası:", error);
    res.status(500).json({
      message: "Yönetici paneli verileri alınamadı.",
    });
  }
});

app.get("/api/admin/products", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        products.description,
        products.price,
        products.is_available,
        categories.name AS category,
        cuisines.name AS cuisine
      FROM products
      LEFT JOIN categories
        ON categories.id = products.category_id
      LEFT JOIN cuisines
        ON cuisines.id = products.cuisine_id
      ORDER BY cuisines.name, categories.name, products.name
    `);

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Yönetici ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

app.patch(
  "/api/admin/products/:id/availability",
  requireRole("admin"),
  async (req, res) => {
    const productId = Number(req.params.id);
    const { isAvailable } = req.body;

    if (!Number.isInteger(productId) || typeof isAvailable !== "boolean") {
      return res.status(400).json({
        message: "Geçerli ürün ve satış durumu gönderilmelidir.",
      });
    }

    try {
      const result = await pool.query(
        `
          UPDATE products
          SET is_available = $1::boolean
          WHERE id = $2::integer
          RETURNING id, name, is_available
        `,
        [isAvailable, productId]
      );

      if (!result.rowCount) {
        return res.status(404).json({
          message: "Ürün bulunamadı.",
        });
      }

      res.json({
        message: "Ürünün satış durumu güncellendi.",
        product: result.rows[0],
      });
    } catch (error) {
      console.error("Ürün satış durumu güncelleme hatası:", error);
      res.status(500).json({
        message: "Ürün satış durumu güncellenemedi.",
      });
    }
  }
);

app.get("/api/admin/tables", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        restaurant_tables.id,
        restaurant_tables.table_number,
        restaurant_tables.capacity,
        restaurant_tables.status,
        COUNT(orders.id) FILTER (
          WHERE orders.status NOT IN ('iptal', 'odendi')
        )::integer AS active_orders
      FROM restaurant_tables
      LEFT JOIN orders
        ON orders.restaurant_table_id = restaurant_tables.id
      GROUP BY
        restaurant_tables.id,
        restaurant_tables.table_number,
        restaurant_tables.capacity,
        restaurant_tables.status
      ORDER BY restaurant_tables.table_number
    `);

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Yönetici masa listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});
// -------------------- GELİŞMİŞ ÜRÜN YÖNETİMİ --------------------

app.get("/api/admin/product-form-data", requireRole("admin"), async (req, res) => {
  try {
    const [categoriesResult, cuisinesResult, allergensResult] = await Promise.all([
      pool.query(`SELECT id, name FROM categories ORDER BY name`),
      pool.query(`SELECT id, name FROM cuisines ORDER BY name`),
      pool.query(`SELECT id, name FROM allergens ORDER BY name`),
    ]);

    res.json({
      categories: categoriesResult.rows,
      cuisines: cuisinesResult.rows,
      allergens: allergensResult.rows,
    });
  } catch (error) {
    console.error("Ürün form verileri hatası:", error);
    res.status(500).json({
      message: "Ürün form bilgileri alınamadı.",
    });
  }
});

app.get("/api/admin/product-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        products.id,
        products.name,
        products.description,
        products.price,
        products.is_available,
        products.category_id,
        products.cuisine_id,
        categories.name AS category,
        cuisines.name AS cuisine,
        COALESCE(
          json_agg(
            DISTINCT jsonb_build_object(
              'id', allergens.id,
              'name', allergens.name
            )
          ) FILTER (WHERE allergens.id IS NOT NULL),
          '[]'
        ) AS allergens
      FROM products
      LEFT JOIN categories
        ON categories.id = products.category_id
      LEFT JOIN cuisines
        ON cuisines.id = products.cuisine_id
      LEFT JOIN product_allergens
        ON product_allergens.product_id = products.id
      LEFT JOIN allergens
        ON allergens.id = product_allergens.allergen_id
      GROUP BY
        products.id,
        categories.name,
        cuisines.name
      ORDER BY products.id DESC
    `);

    res.json({ products: result.rows });
  } catch (error) {
    console.error("Gelişmiş ürün listesi hatası:", error);
    res.status(500).json({
      message: "Ürünler alınamadı.",
    });
  }
});

app.post("/api/admin/products", requireRole("admin"), async (req, res) => {
  const {
    name,
    description,
    price,
    categoryId,
    cuisineId,
    allergenIds = [],
  } = req.body;

  const cleanName = String(name || "").trim();
  const numericPrice = Number(price);
  const numericCategoryId = Number(categoryId);
  const numericCuisineId = Number(cuisineId);

  if (
    !cleanName ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    !Number.isInteger(numericCategoryId) ||
    !Number.isInteger(numericCuisineId)
  ) {
    return res.status(400).json({
      message: "Ürün adı, fiyatı, kategori ve mutfak bilgisi zorunludur.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query(
      `
        INSERT INTO products (
          name,
          description,
          price,
          category_id,
          cuisine_id,
          is_available
        )
        VALUES ($1, $2, $3, $4, $5, true)
        RETURNING id, name
      `,
      [
        cleanName,
        String(description || "").trim() || null,
        numericPrice,
        numericCategoryId,
        numericCuisineId,
      ]
    );

    const product = productResult.rows[0];
    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId))
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client.query(
        `
          INSERT INTO product_allergens (product_id, allergen_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `,
        [product.id, allergenId]
      );
    }

    await client.query("COMMIT");

    res.status(201).json({
      message: "Yeni ürün başarıyla eklendi.",
      product,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Ürün ekleme hatası:", error);
    res.status(500).json({
      message: "Ürün eklenemedi.",
    });
  } finally {
    client.release();
  }
});

app.put("/api/admin/products/:id", requireRole("admin"), async (req, res) => {
  const productId = Number(req.params.id);

  const {
    name,
    description,
    price,
    categoryId,
    cuisineId,
    allergenIds = [],
  } = req.body;

  const cleanName = String(name || "").trim();
  const numericPrice = Number(price);
  const numericCategoryId = Number(categoryId);
  const numericCuisineId = Number(cuisineId);

  if (
    !Number.isInteger(productId) ||
    !cleanName ||
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    !Number.isInteger(numericCategoryId) ||
    !Number.isInteger(numericCuisineId)
  ) {
    return res.status(400).json({
      message: "Ürün bilgilerini eksiksiz ve doğru gir.",
    });
  }

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const productResult = await client.query(
      `
        UPDATE products
        SET
          name = $1,
          description = $2,
          price = $3,
          category_id = $4,
          cuisine_id = $5
        WHERE id = $6
        RETURNING id, name
      `,
      [
        cleanName,
        String(description || "").trim() || null,
        numericPrice,
        numericCategoryId,
        numericCuisineId,
        productId,
      ]
    );

    if (!productResult.rowCount) {
      await client.query("ROLLBACK");
      return res.status(404).json({
        message: "Düzenlenecek ürün bulunamadı.",
      });
    }

    await client.query(
      `DELETE FROM product_allergens WHERE product_id = $1`,
      [productId]
    );

    const uniqueAllergenIds = [
      ...new Set(
        allergenIds
          .map((allergenId) => Number(allergenId))
          .filter((allergenId) => Number.isInteger(allergenId))
      ),
    ];

    for (const allergenId of uniqueAllergenIds) {
      await client.query(
        `
          INSERT INTO product_allergens (product_id, allergen_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
        `,
        [productId, allergenId]
      );
    }

    await client.query("COMMIT");

    res.json({
      message: "Ürün bilgileri güncellendi.",
      product: productResult.rows[0],
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Ürün düzenleme hatası:", error);
    res.status(500).json({
      message: "Ürün güncellenemedi.",
    });
  } finally {
    client.release();
  }
});

app.delete("/api/admin/products/:id", requireRole("admin"), async (req, res) => {
  const productId = Number(req.params.id);

  if (!Number.isInteger(productId)) {
    return res.status(400).json({
      message: "Geçerli bir ürün seçilmelidir.",
    });
  }

  try {
    const result = await pool.query(
      `
        UPDATE products
        SET is_available = false
        WHERE id = $1
        RETURNING id, name
      `,
      [productId]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        message: "Ürün bulunamadı.",
      });
    }

    res.json({
      message:
        "Ürün menüden kaldırıldı. Geçmiş sipariş kayıtları korunmuştur.",
      product: result.rows[0],
    });
  } catch (error) {
    console.error("Ürün kaldırma hatası:", error);
    res.status(500).json({
      message: "Ürün menüden kaldırılamadı.",
    });
  }
});
// -------------------- MASA VE QR YÖNETİMİ --------------------

app.get("/api/admin/table-management", requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        restaurant_tables.id,
        restaurant_tables.table_number,
        restaurant_tables.capacity,
        restaurant_tables.status,
        restaurant_tables.qr_token,
        COUNT(orders.id) FILTER (
          WHERE orders.status NOT IN ('iptal', 'odendi')
        )::integer AS active_orders
      FROM restaurant_tables
      LEFT JOIN orders
        ON orders.restaurant_table_id = restaurant_tables.id
      GROUP BY
        restaurant_tables.id,
        restaurant_tables.table_number,
        restaurant_tables.capacity,
        restaurant_tables.status,
        restaurant_tables.qr_token
      ORDER BY restaurant_tables.table_number
    `);

    res.json({ tables: result.rows });
  } catch (error) {
    console.error("Masa yönetimi listesi hatası:", error);
    res.status(500).json({
      message: "Masa bilgileri alınamadı.",
    });
  }
});

app.post("/api/admin/tables", requireRole("admin"), async (req, res) => {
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
    const existingTable = await pool.query(
      `SELECT id FROM restaurant_tables WHERE table_number = $1`,
      [tableNumber]
    );

    if (existingTable.rowCount) {
      return res.status(409).json({
        message: "Bu masa numarası zaten kayıtlı.",
      });
    }

    const result = await pool.query(
      `
        INSERT INTO restaurant_tables (table_number, capacity, status)
        VALUES ($1, $2, 'bos')
        RETURNING id, table_number, capacity, status, qr_token
      `,
      [tableNumber, capacity]
    );

    res.status(201).json({
      message: `Masa ${tableNumber} oluşturuldu. QR kodu hazır.`,
      table: result.rows[0],
    });
  } catch (error) {
    console.error("Masa ekleme hatası:", error);
    res.status(500).json({
      message: "Masa oluşturulamadı.",
    });
  }
});

app.patch(
  "/api/admin/tables/:id/capacity",
  requireRole("admin"),
  async (req, res) => {
    const tableId = Number(req.params.id);
    const capacity = Number(req.body.capacity);

    if (
      !Number.isInteger(tableId) ||
      !Number.isInteger(capacity) ||
      capacity <= 0
    ) {
      return res.status(400).json({
        message: "Geçerli bir kapasite girilmelidir.",
      });
    }

    try {
      const result = await pool.query(
        `
          UPDATE restaurant_tables
          SET capacity = $1
          WHERE id = $2
          RETURNING id, table_number, capacity, status
        `,
        [capacity, tableId]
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
  }
);
// -------------------- YÖNETİCİ RAPORLARI --------------------

app.get("/api/admin/reports", requireRole("admin"), async (req, res) => {
  try {
    const [
      paymentOverviewResult,
      cancellationResult,
      dailySalesResult,
      topProductsResult,
    ] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::integer AS payment_count,
          COALESCE(SUM(amount), 0) AS total_revenue,
          COALESCE(AVG(amount), 0) AS average_payment
        FROM payments
        WHERE payment_status = 'odendi'
      `),

      pool.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'iptal')::integer AS cancelled_orders,
          COALESCE(
            SUM(total_amount) FILTER (WHERE status = 'iptal'),
            0
          ) AS cancelled_amount
        FROM orders
      `),

      pool.query(`
        SELECT
          TO_CHAR(DATE(paid_at), 'DD.MM.YYYY') AS sales_date,
          COALESCE(SUM(amount), 0) AS revenue,
          COUNT(*)::integer AS payment_count
        FROM payments
        WHERE payment_status = 'odendi'
        GROUP BY DATE(paid_at)
        ORDER BY DATE(paid_at) DESC
        LIMIT 7
      `),

      pool.query(`
        SELECT
          products.name,
          SUM(order_items.quantity)::integer AS total_quantity,
          COALESCE(
            SUM(order_items.quantity * order_items.unit_price),
            0
          ) AS total_revenue
        FROM order_items
        JOIN orders
          ON orders.id = order_items.order_id
        JOIN payments
          ON payments.order_id = orders.id
        JOIN products
          ON products.id = order_items.product_id
        WHERE payments.payment_status = 'odendi'
        GROUP BY products.id, products.name
        ORDER BY total_quantity DESC, total_revenue DESC
        LIMIT 5
      `),
    ]);

    res.json({
      overview: paymentOverviewResult.rows[0],
      cancellations: cancellationResult.rows[0],
      dailySales: dailySalesResult.rows,
      topProducts: topProductsResult.rows,
    });
  } catch (error) {
    console.error("Yönetici raporları hatası:", error);
    res.status(500).json({
      message: "Rapor verileri alınamadı.",
    });
  }
});
module.exports = app;
