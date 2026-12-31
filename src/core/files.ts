/** Files carried by a drop or a paste. */
export function transferredFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (data.files?.length) return Array.from(data.files);
  // Some browsers expose a pasted screenshot only through the items.
  return Array.from(data.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => !!file);
}

export const carriesFiles = (data: DataTransfer | null): boolean =>
  Array.from(data?.types ?? []).includes('Files');
