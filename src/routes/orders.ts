import { Router } from "express";
import { badRequest } from "../errors";
import type { OrderService } from "../services/orderService";
import {
  parseId,
  parseNewOrder,
  parseStatusBody,
} from "../services/validation";
import type { Status } from "../types";

const STATUSES: readonly string[] = [
  "preparing",
  "shipped",
  "delivered",
  "cancelled",
];

export function ordersRouter(orders: OrderService): Router {
  const router = Router();

  router.get("/orders", async (req, res) => {
    const filter: { status?: Status; userId?: number } = {};
    const status = req.query["status"];
    if (typeof status === "string") {
      if (!STATUSES.includes(status))
        throw badRequest("Filtre status invalide");
      filter.status = status as Status;
    }
    const userId = req.query["userId"];
    if (typeof userId === "string") filter.userId = parseId(userId, "userId");
    res.json(await orders.listOrders(filter));
  });


  router.get("/orders/:id", async (req, res) => {
    res.json(await orders.getOrder(parseId(req.params.id, "id de commande")));
  });


  router.post("/orders", async (req, res) => {
    const body: unknown = req.body;
    const order = await orders.createOrder(parseNewOrder(body));
    res.status(201).location(`/orders/${order.id}`).json(order);
  });

  router.patch("/orders/:id/status", async (req, res) => {
    const id = parseId(req.params.id, "id de commande");
    const body: unknown = req.body;
    res.json(await orders.changeStatus(id, parseStatusBody(body)));
  });

  
  router.post("/orders/:id/cancel", async (req, res) => {
    res.json(
      await orders.cancelOrder(parseId(req.params.id, "id de commande")),
    );
  });

  return router;
}
