import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobAnalysisService } from './jobAnalysis.service';

export class JobAnalysisController {
  constructor(private readonly service: JobAnalysisService) {}

  analyze = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const sync = req.body?.sync !== false;
    const result = await this.service.analyzeJob(
      req.params.jobId as string,
      req.user.id,
      req.tenant.id,
      { forceReanalyze: false, sync }
    );
    sendSuccess(res, result, result.cached ? 200 : result.mode === 'bullmq' ? 202 : 200);
  };

  reanalyze = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const sync = req.body?.sync !== false;
    const result = await this.service.analyzeJob(
      req.params.jobId as string,
      req.user.id,
      req.tenant.id,
      { forceReanalyze: true, sync }
    );
    sendSuccess(res, result, result.mode === 'bullmq' ? 202 : 200);
  };

  getLatest = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.getLatestAnalysis(
      req.params.jobId as string,
      req.tenant.id
    );
    sendSuccess(res, result);
  };

  getHistory = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.getHistory(req.params.jobId as string, req.tenant.id);
    sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.getAnalysisById(
      req.params.analysisId as string,
      req.tenant.id
    );
    sendSuccess(res, result);
  };
}
