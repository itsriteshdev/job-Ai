import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import type { ObservabilityFilters, ObservabilityService } from './observability.service';

export class ObservabilityController {
  constructor(private readonly service: ObservabilityService) {}

  overview = async (req: Request, res: Response) => {
    const filters = (req.validatedQuery ?? req.query) as ObservabilityFilters;
    const data = await this.service.getOverview(req.tenant!.id, filters);
    sendSuccess(res, data);
  };

  metrics = async (req: Request, res: Response) => {
    const filters = (req.validatedQuery ?? req.query) as ObservabilityFilters;
    const data = await this.service.getMetrics(req.tenant!.id, filters);
    sendSuccess(res, data);
  };

  workflows = async (req: Request, res: Response) => {
    const data = await this.service.getWorkflowSummary(req.tenant!.id);
    sendSuccess(res, data);
  };

  executions = async (req: Request, res: Response) => {
    const filters = (req.validatedQuery ?? req.query) as ObservabilityFilters;
    const data = await this.service.listExecutions(req.tenant!.id, filters);
    sendSuccess(res, data);
  };

  executionById = async (req: Request, res: Response) => {
    const data = await this.service.getExecutionById(String(req.params.id), req.tenant!.id);
    sendSuccess(res, data);
  };

  integrationStatus = async (_req: Request, res: Response) => {
    const data = this.service.getIntegrationStatus();
    sendSuccess(res, data);
  };
}
