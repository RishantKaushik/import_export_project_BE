import { PrismaClient, UserRole } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcrypt";
import "dotenv/config";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not configured"
  );
}

const adapter = new PrismaPg({
  connectionString
});

const prisma = new PrismaClient({
  adapter
});

async function main() {
  const passwordHash = await bcrypt.hash(
    "Admin@123",
    12
  );

  const admin = await prisma.user.upsert({
    where: {
      username: "admin"
    },

    update: {},

    create: {
      name: "System Administrator",
      username: "admin",
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true
    }
  });

  console.log("Admin user ready:");

  console.log({
    id: admin.id,
    username: admin.username,
    role: admin.role
  });
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });