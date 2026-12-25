import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import { clearCsrfCookie, clearRefreshTokenCookie } from '../../utils/cookies';
import type { AuthService } from '../auth/auth.service';
import type { ChangePasswordInput } from '../auth/auth.schema';
import type { UsersService } from './users.service';
import type { DeleteAccountInput, UpdatePrivacySettingsInput } from './users.schema';

export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly authService: AuthService
  ) {}

  getPrivacySettings = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const settings = await this.usersService.getPrivacySettings(req.user.id);
    sendSuccess(res, settings);
  };

  updatePrivacySettings = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    const settings = await this.usersService.updatePrivacySettings(
      req.user.id,
      req.body as UpdatePrivacySettingsInput
    );
    sendSuccess(res, settings);
  };

  changePassword = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    await this.authService.changePassword(req.user.id, req.body as ChangePasswordInput);
    clearRefreshTokenCookie(res);
    clearCsrfCookie(res);
    sendSuccess(res, {
      message: 'Password updated successfully. Please sign in again with your new password.',
    });
  };

  deleteAccount = async (req: Request, res: Response): Promise<void> => {
    if (!req.user) throw ApiError.unauthorized();
    await this.usersService.deleteAccount(req.user.id, req.body as DeleteAccountInput);
    clearRefreshTokenCookie(res);
    clearCsrfCookie(res);
    sendSuccess(res, {
      message: 'Your account and personal workspace have been permanently deleted.',
    });
  };
}
