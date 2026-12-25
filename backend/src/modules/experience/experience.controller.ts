import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { ExperienceService } from './experience.service';
import type { CreateExperienceInput, UpdateExperienceInput } from './experience.schema';

export class ExperienceController {
  constructor(private readonly service: ExperienceService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const items = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { experience: items });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.create(
      req.user.id,
      req.tenant.id,
      req.body as CreateExperienceInput
    );
    sendSuccess(res, item, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.update(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as UpdateExperienceInput
    );
    sendSuccess(res, item);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Experience record deleted.' });
  };
}
