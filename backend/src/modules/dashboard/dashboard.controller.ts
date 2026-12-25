import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { DashboardService } from './dashboard.service';

export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  getOverview = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) {
      throw ApiError.unauthorized();
    }
    const overview = await this.dashboardService.getOverview(
      req.user.id,
      req.tenant.id,
      req.tenant.role
    );
    sendSuccess(res, overview);
  };
}
