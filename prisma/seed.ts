import { seedReferenceData } from "./reference-data";
import { prisma } from "./seed-client";

await seedReferenceData(prisma);
console.log(`Ready: ${await prisma.category.count()} categories, ${await prisma.policyDocument.count()} policies.`);
await prisma.$disconnect();
