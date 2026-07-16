import type { User } from '../domain/entities.js';
import { UserNotFound } from '../domain/errors.js';
import type { NewUser, UnitOfWork } from '../ports/repositories.js';

export interface UserService {
  create(user: NewUser): Promise<User>;
  list(): Promise<User[]>;
  get(userId: string): Promise<User>;
}

export function createUserService(unitOfWork: UnitOfWork): UserService {
  return {
    async create(user: NewUser): Promise<User> {
      return unitOfWork.run((repositories) => repositories.users.create(user));
    },

    async list(): Promise<User[]> {
      return unitOfWork.run((repositories) => repositories.users.list());
    },

    async get(userId: string): Promise<User> {
      return unitOfWork.run(async (repositories) => {
        const user = await repositories.users.findById(userId);

        if (!user) {
          throw new UserNotFound(userId);
        }

        return user;
      });
    },
  };
}
