import type { Product, User } from "../types";
import type { Store } from "./store";

const USERS: User[] = [
  {
    id: 1,
    name: "Anton Sylvain",
    username: "sylvain",
    email: "sylvain@example.com",
  },
  { id: 2, name: "Anton Toto", username: "toto", email: "toto@example.com" },
];

const PRODUCTS: Product[] = [
  { id: 1, name: "Stylo", stock: 10 },
  { id: 2, name: "Cahier", stock: 25 },
  { id: 3, name: "Gomme", stock: 5 },
  { id: 4, name: "Règle", stock: 8 },
];

export async function seedIfEmpty(store: Store): Promise<boolean> {
  const [users, products, orders] = await Promise.all([
    store.listUsers(),
    store.listProducts(),
    store.listOrders(),
  ]);
  if (users.length > 0 || products.length > 0 || orders.length > 0)
    return false;
  await store.saveUsers(USERS);
  await store.saveProducts(PRODUCTS);
  return true;
}
