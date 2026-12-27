import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import type { AiEvaluationService } from './evaluation.service';

export class AiEvaluationController {
  constructor(private readonly service: AiEvaluationService) {}

  listDatasets = (_req: Request, res: Response) => {
    sendSuccess(res, { datasets: this.service.listDatasets() });
  };

  listRuns = async (req: Request, res: Response) => {
    const runs = await this.service.listRuns(req.tenant!.id);
    sendSuccess(res, { runs });
  };

  getRunById = async (req: Request, res: Response) => {
    const run = await this.service.getRunById(String(req.params.id), req.tenant!.id);
    sendSuccess(res, run);
  };

  run = async (req: Request, res: Response) => {
    const datasetName =
      typeof req.body?.datasetName === 'string' && req.body.datasetName.trim()
        ? req.body.datasetName.trim()
        : undefined;
    const runs = await this.service.runEvaluation(req.tenant!.id, req.user!.id, datasetName);
    sendSuccess(res, { runs }, 201);
  };
}
