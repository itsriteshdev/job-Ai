import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import { generateCsrfToken } from '../../utils/crypto';
import {
  clearCsrfCookie,
  clearRefreshTokenCookie,
  REFRESH_TOKEN_COOKIE_NAME,
  setCsrfCookie,
  setRefreshTokenCookie,
} from '../../utils/cookies';
import type { AuthService } from './auth.service';
import type {
  ForgotPasswordInput,
  LoginInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.schema';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  private extractMetadata(req: Request) {
    return {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    };
  }

  getCsrfToken = async (_req: Request, res: Response): Promise<void> => {
    const csrfToken = generateCsrfToken();
    setCsrfCookie(res, csrfToken);
    sendSuccess(res, { csrfToken });
  };

  register = async (req: Request, res: Response): Promise<void> => {
    const session = await this.authService.register(
      req.body as RegisterInput,
      this.extractMetadata(req)
    );

    setRefreshTokenCookie(
      res,
      session.refreshToken,
      session.refreshTokenExpiresAt,
      session.rememberMe
    );
    setCsrfCookie(res, session.csrfToken);

    sendSuccess(
      res,
      {
        accessToken: session.accessToken,
        csrfToken: session.csrfToken,
        user: session.user,
        tenant: session.tenant,
      },
      201
    );
  };

  login = async (req: Request, res: Response): Promise<void> => {
    const session = await this.authService.login(
      req.body as LoginInput,
      this.extractMetadata(req)
    );

    setRefreshTokenCookie(
      res,
      session.refreshToken,
      session.refreshTokenExpiresAt,
      session.rememberMe
    );
    setCsrfCookie(res, session.csrfToken);

    sendSuccess(res, {
      accessToken: session.accessToken,
      csrfToken: session.csrfToken,
      user: session.user,
      tenant: session.tenant,
    });
  };

  refresh = async (req: Request, res: Response): Promise<void> => {
    const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as string | undefined;
    const session = await this.authService.refresh(
      rawRefreshToken,
      this.extractMetadata(req)
    );

    setRefreshTokenCookie(
      res,
      session.refreshToken,
      session.refreshTokenExpiresAt,
      session.rememberMe
    );
    setCsrfCookie(res, session.csrfToken);

    sendSuccess(res, {
      accessToken: session.accessToken,
      csrfToken: session.csrfToken,
      user: session.user,
      tenant: session.tenant,
    });
  };

  logout = async (req: Request, res: Response): Promise<void> => {
    const rawRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE_NAME] as string | undefined;
    await this.authService.logout(rawRefreshToken);

    clearRefreshTokenCookie(res);
    clearCsrfCookie(res);

    sendSuccess(res, { message: 'Signed out successfully.' });
  };

  me = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) {
      throw ApiError.unauthorized();
    }
    const result = await this.authService.getCurrentUser(req.user.id, req.tenant.id);
    sendSuccess(res, result);
  };

  forgotPassword = async (req: Request, res: Response): Promise<void> => {
    const result = await this.authService.requestPasswordReset(
      req.body as ForgotPasswordInput
    );
    sendSuccess(res, { message: result.message });
  };

  resetPassword = async (req: Request, res: Response): Promise<void> => {
    await this.authService.resetPassword(req.body as ResetPasswordInput);
    clearRefreshTokenCookie(res);
    clearCsrfCookie(res);
    sendSuccess(res, {
      message: 'Your password has been reset successfully. Please sign in with your new password.',
    });
  };
}
