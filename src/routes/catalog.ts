import { Router } from "express";
import type { CatalogService } from "../services/catalogService";
import { parseId } from "../services/validation";

export function catalogRouter(catalog: CatalogService): Router {
  const router = Router();

  router.get("/users", async (_req, res) => {
    res.json(await catalog.listUsers());
  });


  router.get("/users/:id", async (req, res) => {
    res.json(await catalog.getUser(parseId(req.params.id, "id d'utilisateur")));
  });


  router.get("/products", async (_req, res) => {
    res.json(await catalog.listProducts());
  });

  
  router.get("/products/:id", async (req, res) => {
    res.json(await catalog.getProduct(parseId(req.params.id, "id de produit")));
  });

  return router;
}
