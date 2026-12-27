import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { SavedJobsService } from './savedJobs.service';
import type { SaveJobInput, UpdateSavedJobInput } from './savedJobs.schema';

export class SavedJobsController {
  constructor(private readonly service: SavedJobsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const savedJobs = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { savedJobs });
  };

  save = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.save(
      req.user.id,
      req.tenant.id,
      req.params.jobId as string,
      (req.body ?? {}) as SaveJobInput
    );
    sendSuccess(res, item, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.update(
      req.user.id,
      req.tenant.id,
      req.params.jobId as string,
      req.body as UpdateSavedJobInput
    );
    sendSuccess(res, item);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.user.id, req.tenant.id, req.params.jobId as string);
    sendSuccess(res, { message: 'Removed from saved jobs.' });
  };
}
