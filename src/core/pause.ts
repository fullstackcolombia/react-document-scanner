/** Lets the browser paint and answer input between two heavy steps. */
type Scheduler = { yield?: () => Promise<void> };

export function pause(): Promise<void> {
  const { scheduler } = globalThis as { scheduler?: Scheduler };
  return scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0));
}
