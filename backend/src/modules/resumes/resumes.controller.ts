import type { Request, Response } from 'express';
import { ApiError } from '../../utils/apiError';
import { sendSuccess } from '../../utils/apiResponse';
import type { ResumesService } from './resumes.service';
import type { ConfirmExtractionInput } from './resumes.schema';

export class ResumesController {
  constructor(private readonly service: ResumesService) {}

  upload = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    if (!req.file) {
      throw ApiError.badRequest('Please attach a PDF or DOCX file.', undefined, 'FILE_REQUIRED');
    }
    const title = typeof req.body?.title === 'string' ? req.body.title : undefined;
    const resume = await this.service.upload(req.user.id, req.tenant.id, req.file, title);
    sendSuccess(res, resume, 201);
  };

  list = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const resumes = await this.service.list(req.user.id, req.tenant.id);
    sendSuccess(res, { resumes });
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const resume = await this.service.getById(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, resume);
  };

  download = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const { buffer, fileName, mimeType } = await this.service.getDownloadStream(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );

    const safeFileName = fileName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  };

  setPrimary = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const resume = await this.service.setPrimary(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, resume);
  };

  remove = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    await this.service.remove(req.params.id as string, req.user.id, req.tenant.id);
    sendSuccess(res, { message: 'Resume deleted successfully.' });
  };

  extract = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const extraction = await this.service.extract(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, extraction);
  };

  getExtraction = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.getExtraction(
      req.params.id as string,
      req.user.id,
      req.tenant.id
    );
    sendSuccess(res, result);
  };

  confirmExtraction = async (req: Request, res: Response): Promise<void> => {
    if (!req.user || !req.tenant) throw ApiError.unauthorized();
    const result = await this.service.confirmExtraction(
      req.params.id as string,
      req.user.id,
      req.tenant.id,
      req.body as ConfirmExtractionInput
    );
    sendSuccess(res, result);
  };
}
