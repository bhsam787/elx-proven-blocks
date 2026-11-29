// QA: lists the app's widgets for a shop (app data only).
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const rows = await prisma.widget.findMany({ select: { code: true, type: true, name: true, isDefault: true, updatedAt: true }, orderBy: { createdAt: "asc" } });
console.log(rows);
await prisma.$disconnect();
