export type User = {
  id: number;
  name: string;
  username: string;
  email: string;
};

export type Product = {
  id: number;
  name: string;
  stock: number;
};

export type Status = "preparing" | "shipped" | "delivered" | "cancelled";

export type Order = {
  id: number;
  userId: User["id"];
  productId: Product["id"];
  quantity: number;
  status: Status;
  createdAt: string;
};

export type OrderEventName =
  | "order-created"
  | "order-status"
  | "order-cancelled";

export type OrderEventPayload = {
  order: Order;
  previousStatus: Status | null;
};

export type StoredOrderEvent = {
  id: number;
  name: OrderEventName;
  data: OrderEventPayload;
  at: string;
};

export type StockEventPayload = {
  productId: Product["id"];
  stock: number;
  previousStock: number;
  reason: "order_created" | "order_cancelled";
  orderId: Order["id"];
};

export interface EventPublisher {
  publishOrderEvent(event: StoredOrderEvent): void;
  publishStockEvent(payload: StockEventPayload): void;
}

export const TERMINAL_STATUSES: readonly Status[] = ["delivered", "cancelled"];

export function isTerminalStatus(status: Status): boolean {
  return TERMINAL_STATUSES.includes(status);
}
