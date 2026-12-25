import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { ProjectsService } from './projects.service';
import type {
  CreateProjectInput,
  ReorderProjectsInput,
  UpdateProjectInput,
} from './projects.schema';

export class ProjectsController {
  constructor(private readonly service: ProjectsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const items = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { projects: items });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.create(
      req.user.id,
      req.tenant.id,
      req.body as CreateProjectInput
    );
    sendSuccess(res, item, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const item = await this.service.update(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as UpdateProjectInput
    );
    sendSuccess(res, item);
  };

  reorder = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const items = await this.service.reorder(
      req.user.id,
      req.tenant.id,
      req.body as ReorderProjectsInput
    );
    sendSuccess(res, { projects: items });
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Project deleted.' });
  };
}
