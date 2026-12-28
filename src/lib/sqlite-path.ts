import fs from "fs";
import path from "path";

/**
 * Resolves the absolute filesystem path of the active SQLite database file
 * from DATABASE_URL, matching Prisma's relative-to-prisma/ resolution.
 */
export function resolveSqliteDbPath(): string {
  const raw = (process.env.DATABASE_URL || "file:./dev.db").trim();
  const stripped = raw.replace(/^file:/, "").split("?")[0];

  if (path.isAbsolute(stripped)) {
    return stripped;
  }

  // Prisma resolves relative SQLite paths against the prisma/ directory
  const prismaRelative = path.resolve(process.cwd(), "prisma", stripped);
  if (fs.existsSync(prismaRelative)) {
    return prismaRelative;
  }

  const cwdRelative = path.resolve(process.cwd(), stripped);
  if (fs.existsSync(cwdRelative)) {
    return cwdRelative;
  }

  return prismaRelative;
}
