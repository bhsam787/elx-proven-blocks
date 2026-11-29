// QA cleanup: clears the custom CSS of every widget of a type (default: all).
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const type = process.argv[2];
const n = type
  ? await prisma.$executeRaw`UPDATE "Widget" SET "customCss" = '' WHERE "type" = ${type}`
  : await prisma.$executeRaw`UPDATE "Widget" SET "customCss" = ''`;
console.log("cleared", n);
await prisma.$disconnect();
