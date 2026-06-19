const store = window.localStorage;
const state = {
  token: store.getItem("fv-portal-token") || "",
  user: null,
  products: [],
  orders: [],
  cart: []
};

const $ = (id) => document.getElementById(id);
const money = (value) => `S/ ${Number(value || 0).toFixed(2)}`;
const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

async function api(path, options = {}) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(state.token ? { Authorization: `Bearer ${state.token}` } : {}),
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(payload?.error || "Solicitud fallida.");
  }
  return payload;
}

function showPortal(show) {
  $("loginPanel").classList.toggle("hidden", show);
  $("portalPanel").classList.toggle("hidden", !show);
  $("logoutButton").classList.toggle("hidden", !show);
}

async function login() {
  $("loginMessage").textContent = "";
  try {
    const payload = await api("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: $("emailInput").value,
        password: $("passwordInput").value
      })
    });
    state.token = payload.token;
    state.user = payload.user;
    store.setItem("fv-portal-token", state.token);
    showPortal(true);
    await refresh();
  } catch (error) {
    $("loginMessage").textContent = error.message;
  }
}

async function refresh() {
  const [me, products, orders] = await Promise.all([
    api("/api/me"),
    api("/api/products/search"),
    api("/api/orders")
  ]);
  state.user = me.user;
  state.products = products.products || [];
  state.orders = orders.orders || [];
  $("customerName").textContent = state.user?.customer?.name || "Cliente";
  render();
}

function addToCart(productId) {
  const item = state.cart.find((entry) => entry.id === productId);
  if (item) {
    item.quantity += 1;
  } else {
    state.cart.push({ id: productId, quantity: 1 });
  }
  renderCart();
}

function renderProducts() {
  const query = $("productSearch").value.toLowerCase();
  const products = state.products.filter((product) => {
    const haystack =
      `${product.name} ${product.category} ${product.activeIngredient || ""} ${product.laboratory || ""}`.toLowerCase();
    return !query || haystack.includes(query);
  });
  $("productsList").innerHTML = products
    .map(
      (product) => `
        <article class="card">
          <img src="${escapeHtml(product.image)}" alt="" />
          <div>
            <strong>${escapeHtml(product.name)}</strong>
            <p class="muted">${escapeHtml(product.activeIngredient || product.category)}</p>
            <span class="pill">${product.requiresPrescription ? "Receta" : "Disponible"}</span>
          </div>
          <div>
            <strong>${money(product.price)}</strong>
            <button data-add="${escapeHtml(product.id)}">Agregar</button>
          </div>
        </article>
      `
    )
    .join("");
  document.querySelectorAll("[data-add]").forEach((button) => {
    button.addEventListener("click", () => addToCart(button.dataset.add));
  });
}

function renderCart() {
  $("cartList").innerHTML = state.cart
    .map((item) => {
      const product = state.products.find((entry) => entry.id === item.id) || {};
      return `
        <div class="row">
          <div>
            <strong>${escapeHtml(product.name || item.id)}</strong>
            <span class="muted">${escapeHtml(item.quantity)} unidad(es)</span>
          </div>
          <span>${money(Number(product.price || 0) * item.quantity)}</span>
        </div>
      `;
    })
    .join("");
}

function renderOrders() {
  $("ordersList").innerHTML = state.orders
    .map(
      (order) => `
        <div class="row">
          <div>
            <strong>${escapeHtml(order.id)}</strong>
            <span class="muted">${escapeHtml(order.status)} - receta ${escapeHtml(order.prescriptionStatus)}</span>
          </div>
          <span>${money(order.total)}</span>
          <button class="ghost" data-repeat="${escapeHtml(order.id)}">Repetir</button>
          <button class="ghost" data-invoice="${escapeHtml(order.id)}">Comprobante</button>
        </div>
      `
    )
    .join("");
  document.querySelectorAll("[data-repeat]").forEach((button) => {
    button.addEventListener("click", () => {
      const order = state.orders.find((item) => item.id === button.dataset.repeat);
      state.cart = (order?.items || []).map((item) => ({ id: item.id, quantity: item.quantity }));
      renderCart();
    });
  });
  document.querySelectorAll("[data-invoice]").forEach((button) => {
    button.addEventListener("click", async () => {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(button.dataset.invoice)}/invoice.html`,
        {
          headers: { Authorization: `Bearer ${state.token}` }
        }
      );
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener");
      window.setTimeout(() => window.URL.revokeObjectURL(url), 60000);
    });
  });
}

function render() {
  renderProducts();
  renderCart();
  renderOrders();
}

async function submitOrder(source) {
  $("cartMessage").textContent = "";
  if (!state.cart.length) {
    $("cartMessage").textContent = "Agrega productos al carrito.";
    return;
  }
  try {
    const payload = {
      items: state.cart,
      customer: state.user.customer,
      paymentMethod: "Contra entrega",
      deliveryCost: source === "pickup" ? 0 : 6
    };
    if (source === "pickup") {
      await api("/api/omnichannel/pickup-reservations", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    } else {
      await api("/api/orders", {
        method: "POST",
        body: JSON.stringify(payload)
      });
    }
    state.cart = [];
    await refresh();
  } catch (error) {
    $("cartMessage").textContent = error.message;
  }
}

$("loginButton").addEventListener("click", login);
$("logoutButton").addEventListener("click", () => {
  state.token = "";
  state.user = null;
  store.removeItem("fv-portal-token");
  showPortal(false);
});
$("refreshButton").addEventListener("click", () =>
  refresh().catch((error) => window.alert(error.message))
);
$("productSearch").addEventListener("input", renderProducts);
$("checkoutButton").addEventListener("click", () => submitOrder("delivery"));
$("pickupButton").addEventListener("click", () => submitOrder("pickup"));

if (state.token) {
  showPortal(true);
  refresh().catch(() => {
    store.removeItem("fv-portal-token");
    showPortal(false);
  });
}
