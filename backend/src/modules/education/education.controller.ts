import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { EducationService } from './education.service';
import type { CreateEducationInput, UpdateEducationInput } from './education.schema';

export class EducationController {
  constructor(private readonly service: EducationService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const items = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { education: items });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.create(
      req.user.id,
      req.tenant.id,
      req.body as CreateEducationInput
    );
    sendSuccess(res, item, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.update(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as UpdateEducationInput
    );
    sendSuccess(res, item);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Education record deleted.' });
  };
}
