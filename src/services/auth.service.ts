import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";
import { comparePassword } from "../utils/password";
import { generateToken } from "../utils/jwt";

export const login = async (
  username: string,
  password: string
) => {
  const user = await prisma.user.findUnique({
    where: {
      username
    }
  });

  if (!user) {
    throw new AppError(
      401,
      "Invalid username or password"
    );
  }

  if (!user.isActive) {
    throw new AppError(
      401,
      "User account is disabled"
    );
  }

  const validPassword = await comparePassword(
    password,
    user.passwordHash
  );

  if (!validPassword) {
    throw new AppError(
      401,
      "Invalid username or password"
    );
  }

  const accessToken = generateToken({
    userId: user.id,
    role: user.role
  });

  return {
    accessToken,

    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role
    }
  };
};