import cors from "cors";
import express from "express";
import type { Express } from "express";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";
import { catalogRouter } from "./routes/catalog";
import { eventsRouter } from "./routes/events";
import { ordersRouter } from "./routes/orders";
import type { CatalogService } from "./services/catalogService";
import type { OrderService } from "./services/orderService";
import type { SseHub } from "./sse/hub";

export type Deps = {
  hub: SseHub;
  orders: OrderService;
  catalog: CatalogService;
};

export function createApp({ hub, orders, catalog }: Deps): Express {
  const app = express();
  app.disable("x-powered-by");
  app.use(cors());
  app.use(express.json({ limit: "10kb" }));

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      subscribers: hub.subscriberCount,
      pendingDeliveries: orders.pendingDeliveries,
    });
  });

  app.use(catalogRouter(catalog));
  app.use(ordersRouter(orders));
  app.use(eventsRouter(hub, orders));

  app.use(express.static("public"));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
