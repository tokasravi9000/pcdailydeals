import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";

/** Append-only record of admin changes ("category.update", "source.run" …). */
export async function audit(
  userId: string | null,
  action: string,
  entity: string,
  entityId: string,
  data?: Prisma.InputJsonValue,
) {
  await db.auditLog.create({ data: { userId, action, entity, entityId, data } });
}
