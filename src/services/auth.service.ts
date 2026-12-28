import { AppError } from "../utils/app-error";
import { prisma } from "../config/database";
import { comparePassword, hashPassword } from "../utils/password";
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

  // Checked after the password, so that a stranger cannot find out which
  // accounts exist.
  if (!user.isActive) {
    throw new AppError(401, "User account is disabled");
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

export const changePassword = async (
  userId: number,
  currentPassword: string,
  newPassword: string
): Promise<void> => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId }
  });

  // 400, not 401: the session is fine, only the typed password is wrong.
  if (!(await comparePassword(currentPassword, user.passwordHash))) {
    throw new AppError(400, "The current password is not correct");
  }

  if (currentPassword === newPassword) {
    throw new AppError(
      400,
      "The new password must be different from the current one"
    );
  }

  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash: await hashPassword(newPassword) }
  });
};
