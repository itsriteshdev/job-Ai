import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobSourcesService } from './jobSources.service';

export class JobSourcesController {
  constructor(private readonly service: JobSourcesService) {}

  list = async (_req: Request, res: Response): Promise<void> => {
    const sources = await this.service.list();
    sendSuccess(res, { sources });
  };

  getStatus = async (req: Request, res: Response): Promise<void> => {
    const status = await this.service.getStatus(req.params.id as string);
    sendSuccess(res, status);
  };

  triggerSync = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.triggerSync(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, result, result.mode === 'bullmq' ? 202 : 200);
  };

  listLogs = async (req: Request, res: Response): Promise<void> => {
    if (!req.tenant) throw ApiError.unauthorized();
    const logs = await this.service.listLogs(req.tenant.id);
    sendSuccess(res, { logs });
  };
}
