import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { JobAlertsService } from './jobAlerts.service';
import type { CreateJobAlertInput, UpdateJobAlertInput } from './jobAlerts.schema';

export class JobAlertsController {
  constructor(private readonly service: JobAlertsService) {}

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const alerts = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { alerts });
  };

  create = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const alert = await this.service.create(
      req.user.id,
      req.tenant.id,
      req.body as CreateJobAlertInput
    );
    sendSuccess(res, alert, 201);
  };

  update = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const alert = await this.service.update(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as UpdateJobAlertInput
    );
    sendSuccess(res, alert);
  };

  toggle = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const alert = await this.service.toggle(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, alert);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Job alert deleted.' });
  };

  listNotifications = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const notifications = await this.service.listJobNotifications(req.user.id, req.tenant.id);
    sendSuccess(res, { notifications });
  };

  markRead = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const notification = await this.service.markNotificationRead(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, notification);
  };
}
