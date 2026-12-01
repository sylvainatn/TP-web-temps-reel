import path from "node:path";
import { mkdirSync } from "node:fs";
import { Config, JsonDB } from "node-json-db";
import type { Order, Product, StoredOrderEvent, User } from "../types";

export class Store {
  private readonly db: JsonDB;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.db = new JsonDB(new Config(path.join(dataDir, "db"), true, true, "/"));
  }

  listUsers(): Promise<User[]> {
    return this.db.getObjectDefault<User[]>("/users", []);
  }

  async findUser(id: number): Promise<User | undefined> {
    return (await this.listUsers()).find((u) => u.id === id);
  }

  saveUsers(users: User[]): Promise<void> {
    return this.db.push("/users", users, true);
  }

  listProducts(): Promise<Product[]> {
    return this.db.getObjectDefault<Product[]>("/products", []);
  }

  async findProduct(id: number): Promise<Product | undefined> {
    return (await this.listProducts()).find((p) => p.id === id);
  }

  saveProducts(products: Product[]): Promise<void> {
    return this.db.push("/products", products, true);
  }

  async updateProduct(product: Product): Promise<void> {
    const products = await this.listProducts();
    await this.saveProducts(
      products.map((p) => (p.id === product.id ? product : p)),
    );
  }

  listOrders(): Promise<Order[]> {
    return this.db.getObjectDefault<Order[]>("/orders", []);
  }

  async findOrder(id: number): Promise<Order | undefined> {
    return (await this.listOrders()).find((o) => o.id === id);
  }

  async nextOrderId(): Promise<number> {
    const orders = await this.listOrders();
    return orders.reduce((max, o) => Math.max(max, o.id), 0) + 1;
  }

  async insertOrder(order: Order): Promise<void> {
    await this.db.push("/orders[]", order, true);
  }

  async updateOrder(order: Order): Promise<void> {
    const orders = await this.listOrders();
    await this.db.push(
      "/orders",
      orders.map((o) => (o.id === order.id ? order : o)),
      true,
    );
  }

  listOrderEvents(orderId: number): Promise<StoredOrderEvent[]> {
    return this.db.getObjectDefault<StoredOrderEvent[]>(
      `/events/${orderId}`,
      [],
    );
  }

  async appendOrderEvent(
    orderId: number,
    event: StoredOrderEvent,
  ): Promise<void> {
    await this.db.push(`/events/${orderId}[]`, event, true);
  }

  async listDeliveries(): Promise<Record<string, string>> {
    return this.db.getObjectDefault<Record<string, string>>("/deliveries", {});
  }

  setDelivery(orderId: number, dueAtIso: string): Promise<void> {
    return this.db.push(`/deliveries/${orderId}`, dueAtIso, true);
  }

  async deleteDelivery(orderId: number): Promise<void> {
    if (await this.db.exists(`/deliveries/${orderId}`)) {
      await this.db.delete(`/deliveries/${orderId}`);
    }
  }
}
