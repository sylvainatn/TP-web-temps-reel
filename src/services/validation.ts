import { badRequest } from "../errors";

export type NewOrderInput = {
  userId: number;
  productId: number;
  quantity: number;
};

const MAX_QUANTITY = 10_000;

function isPositiveInt(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export function parseId(raw: string | undefined, label = "id"): number {
  if (raw === undefined || !/^\d+$/.test(raw)) {
    throw badRequest(`${label} invalide : un entier positif est attendu`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < 1) {
    throw badRequest(`${label} invalide : un entier positif est attendu`);
  }
  return value;
}

export function parseNewOrder(body: unknown): NewOrderInput {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    throw badRequest("Le corps de la requête doit être un objet JSON", [
      "corps JSON attendu : { userId, productId, quantity }",
    ]);
  }
  const record = body as Record<string, unknown>;
  const problems: string[] = [];

  for (const field of ["userId", "productId", "quantity"] as const) {
    const value = record[field];
    if (value === undefined || value === null) {
      problems.push(`${field} est obligatoire`);
    } else if (!isPositiveInt(value)) {
      problems.push(`${field} doit être un entier strictement positif`);
    }
  }
  if (isPositiveInt(record["quantity"]) && record["quantity"] > MAX_QUANTITY) {
    problems.push(`quantity ne peut pas dépasser ${MAX_QUANTITY}`);
  }
  if (problems.length > 0) throw badRequest("Commande invalide", problems);

  return {
    userId: record["userId"] as number,
    productId: record["productId"] as number,
    quantity: record["quantity"] as number,
  };
}

export function parseStatusBody(
  body: unknown,
): "preparing" | "shipped" | "delivered" | "cancelled" {
  const status =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)["status"]
      : undefined;
  if (status === undefined) throw badRequest("Le champ status est obligatoire");
  if (
    status !== "preparing" &&
    status !== "shipped" &&
    status !== "delivered" &&
    status !== "cancelled"
  ) {
    throw badRequest("status invalide", [
      "valeurs possibles : preparing, shipped, delivered, cancelled",
    ]);
  }
  return status;
}
