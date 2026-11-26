import { Request } from "express";

export interface ListParams {
  page: number;
  pageSize: number;
  offset: number;
  search: string | null;
  sortBy: string;
  sortDir: "ASC" | "DESC";
}

/** Parses common ?page, ?pageSize, ?search, ?sortBy, ?sortDir query params with safe defaults. */
export function parseListParams(req: Request, opts: { allowedSort: string[]; defaultSort?: string }): ListParams {
  const page = Math.max(1, parseInt((req.query.page as string) || "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt((req.query.pageSize as string) || "20", 10) || 20));
  const search = (req.query.search as string) || null;
  let sortBy = (req.query.sortBy as string) || opts.defaultSort || opts.allowedSort[0];
  if (!opts.allowedSort.includes(sortBy)) sortBy = opts.defaultSort || opts.allowedSort[0];
  const sortDir = ((req.query.sortDir as string) || "DESC").toUpperCase() === "ASC" ? "ASC" : "DESC";
  return { page, pageSize, offset: (page - 1) * pageSize, search, sortBy, sortDir };
}

export function paginationMeta(page: number, pageSize: number, total: number) {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}
