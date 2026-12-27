import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobsService } from './jobs.service';
import type { ListJobsQuery, ManualJobInput, SubmitJobUrlInput } from './jobs.schema';

export class JobsController {
  constructor(private readonly service: JobsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.list(
      req.user.id,
      req.tenant.id,
      (req.validatedQuery ?? req.query) as unknown as ListJobsQuery
    );
    sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const job = await this.service.getById(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, job);
  };

  createManual = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const job = await this.service.createManual(
      req.user.id,
      req.tenant.id,
      req.body as ManualJobInput
    );
    sendSuccess(res, job, 201);
  };

  submitUrl = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.submitUrl(
      req.user.id,
      req.tenant.id,
      req.body as SubmitJobUrlInput
    );
    sendSuccess(res, result, result.saved ? 201 : 200);
  };
}
