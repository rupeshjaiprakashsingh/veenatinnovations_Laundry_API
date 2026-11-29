import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { CreateBannerDto, UpdateBannerDto } from './banner.dto';

/**
 * Normalizes banner image URLs so Google Drive share links (/file/d/<ID>/view, /open?id=<ID>, etc.)
 * automatically resolve to direct loadable image streams across Web, Admin Panel, and Android.
 */
export function normalizeBannerImageUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (!trimmed) return '';

  // Match https://drive.google.com/file/d/<FILE_ID>/...
  const fileDMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileDMatch && fileDMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${fileDMatch[1]}`;
  }

  // Match https://drive.google.com/open?id=<FILE_ID> or uc?id=<FILE_ID>
  const queryIdMatch = trimmed.match(/drive\.google\.com\/(?:open|uc|thumbnail)\?(?:[^#]*&)?id=([a-zA-Z0-9_-]+)/i);
  if (queryIdMatch && queryIdMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${queryIdMatch[1]}`;
  }

  return trimmed;
}

/**
 * Sorts banners by displayOrder ascending (1st, 2nd, 3rd...), breaking ties by id ascending.
 */
export function sortBannersByDisplayOrder<T extends { id: number; displayOrder?: number | null }>(banners: T[]): T[] {
  return [...banners].sort((a, b) => {
    const orderA = a.displayOrder && Number(a.displayOrder) > 0 ? Number(a.displayOrder) : 999999;
    const orderB = b.displayOrder && Number(b.displayOrder) > 0 ? Number(b.displayOrder) : 999999;
    if (orderA !== orderB) {
      return orderA - orderB;
    }
    return (a.id || 0) - (b.id || 0);
  });
}

@Injectable()
export class BannerService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    try {
      if ((this.prisma as any).$executeRawUnsafe) {
        await this.prisma.$executeRawUnsafe(
          `ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "displayOrder" INTEGER NOT NULL DEFAULT 1;`,
        );
        await this.prisma.$executeRawUnsafe(
          `ALTER TABLE "banners" ADD COLUMN IF NOT EXISTS "subtitle" TEXT;`,
        );
      }
    } catch (err) {
      console.warn('[BANNER] Auto-schema column check warning:', err);
    }
  }

  async create(dto: CreateBannerDto) {
    let resolvedOrder =
      dto.displayOrder !== undefined && Number(dto.displayOrder) > 0
        ? Math.floor(Number(dto.displayOrder))
        : undefined;

    if (!resolvedOrder) {
      const existing = await this.prisma.banner.findMany();
      const maxOrder = existing.reduce(
        (max, b: any) => Math.max(max, Number(b.displayOrder) || 0),
        0,
      );
      resolvedOrder = maxOrder + 1;
    }

    const created = await this.prisma.banner.create({
      data: {
        title: dto.title.trim(),
        subtitle: dto.subtitle !== undefined ? dto.subtitle.trim() : null,
        imageUrl: normalizeBannerImageUrl(dto.imageUrl),
        displayOrder: resolvedOrder,
        isActive: dto.isActive !== undefined ? dto.isActive : true,
      },
    });

    return {
      ...created,
      imageUrl: normalizeBannerImageUrl(created.imageUrl),
    };
  }

  async findAll(activeOnly = true) {
    const rows = await this.prisma.banner.findMany({
      where: activeOnly ? { isActive: true } : {},
      orderBy: [{ displayOrder: 'asc' }, { id: 'asc' }],
    });

    const normalized = rows.map((b: any, idx: number) => ({
      ...b,
      displayOrder: b.displayOrder && Number(b.displayOrder) > 0 ? Number(b.displayOrder) : idx + 1,
      imageUrl: normalizeBannerImageUrl(b.imageUrl),
    }));

    return sortBannersByDisplayOrder(normalized);
  }

  async findOne(id: number) {
    const banner = await this.prisma.banner.findUnique({
      where: { id },
    });
    if (!banner) {
      throw new NotFoundException(`Banner with ID ${id} not found`);
    }
    return {
      ...banner,
      imageUrl: normalizeBannerImageUrl(banner.imageUrl),
    };
  }

  async update(id: number, dto: UpdateBannerDto) {
    await this.findOne(id); // Throws if not found

    const dataToUpdate: Record<string, any> = {};
    if (dto.title !== undefined) {
      dataToUpdate.title = dto.title.trim();
    }
    if (dto.subtitle !== undefined) {
      dataToUpdate.subtitle = dto.subtitle.trim();
    }
    if (dto.imageUrl !== undefined) {
      dataToUpdate.imageUrl = normalizeBannerImageUrl(dto.imageUrl);
    }
    if (dto.displayOrder !== undefined && Number(dto.displayOrder) > 0) {
      dataToUpdate.displayOrder = Math.floor(Number(dto.displayOrder));
    }
    if (dto.isActive !== undefined) {
      dataToUpdate.isActive = dto.isActive;
    }

    const updated = await this.prisma.banner.update({
      where: { id },
      data: dataToUpdate,
    });

    return {
      ...updated,
      imageUrl: normalizeBannerImageUrl(updated.imageUrl),
    };
  }

  async remove(id: number) {
    await this.findOne(id); // Throws if not found
    return this.prisma.banner.delete({
      where: { id },
    });
  }
}
