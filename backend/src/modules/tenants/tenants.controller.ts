import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { TenantsService } from './tenants.service';
import type { UpdateTenantNameInput } from './tenants.schema';

export class TenantsController {
  constructor(private readonly tenantsService: TenantsService) {}

  getCurrent = async (req: Request, res: Response): Promise<void> => {
    if (!req.tenant) throw ApiError.unauthorized();
    const tenant = await this.tenantsService.getCurrentTenant(
      req.tenant.id,
      req.tenant.role
    );
    sendSuccess(res, tenant);
  };

  getMembers = async (req: Request, res: Response): Promise<void> => {
    if (!req.tenant) throw ApiError.unauthorized();
    const members = await this.tenantsService.getTenantMembers(req.tenant.id);
    sendSuccess(res, { members });
  };

  updateCurrent = async (req: Request, res: Response): Promise<void> => {
    if (!req.tenant) throw ApiError.unauthorized();
    const tenant = await this.tenantsService.updateTenantName(
      req.tenant.id,
      req.tenant.role,
      req.body as UpdateTenantNameInput
    );
    sendSuccess(res, tenant);
  };
}
