export interface GracefulShutdownTarget {
  close: () => Promise<void>;
}

export class GracefulShutdownController {
  private shutdownInProgress = false;
  private readonly targets = new Set<GracefulShutdownTarget>();

  public register(target: GracefulShutdownTarget): void {
    this.targets.add(target);
  }

  public attachProcessSignals(): void {
    const onSignal = async () => {
      await this.shutdown();
      process.exit(0);
    };

    process.on("SIGINT", onSignal);
    process.on("SIGTERM", onSignal);
  }

  public async shutdown(): Promise<void> {
    if (this.shutdownInProgress) {
      return;
    }

    this.shutdownInProgress = true;
    const closers = Array.from(this.targets);

    for (const target of closers) {
      await target.close();
    }
  }
}
