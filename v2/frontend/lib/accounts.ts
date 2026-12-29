export function accountPath(page: "/network" | "/investigation", account: string) {
  return `${page}?${new URLSearchParams({ account })}`
}
