import { createApp } from "./app";
import { config } from "./config";
import { CatalogService } from "./services/catalogService";
import { OrderService } from "./services/orderService";
import { SseHub } from "./sse/hub";
import { seedIfEmpty } from "./store/seed";
import { Store } from "./store/store";

async function main(): Promise<void> {
  const store = new Store(config.dataDir);
  if (await seedIfEmpty(store))
    console.log("[seed] base vide : utilisateurs et produits créés");

  const hub = new SseHub({
    retryMs: config.sseRetryMs,
    heartbeatMs: config.sseHeartbeatMs,
  });
  const orders = new OrderService(store, hub, config.deliveryDelayMs);
  const catalog = new CatalogService(store);

  const restored = await orders.restoreDeliveries();
  if (restored > 0)
    console.log(`[delivery] ${restored} livraison(s) replanifiée(s)`);

  const server = createApp({ hub, orders, catalog }).listen(config.port, () => {
    console.log(
      `[http] http://localhost:${config.port} (données : ${config.dataDir})`,
    );
  });

  let stopping = false;
  const shutdown = (signal: string): void => {
    if (stopping) return;
    stopping = true;
    console.log(`[http] ${signal} reçu, arrêt en cours`);
    orders.stop();
    hub.closeAll();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2_000).unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

main().catch((err: unknown) => {
  console.error("[fatal]", err);
  process.exit(1);
});
