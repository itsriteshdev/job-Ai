import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobMatchingService } from './jobMatching.service';

export class JobMatchingController {
  constructor(private readonly service: JobMatchingService) {}

  matchJob = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const match = await this.service.matchJob(
      req.params.jobId as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, match);
  };

  matchAll = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.matchAllAnalyzed(req.user.id, req.tenant.id);
    sendSuccess(res, result);
  };

  getMatchForJob = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.getMatchForJob(
      req.params.jobId as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, result);
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const q = (req.validatedQuery ?? req.query) as Record<string, unknown>;
    const minScore =
      q.minScore !== undefined && q.minScore !== '' ? Number(q.minScore) : undefined;
    const confidence = typeof q.confidence === 'string' && q.confidence ? q.confidence : undefined;
    const search = typeof q.search === 'string' && q.search ? q.search : undefined;
    const result = await this.service.listMatches(req.user.id, req.tenant.id, {
      minScore: Number.isFinite(minScore) ? minScore : undefined,
      confidence,
      search,
    });
    sendSuccess(res, result);
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const match = await this.service.getMatchById(
      req.params.matchId as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, match);
  };

  getTaxonomy = async (_req: Request, res: Response): Promise<void> => {
    const taxonomy = await this.service.getTaxonomy();
    sendSuccess(res, { taxonomy });
  };
}
