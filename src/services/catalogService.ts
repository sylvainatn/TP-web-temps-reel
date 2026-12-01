import { notFound } from "../errors";
import type { Store } from "../store/store";
import type { Product, User } from "../types";

export class CatalogService {
  constructor(private readonly store: Store) {}

  listUsers(): Promise<User[]> {
    return this.store.listUsers();
  }

  async getUser(id: number): Promise<User> {
    const user = await this.store.findUser(id);
    if (!user) throw notFound(`Utilisateur ${id} introuvable`);
    return user;
  }

  listProducts(): Promise<Product[]> {
    return this.store.listProducts();
  }

  async getProduct(id: number): Promise<Product> {
    const product = await this.store.findProduct(id);
    if (!product) throw notFound(`Produit ${id} introuvable`);
    return product;
  }
}
