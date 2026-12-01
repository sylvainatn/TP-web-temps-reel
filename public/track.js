"use strict";

const $ = (id) => document.getElementById(id);
const ORDER = ["preparing", "shipped", "delivered"];
const orderId = new URLSearchParams(location.search).get("orderId");

function setConn(text, on) {
  const pill = $("conn");
  pill.textContent = text;
  pill.className = "pill " + (on ? "on" : "off");
}

function log(text) {
  const li = document.createElement("li");
  li.textContent = new Date().toLocaleTimeString() + " — " + text;
  $("log").prepend(li);
}

function render(order) {
  $("title").textContent = "Commande #" + order.id;
  $("summary").textContent =
    "Client #" +
    order.userId +
    " · produit #" +
    order.productId +
    " · quantité " +
    order.quantity +
    " · créée le " +
    new Date(order.createdAt).toLocaleString();
  $("steps").hidden = order.status === "cancelled";
  $("cancelled").hidden = order.status !== "cancelled";
  const index = ORDER.indexOf(order.status);
  for (const step of document.querySelectorAll(".step")) {
    const i = ORDER.indexOf(step.dataset.status);
    step.className =
      "step" + (i < index ? " done" : "") + (i === index ? " current" : "");
  }
}

if (!/^\d+$/.test(orderId || "")) {
  $("summary").textContent =
    "Paramètre ?orderId=<numéro> manquant ou invalide.";
} else {
  const source = new EventSource("/orders/" + orderId + "/events");
  source.onopen = () => setConn("en direct", true);
  source.onerror = () => {
    if (source.readyState === EventSource.CLOSED) setConn("terminé", false);
    else setConn("reconnexion…", false);
  };

  const labels = {
    "order-created": "commande créée",
    "order-status": "statut",
    "order-cancelled": "commande annulée",
  };
  for (const name of Object.keys(labels)) {
    source.addEventListener(name, (e) => {
      const { order } = JSON.parse(e.data);
      render(order);
      log(
        labels[name] + " → " + order.status + " (id SSE " + e.lastEventId + ")",
      );

      if (order.status === "delivered" || order.status === "cancelled") {
        source.close();
        setConn("terminé", false);
        log("flux fermé (commande " + order.status + ")");
      }
    });
  }
}
