import { BadRequestException } from '@nestjs/common';
import type { UserRole } from '@dreamstudio/shared';
import type { PrismaService } from '../prisma/prisma.service';
import type { AuthService } from './auth.service';

export interface NewUser {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  companyId: string;
}

/**
 * Creates a user with Better Auth (hashes the password, creates the sign-in account),
 * then links the company — a field only our server writes.
 */
export async function createCompanyUser(
  authService: AuthService,
  prisma: PrismaService,
  input: NewUser,
): Promise<string> {
  let userId: string;
  try {
    const result = await authService.auth.api.createUser({
      body: { name: input.name, email: input.email, password: input.password, role: input.role },
    });
    userId = result.user.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'The user could not be created.';
    throw new BadRequestException(
      /exist/i.test(message) ? 'A user with this email address already exists.' : message,
    );
  }
  await prisma.user.update({
    where: { id: userId },
    data: { companyId: input.companyId, emailVerified: true },
  });
  return userId;
}
