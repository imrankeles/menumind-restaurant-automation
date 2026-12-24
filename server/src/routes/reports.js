const router = require("express").Router();
const db = require("../../database/knex.ts");
const queries = require("../../database/queries");
const { requireRole } = require("../middleware/auth");

router.get("/api/admin/dashboard", requireRole("admin"), async (req, res) => {
  try {
    const [orderSummaryResult, tableSummaryResult, revenueResult] = await Promise.all([
      queries.resultOf(queries.orderSummary()),

      queries.resultOf(queries.tableSummary()),

      queries.resultOf(queries.revenueSummary()),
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
      collectedRevenue: revenueResult.rows[0].collected_revenue,
      pendingRevenue: revenueResult.rows[0].pending_revenue,
    });
  } catch (error) {
    console.error("Yönetici özet hatası:", error);
    res.status(500).json({
      message: "Yönetici paneli verileri alınamadı.",
    });
  }
});

router.get("/api/admin/reports", requireRole("admin"), async (req, res) => {
  try {
    const [paymentOverviewResult, cancellationResult, dailySalesResult, topProductsResult] =
      await Promise.all([
        queries.resultOf(queries.paymentOverview()),

        queries.resultOf(queries.cancellations()),

        queries.resultOf(queries.dailySales()),

        queries.resultOf(queries.topProducts()),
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

module.exports = router;
