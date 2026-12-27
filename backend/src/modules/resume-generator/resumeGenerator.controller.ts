import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/apiResponse';
import type { ResumeGeneratorService } from './resumeGenerator.service';
import type { ResumeTemplateKey } from './resumeGenerator.types';

export class ResumeGeneratorController {
  constructor(private readonly service: ResumeGeneratorService) {}

  listTemplates = async (_req: Request, res: Response) => {
    const templates = await this.service.listTemplates();
    sendSuccess(res, { templates });
  };

  generate = async (req: Request, res: Response) => {
    const resume = await this.service.generate(req.user!.id, req.tenant!.id, req.body);
    sendSuccess(res, resume, 201);
  };

  list = async (req: Request, res: Response) => {
    const query = (req.validatedQuery ?? req.query) as { jobId?: string; search?: string };
    const resumes = await this.service.list(req.user!.id, req.tenant!.id, query);
    sendSuccess(res, { resumes });
  };

  getById = async (req: Request, res: Response) => {
    const resume = await this.service.getById(String(req.params.id), req.user!.id, req.tenant!.id);
    sendSuccess(res, resume);
  };

  update = async (req: Request, res: Response) => {
    const resume = await this.service.update(
      String(req.params.id),
      req.user!.id,
      req.tenant!.id,
      req.body
    );
    sendSuccess(res, resume);
  };

  getHistory = async (req: Request, res: Response) => {
    const history = await this.service.getHistory(
      String(req.params.id),
      req.user!.id,
      req.tenant!.id
    );
    sendSuccess(res, { history });
  };

  previewHtml = async (req: Request, res: Response) => {
    const templateKey =
      typeof req.query.templateKey === 'string'
        ? (req.query.templateKey as ResumeTemplateKey)
        : undefined;
    const html = await this.service.getPreviewHtml(
      String(req.params.id),
      req.user!.id,
      req.tenant!.id,
      templateKey
    );
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(html);
  };

  exportPdf = async (req: Request, res: Response) => {
    const exported = await this.service.exportPdf(
      String(req.params.id),
      req.user!.id,
      req.tenant!.id
    );
    sendSuccess(res, exported, 201);
  };

  listExports = async (req: Request, res: Response) => {
    const exports = await this.service.listExports(
      String(req.params.id),
      req.user!.id,
      req.tenant!.id
    );
    sendSuccess(res, { exports });
  };

  downloadExport = async (req: Request, res: Response) => {
    const file = await this.service.downloadExport(
      String(req.params.id),
      String(req.params.exportId),
      req.user!.id,
      req.tenant!.id
    );
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(file.buffer);
  };

  remove = async (req: Request, res: Response) => {
    await this.service.remove(String(req.params.id), req.user!.id, req.tenant!.id);
    sendSuccess(res, { deleted: true });
  };
}
