import { Router } from "express";
import { isTerminalStatus } from "../types";
import type { SseHub } from "../sse/hub";
import type { OrderService } from "../services/orderService";
import { parseId } from "../services/validation";

function readLastEventId(header: string | undefined, query: unknown): number {
  const raw = header ?? (typeof query === "string" ? query : undefined);
  if (raw === undefined || !/^\d+$/.test(raw)) return 0;
  return Number(raw);
}

export function eventsRouter(hub: SseHub, orders: OrderService): Router {
  const router = Router();

  router.get("/events", (req, res) => {
    hub.openGlobalStream(req, res);
  });

  
  router.get("/orders/:id/events", async (req, res) => {
    const orderId = parseId(req.params.id, "id de commande");
    const lastEventId = readLastEventId(
      req.header("Last-Event-ID"),
      req.query["lastEventId"],
    );

    const stream = hub.reserveOrderStream(req, res, orderId, lastEventId);
    try {
      const order = await orders.getOrder(orderId);
      const history = (await orders.listEvents(orderId)).filter(
        (e) => e.id > lastEventId,
      );

      if (isTerminalStatus(order.status) && history.length === 0) {
        stream.abort();
        res.status(204).end();
        return;
      }
      stream.start(history);
    } catch (err) {
      stream.abort();
      throw err;
    }
  });

  return router;
}
