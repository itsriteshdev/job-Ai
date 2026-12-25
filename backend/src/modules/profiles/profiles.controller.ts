import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { ProfilesService } from './profiles.service';
import type { UpdateProfileInput } from './profiles.schema';

export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  getProfile = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const profile = await this.profilesService.getProfile(req.user.id, req.tenant.id);
    sendSuccess(res, profile);
  };

  updateProfile = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const profile = await this.profilesService.updateProfile(
      req.user.id,
      req.tenant.id,
      req.body as UpdateProfileInput
    );
    sendSuccess(res, profile);
  };

  getCompletion = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const completion = await this.profilesService.getCompletion(req.user.id, req.tenant.id);
    sendSuccess(res, completion);
  };
}
