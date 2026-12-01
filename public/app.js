"use strict";

const state = { users: [], products: [], orders: new Map() };
const $ = (id) => document.getElementById(id);

async function api(path, options) {
  const res = await fetch(path, options);
  const body = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(body && body.error ? body.error.message : "Erreur " + res.status);
  return body;
}

function cell(tr, text) {
  const td = document.createElement("td");
  td.textContent = text;
  tr.appendChild(td);
  return td;
}

function renderProducts() {
  const tbody = $("products");
  tbody.replaceChildren();
  for (const p of state.products) {
    const tr = document.createElement("tr");
    tr.id = "product-" + p.id;
    cell(tr, p.id); cell(tr, p.name); cell(tr, p.stock);
    tbody.appendChild(tr);
  }
  const select = $("product");
  const current = select.value;
  select.replaceChildren();
  for (const p of state.products) select.add(new Option(p.name, String(p.id)));
  if (current) select.value = current;
}

function flash(el) {
  el.classList.remove("flash");
  void el.offsetWidth;
  el.classList.add("flash");
}

function button(label, onClick, secondary) {
  const b = document.createElement("button");
  b.textContent = label;
  if (secondary) b.className = "secondary";
  b.addEventListener("click", async () => {
    $("action-msg").textContent = "";
    try { await onClick(); } catch (err) { $("action-msg").textContent = err.message; }
  });
  return b;
}

function renderOrder(order) {
  state.orders.set(order.id, order);
  let tr = $("order-" + order.id);
  if (!tr) {
    tr = document.createElement("tr");
    tr.id = "order-" + order.id;
    $("orders").prepend(tr);
  }
  tr.replaceChildren();
  const user = state.users.find((u) => u.id === order.userId);
  const product = state.products.find((p) => p.id === order.productId);
  cell(tr, order.id);
  cell(tr, user ? user.name : "#" + order.userId);
  cell(tr, product ? product.name : "#" + order.productId);
  cell(tr, order.quantity);
  const status = cell(tr, "");
  const badge = document.createElement("span");
  badge.className = "badge " + order.status;
  badge.textContent = order.status;
  status.appendChild(badge);

  const actions = cell(tr, "");
  const patch = (s) => api("/orders/" + order.id + "/status", {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: s }),
  });
  if (order.status === "preparing") {
    actions.appendChild(button("Expédier", () => patch("shipped")));
    actions.appendChild(document.createTextNode(" "));
    actions.appendChild(button("Annuler", () => api("/orders/" + order.id + "/cancel", { method: "POST" }), true));
    actions.appendChild(document.createTextNode(" "));
  } else if (order.status === "shipped") {
    actions.appendChild(document.createTextNode("livraison auto à +20 s "));
  }
  const link = document.createElement("a");
  link.href = "/track.html?orderId=" + order.id;
  link.textContent = "suivre";
  actions.appendChild(link);
  flash(tr);
}

function setConn(on) {
  const pill = $("conn");
  pill.className = "pill " + (on ? "on" : "off");
  pill.textContent = on ? "flux : en direct" : "flux : reconnexion…";
}

function connect() {
  const source = new EventSource("/events");
  source.onopen = () => setConn(true);
  source.onerror = () => setConn(false);
  const onOrder = (e) => renderOrder(JSON.parse(e.data).order);
  for (const name of ["order-created", "order-status", "order-cancelled"]) source.addEventListener(name, onOrder);
  source.addEventListener("stock-updated", (e) => {
    const data = JSON.parse(e.data);
    const product = state.products.find((p) => p.id === data.productId);
    if (product) product.stock = data.stock;
    const row = $("product-" + data.productId);
    if (row) { row.children[2].textContent = data.stock; flash(row); }
  });
}

async function init() {
  connect();
  [state.users, state.products] = await Promise.all([api("/users"), api("/products")]);
  for (const u of state.users) $("user").add(new Option(u.name, String(u.id)));
  renderProducts();
  const orders = await api("/orders");
  for (const o of orders) renderOrder(o);

  $("order-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("form-msg").textContent = "";
    try {
      await api("/orders", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: Number($("user").value), productId: Number($("product").value), quantity: Number($("qty").value),
        }),
      });
    } catch (err) { $("form-msg").textContent = err.message; }
  });
}

init().catch((err) => { $("form-msg").textContent = err.message; });
