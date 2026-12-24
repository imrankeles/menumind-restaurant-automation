const waiterOrders = document.querySelector("#waiter-orders");
const waiterMessage = document.querySelector("#waiter-message");
const orderFilters = document.querySelector("#order-filters");
const tableGrid = document.querySelector("#waiter-tables");
const tableDetails = document.querySelector("#waiter-table-details");
const tableTitle = document.querySelector("#waiter-table-title");
const tableMessage = document.querySelector("#waiter-table-message");
const tableOrders = document.querySelector("#waiter-table-orders");

let allOrders = [];
let allTables = [];
let activeFilter = "all";
let selectedTableNumber = null;

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatPrice(value) {
  return `${Number(value).toLocaleString("tr-TR")} TL`;
}

function formatDate(value) {
  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

function showWaiterMessage(message, type = "") {
  waiterMessage.textContent = message;
  waiterMessage.className = `waiter-message ${type}`;
}

function updateStats() {
  document.querySelector("#new-order-count").textContent =
    allOrders.filter((order) => order.status === "yeni").length;

  document.querySelector("#preparing-order-count").textContent =
    allOrders.filter((order) => order.status === "hazırlanıyor").length;

  document.querySelector("#ready-order-count").textContent =
    allOrders.filter((order) => order.status === "hazır").length;

  document.querySelector("#total-order-count").textContent =
    allOrders.filter(
      (order) => !["teslim edildi", "iptal", "odendi"].includes(order.status)
    ).length;
}

function getOpenOrders() {
  return allOrders.filter((order) => !["odendi", "iptal"].includes(order.status));
}

function getVisibleOrders() {
  const activeOrders = getOpenOrders();
  if (activeFilter === "all") {
    return activeOrders;
  }

  return activeOrders.filter(
    (order) => order.status === activeFilter
  );
}
function renderOrders() {
  const visibleOrders = getVisibleOrders();

  if (visibleOrders.length === 0) {
    waiterOrders.innerHTML = `
      <div class="empty-orders">
        <span>☕</span>
        <h3>Burada bekleyen sipariş yok.</h3>
        <p>Yeni bir sipariş geldiğinde bu alanda görünecek.</p>
      </div>
    `;
    return;
  }

  waiterOrders.innerHTML = visibleOrders.map(renderOrderCard).join("");
}

function renderOrderCard(order) {
  const items = Array.isArray(order.items) ? order.items : [];

  const itemHtml = items
    .map(
      (item) => `
        <li>
          <span><b>${escapeHtml(item.quantity)}×</b> ${escapeHtml(item.name)}</span>
          ${item.note ? `<small>Not: ${escapeHtml(item.note)}</small>` : ""}
        </li>
      `
    )
    .join("");

  return `
    <article class="waiter-order-card" data-status="${escapeHtml(order.status)}">
      <div class="order-card-top">
        <div>
          <span class="table-label">MASA ${escapeHtml(order.table_number)}</span>
          <h3>Sipariş #${escapeHtml(order.id)}</h3>
        </div>

        <span class="order-time">${formatDate(order.created_at)}</span>
      </div>

      <ul class="waiter-order-items">
        ${itemHtml}
      </ul>

      <div class="order-card-bottom">
        <strong>${formatPrice(order.total_amount)}</strong>

        <select
          class="order-status-select"
          data-order-id="${escapeHtml(order.id)}"
          aria-label="Sipariş durumu"
        >
          ${[
            "yeni",
            "hazırlanıyor",
            "hazır",
            "teslim edildi",
            "hesap istendi",
            "iptal"
          ]
            .map(
              (status) => `
                <option value="${status}" ${
                  order.status === status ? "selected" : ""
                }>
                  ${status}
                </option>
              `
            )
            .join("")}
        </select>
      </div>
    </article>
  `;
}

function renderTables() {
  if (!allTables.some((table) => String(table.table_number) === selectedTableNumber)) {
    selectedTableNumber = null;
  }

  tableGrid.innerHTML = allTables.map((table) => {
    const tableNumber = String(table.table_number);
    const billRequested = allOrders.some(
      (order) => String(order.table_number) === tableNumber && order.status === "hesap istendi"
    );
    const tableState = table.status === "dolu" ? "occupied" : table.status === "rezerve" ? "reserved" : "empty";
    const statusLabel = {dolu: "Dolu", rezerve: "Rezerve", bos: "Boş"}[table.status];
    const detail = billRequested ? "Hesap istendi" : `${table.active_orders} aktif sipariş`;

    return `
      <button class="waiter-table-button" type="button"
        data-table-number="${escapeHtml(tableNumber)}" data-table-state="${tableState}"
        aria-pressed="${tableNumber === selectedTableNumber}" aria-controls="waiter-table-details">
        <span class="waiter-table-top">Masa ${escapeHtml(tableNumber)}</span>
        <span class="waiter-table-status">${statusLabel} · ${escapeHtml(detail)}</span>
      </button>
    `;
  }).join("") || "<p>Henüz masa eklenmemiş.</p>";

  renderSelectedTable();
}

function renderSelectedTable() {
  tableDetails.hidden = selectedTableNumber === null;
  if (tableDetails.hidden) {
    return;
  }

  const orders = getOpenOrders().filter(
    (order) => String(order.table_number) === selectedTableNumber
  );

  tableTitle.textContent = `Masa ${selectedTableNumber} siparişleri`;
  tableOrders.innerHTML = orders.length
    ? orders.map(renderOrderCard).join("")
    : '<p class="empty-orders">Bu masada açık sipariş yok.</p>';
}

async function loadOrders() {
  try {
    const response = await MenuMindRouter.apiFetch("/api/waiter/orders");

    if (response.status === 401 || response.status === 403) {
      MenuMindRouter.go(MenuMindRouter.routes.login, { replace: true });
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Siparişler getirilemedi.");
    }

    allOrders = data.orders;
    allTables = data.tables || [];
    updateStats();
    renderOrders();
    renderTables();
    showWaiterMessage("");
  } catch (error) {
    showWaiterMessage(error.message, "error");
    if (!allTables.length) {
      tableGrid.textContent = "Masalar yüklenemedi. Yenile düğmesiyle tekrar deneyebilirsin.";
    }
  }
}

async function updateOrderStatus(select, messageTarget) {
  const { orderId } = select.dataset;
  const status = select.value;
  select.disabled = true;

  function showStatusMessage(message, type) {
    messageTarget.textContent = message;
    messageTarget.classList.remove("error", "success");
    messageTarget.classList.add(type);
  }

  try {
    const response = await MenuMindRouter.apiFetch(`/api/waiter/orders/${orderId}/status`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ status })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Sipariş durumu güncellenemedi.");
    }

    await loadOrders();
    showStatusMessage(`Sipariş #${orderId}: ${status}`, "success");
  } catch (error) {
    const order = allOrders.find((item) => String(item.id) === orderId);
    if (order) {
      select.value = order.status;
    }
    showStatusMessage(error.message, "error");
  } finally {
    select.disabled = false;
  }
}

function renderSessionInfo(user) {
  const loginTime = user.loggedInAt ? new Date(user.loggedInAt) : null;
  const validLoginTime = loginTime && !Number.isNaN(loginTime.getTime());

  document.querySelector("#waiter-full-name").textContent = user.fullName || "—";
  document.querySelector("#waiter-login-time").textContent = validLoginTime
    ? loginTime.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })
    : "—";
  document.querySelector("#waiter-session-info").hidden = false;
}

async function checkSession() {
  const user = await MenuMindRouter.requireRole(["waiter", "admin"]);

  if (!user) {
    return;
  }

  renderSessionInfo(user);
  document.querySelector("#waiter-admin-link").hidden = user.role !== "admin";
  await loadOrders();
}

orderFilters.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-filter]");

  if (!button) {
    return;
  }

  activeFilter = button.dataset.filter;

  document
    .querySelectorAll("#order-filters button")
    .forEach((filterButton) =>
      filterButton.classList.toggle("active", filterButton === button)
    );

  renderOrders();
});

tableGrid.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-table-number]");

  if (!button) {
    return;
  }

  const { tableNumber } = button.dataset;
  selectedTableNumber = selectedTableNumber === tableNumber ? null : tableNumber;
  tableGrid.querySelectorAll("button[data-table-number]").forEach((table) => {
    table.setAttribute("aria-pressed", String(table.dataset.tableNumber === selectedTableNumber));
  });
  tableMessage.textContent = "";
  renderSelectedTable();
});

[
  [waiterOrders, waiterMessage],
  [tableOrders, tableMessage],
].forEach(([container, messageTarget]) => {
  container.addEventListener("change", (event) => {
    const select = event.target.closest(".order-status-select");
    if (select) {
      updateOrderStatus(select, messageTarget);
    }
  });
});

document.querySelector("#refresh-orders-button").addEventListener("click", loadOrders);

document.querySelector("#logout-button").addEventListener("click", async () => {
  await MenuMindRouter.logout();
});

checkSession();
