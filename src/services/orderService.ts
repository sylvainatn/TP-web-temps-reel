import { conflict, notFound, unprocessable } from "../errors";
import type { Store } from "../store/store";
import type {
  EventPublisher,
  Order,
  OrderEventName,
  Product,
  Status,
  StockEventPayload,
  StoredOrderEvent,
} from "../types";
import { DeliveryScheduler } from "./deliveryScheduler";
import { Mutex } from "./mutex";
import type { NewOrderInput } from "./validation";

const NEXT_STATUS: Record<Status, Status | null> = {
  preparing: "shipped",
  shipped: "delivered",
  delivered: null,
  cancelled: null,
};

export class OrderService {
  private readonly mutex = new Mutex();
  private readonly scheduler: DeliveryScheduler;

  constructor(
    private readonly store: Store,
    private readonly publisher: EventPublisher,
    private readonly deliveryDelayMs: number,
  ) {
    this.scheduler = new DeliveryScheduler((id) => this.autoDeliver(id));
  }

  listOrders(
    filter: { status?: Status; userId?: number } = {},
  ): Promise<Order[]> {
    return this.store
      .listOrders()
      .then((orders) =>
        orders.filter(
          (o) =>
            (filter.status === undefined || o.status === filter.status) &&
            (filter.userId === undefined || o.userId === filter.userId),
        ),
      );
  }

  async getOrder(id: number): Promise<Order> {
    const order = await this.store.findOrder(id);
    if (!order) throw notFound(`Commande ${id} introuvable`);
    return order;
  }

  listEvents(orderId: number): Promise<StoredOrderEvent[]> {
    return this.store.listOrderEvents(orderId);
  }

  createOrder(input: NewOrderInput): Promise<Order> {
    return this.mutex.run(async () => {
      const user = await this.store.findUser(input.userId);
      if (!user)
        throw unprocessable("UNKNOWN_USER", `Client ${input.userId} inconnu`);
      const product = await this.store.findProduct(input.productId);
      if (!product)
        throw unprocessable(
          "UNKNOWN_PRODUCT",
          `Produit ${input.productId} inconnu`,
        );
      if (product.stock < input.quantity) {
        throw conflict(
          "INSUFFICIENT_STOCK",
          `Stock insuffisant pour « ${product.name} » : ${product.stock} disponible(s), ${input.quantity} demandé(s)`,
        );
      }

      const order: Order = {
        id: await this.store.nextOrderId(),
        userId: input.userId,
        productId: input.productId,
        quantity: input.quantity,
        status: "preparing",
        createdAt: new Date().toISOString(),
      };
      const updated: Product = {
        ...product,
        stock: product.stock - input.quantity,
      };

      await this.store.insertOrder(order);
      await this.store.updateProduct(updated);
      await this.emitOrder("order-created", order, null);
      this.emitStock(product, updated, "order_created", order.id);
      return order;
    });
  }

  changeStatus(id: number, target: Status): Promise<Order> {
    if (target === "cancelled") return this.cancelOrder(id);
    return this.mutex.run(async () => {
      const order = await this.getOrder(id);
      return this.advance(order, target);
    });
  }

  cancelOrder(id: number): Promise<Order> {
    return this.mutex.run(async () => {
      const order = await this.getOrder(id);
      if (order.status !== "preparing") {
        throw conflict(
          "CANCEL_NOT_ALLOWED",
          `Seule une commande en préparation peut être annulée (statut actuel : ${order.status})`,
        );
      }
      const cancelled: Order = { ...order, status: "cancelled" };
      const product = await this.store.findProduct(order.productId);

      await this.store.updateOrder(cancelled);
      await this.emitOrder("order-cancelled", cancelled, order.status);
      if (product) {
        const restored: Product = {
          ...product,
          stock: product.stock + order.quantity,
        };
        await this.store.updateProduct(restored);
        this.emitStock(product, restored, "order_cancelled", order.id);
      }
      return cancelled;
    });
  }

  async restoreDeliveries(): Promise<number> {
    const deliveries = await this.store.listDeliveries();
    const orders = await this.store.listOrders();
    let restored = 0;
    for (const order of orders) {
      if (order.status !== "shipped") continue;
      const dueIso = deliveries[String(order.id)];
      const dueAt = dueIso
        ? Date.parse(dueIso)
        : Date.now() + this.deliveryDelayMs;
      if (!dueIso)
        await this.store.setDelivery(order.id, new Date(dueAt).toISOString());
      this.scheduler.schedule(order.id, dueAt - Date.now());
      restored += 1;
    }
    return restored;
  }

  stop(): void {
    this.scheduler.cancelAll();
  }

  get pendingDeliveries(): number {
    return this.scheduler.pending;
  }

  private async advance(order: Order, target: Status): Promise<Order> {
    const expected = NEXT_STATUS[order.status];
    if (expected === null) {
      throw conflict(
        "INVALID_TRANSITION",
        `La commande est ${order.status} : plus aucun changement de statut possible`,
      );
    }
    if (target !== expected) {
      throw conflict(
        "INVALID_TRANSITION",
        `Transition ${order.status} -> ${target} interdite : le prochain statut est ${expected}`,
      );
    }

    const next: Order = { ...order, status: target };
    await this.store.updateOrder(next);

    if (target === "shipped") {
      const dueAt = Date.now() + this.deliveryDelayMs;
      await this.store.setDelivery(order.id, new Date(dueAt).toISOString());
      this.scheduler.schedule(order.id, this.deliveryDelayMs);
    } else {
      this.scheduler.cancel(order.id);
      await this.store.deleteDelivery(order.id);
    }
    await this.emitOrder("order-status", next, order.status);
    return next;
  }

  private autoDeliver(orderId: number): Promise<void> {
    return this.mutex.run(async () => {
      const order = await this.store.findOrder(orderId);
      if (!order || order.status !== "shipped") return;
      await this.advance(order, "delivered");
      console.log(`[delivery] commande #${orderId} livrée automatiquement`);
    });
  }

  private async emitOrder(
    name: OrderEventName,
    order: Order,
    previous: Status | null,
  ): Promise<void> {
    const history = await this.store.listOrderEvents(order.id);
    const event: StoredOrderEvent = {
      id: history.length + 1,
      name,
      data: { order, previousStatus: previous },
      at: new Date().toISOString(),
    };
    await this.store.appendOrderEvent(order.id, event);
    this.publisher.publishOrderEvent(event);
  }

  private emitStock(
    before: Product,
    after: Product,
    reason: StockEventPayload["reason"],
    orderId: number,
  ): void {
    this.publisher.publishStockEvent({
      productId: after.id,
      stock: after.stock,
      previousStock: before.stock,
      reason,
      orderId,
    });
  }
}
