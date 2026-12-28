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
  const existingAdmin = await prisma.user.findUnique({
    where: { username: "admin" }
  });

  if (existingAdmin) {
    console.log("Admin user already exists. Nothing was changed.");
    return;
  }

  const password = process.env.SEED_ADMIN_PASSWORD;

  if (!password || password.length < 8) {
    throw new Error(
      "Set SEED_ADMIN_PASSWORD to a password of at least 8 characters"
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const admin = await prisma.user.create({
    data: {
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