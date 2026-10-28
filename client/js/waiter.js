const staffName = document.querySelector("#staff-name");
const waiterOrders = document.querySelector("#waiter-orders");
const waiterMessage = document.querySelector("#waiter-message");
const orderFilters = document.querySelector("#order-filters");

let allOrders = [];
let activeFilter = "all";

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

function getVisibleOrders() {
  // Ödenen siparişler garsonun aktif listesinden kaybolur.
  const activeOrders = allOrders.filter(
  (order) => order.status !== "odendi" && order.status !== "iptal"
);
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

  waiterOrders.innerHTML = visibleOrders
    .map((order) => {
      const items = Array.isArray(order.items) ? order.items : [];

      const itemHtml = items
        .map(
          (item) => `
            <li>
              <span><b>${item.quantity}×</b> ${escapeHtml(item.name)}</span>
              ${item.note ? `<small>Not: ${escapeHtml(item.note)}</small>` : ""}
            </li>
          `
        )
        .join("");

      return `
        <article class="waiter-order-card" data-status="${order.status}">
          <div class="order-card-top">
            <div>
              <span class="table-label">MASA ${order.table_number}</span>
              <h3>Sipariş #${order.id}</h3>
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
              data-order-id="${order.id}"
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
    })
    .join("");
}

async function loadOrders() {
  try {
    const response = await fetch("/api/waiter/orders");

    if (response.status === 401 || response.status === 403) {
      window.location.href = "/login.html";
      return;
    }

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.message || "Siparişler getirilemedi.");
    }

    allOrders = data.orders;
    updateStats();
    renderOrders();
    showWaiterMessage("");
  } catch (error) {
    showWaiterMessage(error.message, "error");
  }
}

async function updateOrderStatus(orderId, status) {
  try {
    const response = await fetch(`/api/waiter/orders/${orderId}/status`, {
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

    showWaiterMessage(`Sipariş #${orderId}: ${status}`, "success");
    await loadOrders();
  } catch (error) {
    showWaiterMessage(error.message, "error");
  }
}

async function checkSession() {
  try {
    const response = await fetch("/api/auth/me");
    const data = await response.json();

    if (!data.user || !["waiter", "admin"].includes(data.user.role)) {
      window.location.href = "/login.html";
      return;
    }

    staffName.textContent = data.user.fullName;
    await loadOrders();
  } catch {
    window.location.href = "/login.html";
  }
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

waiterOrders.addEventListener("change", (event) => {
  const select = event.target.closest(".order-status-select");

  if (select) {
    updateOrderStatus(select.dataset.orderId, select.value);
  }
});

document.querySelector("#refresh-orders-button").addEventListener("click", loadOrders);

document.querySelector("#logout-button").addEventListener("click", async () => {
  await fetch("/api/auth/logout", { method: "POST" });
  window.location.href = "/login.html";
});

checkSession();