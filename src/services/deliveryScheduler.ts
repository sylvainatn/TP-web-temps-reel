export class DeliveryScheduler {
  private readonly timers = new Map<number, NodeJS.Timeout>();

  constructor(private readonly onDue: (orderId: number) => Promise<void>) {}

  schedule(orderId: number, delayMs: number): void {
    this.cancel(orderId);
    const timer = setTimeout(
      () => {
        this.timers.delete(orderId);
        this.onDue(orderId).catch((err: unknown) => {
          console.error(
            `[delivery] échec de la livraison automatique #${orderId}`,
            err,
          );
        });
      },
      Math.max(0, delayMs),
    );
    this.timers.set(orderId, timer);
  }

  cancel(orderId: number): void {
    const timer = this.timers.get(orderId);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(orderId);
    }
  }

  cancelAll(): void {
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();
  }

  get pending(): number {
    return this.timers.size;
  }
}
