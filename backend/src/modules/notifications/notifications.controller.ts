import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { NotificationsService } from './notifications.service';
import type { UpdateNotificationPreferencesInput } from './notifications.schema';

export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  getPreferences = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const preferences = await this.notificationsService.getPreferences(req.user.id);
    sendSuccess(res, preferences);
  };

  updatePreferences = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const preferences = await this.notificationsService.updatePreferences(
      req.user.id,
      req.body as UpdateNotificationPreferencesInput
    );
    sendSuccess(res, preferences);
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const rawLimit = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(rawLimit) ? rawLimit : 20;
    const result = await this.notificationsService.listNotifications(
      req.tenant.id,
      req.user.id,
      limit
    );
    sendSuccess(res, result);
  };
}
