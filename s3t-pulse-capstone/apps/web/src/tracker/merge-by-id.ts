/** Puts the item first and drops an older copy with the same _id. */
export function mergeById<T extends { _id: string }>(prev: T[], item: T): T[] {
  return [item, ...prev.filter((p) => p._id !== item._id)];
}
