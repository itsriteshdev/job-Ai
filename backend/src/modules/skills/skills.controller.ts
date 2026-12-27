import type { Request, Response } from 'express';
import type { SkillCategory } from '@prisma/client';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { SkillsService } from './skills.service';
import type { CreateSkillInput, UpdateSkillInput } from './skills.schema';

export class SkillsController {
  constructor(private readonly service: SkillsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const q = (req.validatedQuery ?? req.query) as Record<string, unknown>;
    const search = typeof q.search === 'string' ? q.search : undefined;
    const category =
      typeof q.category === 'string' ? (q.category as SkillCategory) : undefined;
    const items = await this.service.list(req.user.id, req.tenant.id, { search, category });
    sendSuccess(res, { skills: items });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.create(
      req.user.id,
      req.tenant.id,
      req.body as CreateSkillInput
    );
    sendSuccess(res, item, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.update(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as UpdateSkillInput
    );
    sendSuccess(res, item);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Skill removed.' });
  };
}
