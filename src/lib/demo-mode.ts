export function isFrontendOnly(): boolean {
  return process.env.FRONTEND_ONLY === "true" || !process.env.DATABASE_URL;
}
