import type { Request, Response } from "express";
import type {
  EventPublisher,
  StockEventPayload,
  StoredOrderEvent,
} from "../types";
import { comment, frame, retryField } from "./format";

export type HubOptions = { retryMs: number; heartbeatMs: number };

type OrderClient = {
  res: Response;
  orderId: number;

  lastSentId: number;

  ready: boolean;
  buffer: StoredOrderEvent[];
  closed: boolean;
};

function endsStream(event: StoredOrderEvent): boolean {
  return (
    event.name === "order-cancelled" || event.data.order.status === "delivered"
  );
}

function setSseHeaders(res: Response): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.flushHeaders();
}

export class SseHub implements EventPublisher {
  private readonly clients = new Set<Response>();
  private globalEventId = 0;
  private readonly orderClients = new Map<number, Set<OrderClient>>();
  private readonly heartbeat: NodeJS.Timeout;

  constructor(private readonly options: HubOptions) {
    this.heartbeat = setInterval(() => this.ping(), options.heartbeatMs);
    this.heartbeat.unref();
  }

  get subscriberCount(): { global: number; orders: number } {
    let orders = 0;
    for (const set of this.orderClients.values()) orders += set.size;
    return { global: this.clients.size, orders };
  }

  openGlobalStream(req: Request, res: Response): void {
    setSseHeaders(res);
    res.write(retryField(this.options.retryMs));
    res.write(comment("connected"));
    this.clients.add(res);
    this.logCount("abonné global connecté");

    req.on("close", () => {
      if (this.clients.delete(res)) this.logCount("abonné global parti");
    });
  }

  reserveOrderStream(
    req: Request,
    res: Response,
    orderId: number,
    lastEventId: number,
  ): OrderStream {
    const client: OrderClient = {
      res,
      orderId,
      lastSentId: lastEventId,
      ready: false,
      buffer: [],
      closed: false,
    };
    let set = this.orderClients.get(orderId);
    if (!set) {
      set = new Set();
      this.orderClients.set(orderId, set);
    }
    set.add(client);

    const release = (): void => {
      client.closed = true;
      const current = this.orderClients.get(orderId);
      if (current?.delete(client)) {
        if (current.size === 0) this.orderClients.delete(orderId);
        this.logCount(`abonné commande #${orderId} retiré`);
      }
    };

    req.on("close", release);

    return {
      start: (history) => {
        if (client.closed) return;
        setSseHeaders(res);
        res.write(retryField(this.options.retryMs));
        this.logCount(`abonné commande #${orderId} connecté`);
        for (const event of history) this.deliver(client, event);
        client.ready = true;
        for (const event of client.buffer) this.deliver(client, event);
        client.buffer = [];
      },
      abort: () => release(),
    };
  }

  publishOrderEvent(event: StoredOrderEvent): void {
    const payload = frame({
      event: event.name,
      id: ++this.globalEventId,
      data: event.data,
    });
    for (const res of this.clients) this.safeWrite(res, payload);

    const set = this.orderClients.get(event.data.order.id);
    if (!set) return;
    for (const client of [...set]) {
      if (client.ready) this.deliver(client, event);
      else client.buffer.push(event);
    }
  }

  publishStockEvent(payload: StockEventPayload): void {
    const data = frame({
      event: "stock-updated",
      id: ++this.globalEventId,
      data: payload,
    });
    for (const res of this.clients) this.safeWrite(res, data);
  }

  closeAll(): void {
    clearInterval(this.heartbeat);
    for (const res of this.clients) res.end();
    for (const set of this.orderClients.values())
      for (const c of set) c.res.end();
    this.clients.clear();
    this.orderClients.clear();
  }

  private deliver(client: OrderClient, event: StoredOrderEvent): void {
    if (client.closed || event.id <= client.lastSentId) return;
    client.lastSentId = event.id;
    this.safeWrite(
      client.res,
      frame({ event: event.name, id: event.id, data: event.data }),
    );
    if (endsStream(event)) {
      client.closed = true;
      client.res.end();
      const set = this.orderClients.get(client.orderId);
      if (set?.delete(client) && set.size === 0)
        this.orderClients.delete(client.orderId);
      this.logCount(`flux commande #${client.orderId} terminé`);
    }
  }

  private safeWrite(res: Response, chunk: string): void {
    if (res.writableEnded || res.destroyed) return;
    res.write(chunk);
  }

  private ping(): void {
    const chunk = comment("ping");
    for (const res of this.clients) this.safeWrite(res, chunk);
    for (const set of this.orderClients.values()) {
      for (const client of set)
        if (client.ready) this.safeWrite(client.res, chunk);
    }
  }

  private logCount(what: string): void {
    const { global, orders } = this.subscriberCount;
    console.log(
      `[sse] ${what} — abonnés : ${global} global, ${orders} par commande`,
    );
  }
}

export type OrderStream = {
  start(history: StoredOrderEvent[]): void;

  abort(): void;
};
