# TP noté Web Temps Réel 1 — Suivi de commandes en direct (SSE)

**Dépôt Git :** <https://github.com/sylvainatn/TP-web-temps-reel>

## Lancement

Seul Docker est nécessaire :

```bash
docker compose up --build -d
```

L'application répond sur <http://localhost:3000>.

- Tableau de bord : <http://localhost:3000/>
- Page de suivi d'une commande : <http://localhost:3000/track.html?orderId=1>

## API REST

Corps et réponses en JSON. Toute erreur a la forme :

```json
{ "error": { "code": "INSUFFICIENT_STOCK", "message": "…", "details": ["…"] } }
```

(`details` n'apparaît que pour les erreurs de validation.)

### Lecture

| Verbe | Chemin | Réponses |
|---|---|---|
| GET | `/users` | `200` tableau de `User` |
| GET | `/users/:id` | `200` `User` · `400` id invalide · `404` inconnu |
| GET | `/products` | `200` tableau de `Product` (avec `stock`) |
| GET | `/products/:id` | `200` `Product` · `400` · `404` |
| GET | `/orders` | `200` tableau de `Order`. Filtres optionnels : `?status=shipped&userId=1` · `400` filtre invalide |
| GET | `/orders/:id` | `200` `Order` · `400` id invalide · `404` commande inconnue |

### Création

`POST /orders` — corps : `{ "userId": 1, "productId": 2, "quantity": 3 }`

| Code | Cas |
|---|---|
| `201` | commande créée (statut `preparing`, en-tête `Location: /orders/:id`), le stock diminue |
| `400` | corps absent / JSON invalide, champ manquant, non entier, ≤ 0 ou > 10 000 |
| `422` | `UNKNOWN_USER` : client inexistant · `UNKNOWN_PRODUCT` : produit inexistant |
| `409` | `INSUFFICIENT_STOCK` : stock insuffisant (le stock n'est pas modifié) |

### Changement de statut

`PATCH /orders/:id/status` — corps : `{ "status": "shipped" }` puis `{ "status": "delivered" }`

| Code | Cas |
|---|---|
| `200` | commande mise à jour (`shipped` planifie la livraison automatique à +20 s) |
| `400` | id invalide, `status` absent ou hors `preparing / shipped / delivered / cancelled` |
| `404` | commande inconnue |
| `409` | `INVALID_TRANSITION` : saut (`preparing → delivered`), retour arrière, même statut, ou commande déjà terminée |

Le seul ordre accepté est `preparing → shipped → delivered`. `{ "status": "cancelled" }` est équivalent à l'annulation ci-dessous.

### Annulation

`POST /orders/:id/cancel` — sans corps.

| Code | Cas |
|---|---|
| `200` | commande conservée avec le statut `cancelled`, stock rendu au produit |
| `400` | id invalide |
| `404` | commande inconnue |
| `409` | `CANCEL_NOT_ALLOWED` : la commande n'est pas en `preparing` (expédiée, livrée ou déjà annulée) |

### Flux temps réel (SSE)

| Verbe | Chemin | Contenu |
|---|---|---|
| GET | `/events` | flux global : événements de commandes **et** de stock |
| GET | `/orders/:id/events` | flux d'**une seule commande**, filtré par le serveur |

`/orders/:id/events` : `400` id invalide · `404` commande inconnue · `204` commande terminée dont le client a déjà tout reçu (le navigateur ne se reconnecte plus) · sinon `200 text/event-stream`. Reprise après coupure avec l'en-tête `Last-Event-ID`.

| Événement | Quand | `data` (JSON) | Flux |
|---|---|---|---|
| `order-created` | création d'une commande | `{ order, previousStatus: null }` | global + commande |
| `order-status` | expédiée, livrée (manuelle ou automatique) | `{ order, previousStatus }` | global + commande |
| `order-cancelled` | annulation | `{ order, previousStatus }` | global + commande |
| `stock-updated` | variation de stock (création, annulation) | `{ productId, stock, previousStock, reason, orderId }` | global uniquement |

Toute autre route renvoie `404` JSON.

## Exigences et bonus

| | Statut |
|---|---|
| F1 persistance JsonDB, ≥ 3 produits, 2 utilisateurs | ✅ terminé |
| F2 création de commande, validations, stock | ✅ terminé |
| F3 transitions de statut | ✅ terminé |
| F4 annulation et stock rendu | ✅ terminé |
| F5 livraison automatique à 20 s | ✅ terminé |
| F6 API REST documentée | ✅ terminé |
| F7 diffusion SSE (commandes et stock, événements nommés) | ✅ terminé |
| F8 abonnés retirés à la déconnexion | ✅ terminé |
| F9 page de suivi en direct | ✅ terminé |
| F10 filtrage par commande côté serveur | ✅ terminé |
| B1 reprise des événements manqués | ✅ terminé |
| B2 fin du flux sans reconnexion | ✅ terminé |
| B3 délai de reconnexion de 5 s | ✅ terminé |
| B4 connexion maintenue derrière un proxy (30 s) | ✅ terminé |
