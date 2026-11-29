import { NotFoundException } from '@nestjs/common';
import {
  BannerService,
  normalizeBannerImageUrl,
  sortBannersByDisplayOrder,
} from './banner.service';

describe('BannerService - Display Order (Banner Number), Image Upload & Text Overlay', () => {
  let service: BannerService;
  let mockPrisma: {
    $executeRawUnsafe: jest.Mock;
    banner: {
      findMany: jest.Mock;
      findUnique: jest.Mock;
      create: jest.Mock;
      update: jest.Mock;
      delete: jest.Mock;
    };
  };

  beforeEach(() => {
    mockPrisma = {
      $executeRawUnsafe: jest.fn().mockResolvedValue(0),
      banner: {
        findMany: jest.fn().mockResolvedValue([]),
        findUnique: jest.fn(),
        create: jest.fn().mockImplementation(async ({ data }) => ({ id: 10, ...data })),
        update: jest.fn().mockImplementation(async ({ where, data }) => ({ id: where.id, ...data })),
        delete: jest.fn(),
      },
    };
    service = new BannerService(mockPrisma as any);
  });

  it('normalizes Google Drive /file/d/<ID>/view links to direct lh3.googleusercontent.com image streams', () => {
    const driveViewUrl = 'https://drive.google.com/file/d/10Qckmer7JECsZty4nqEDqy5HKMnFk0pF/view?usp=sharing';
    expect(normalizeBannerImageUrl(driveViewUrl)).toBe(
      'https://lh3.googleusercontent.com/d/10Qckmer7JECsZty4nqEDqy5HKMnFk0pF',
    );

    const driveOpenUrl = 'https://drive.google.com/open?id=10Qckmer7JECsZty4nqEDqy5HKMnFk0pF';
    expect(normalizeBannerImageUrl(driveOpenUrl)).toBe(
      'https://lh3.googleusercontent.com/d/10Qckmer7JECsZty4nqEDqy5HKMnFk0pF',
    );

    const base64Url = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
    expect(normalizeBannerImageUrl(base64Url)).toBe(base64Url);
  });

  it('sorts banners by displayOrder ascending (1st, 2nd, 3rd...) and breaks ties by id', () => {
    const unsorted = [
      { id: 3, title: 'Banner Last', displayOrder: 3 },
      { id: 1, title: 'Banner First', displayOrder: 1 },
      { id: 2, title: 'Banner Second', displayOrder: 2 },
    ];
    const sorted = sortBannersByDisplayOrder(unsorted);
    expect(sorted.map((b) => b.title)).toEqual(['Banner First', 'Banner Second', 'Banner Last']);
  });

  it('creates a banner with explicit displayOrder, subtitle text on image, and normalized image URL', async () => {
    const result = await service.create({
      title: '  First Time Offer - Enjoy Rs.50 off  ',
      subtitle: '  And Rs.100 off above 10 clothes!  ',
      imageUrl: 'https://drive.google.com/file/d/10Qckmer7JECsZty4nqEDqy5HKMnFk0pF/view',
      displayOrder: 1,
      isActive: true,
    });

    expect(mockPrisma.banner.create).toHaveBeenCalledWith({
      data: {
        title: 'First Time Offer - Enjoy Rs.50 off',
        subtitle: 'And Rs.100 off above 10 clothes!',
        imageUrl: 'https://lh3.googleusercontent.com/d/10Qckmer7JECsZty4nqEDqy5HKMnFk0pF',
        displayOrder: 1,
        isActive: true,
      },
    });
    expect(result.displayOrder).toBe(1);
    expect(result.subtitle).toBe('And Rs.100 off above 10 clothes!');
  });

  it('auto-assigns next displayOrder (max + 1) when displayOrder is omitted on create', async () => {
    mockPrisma.banner.findMany.mockResolvedValueOnce([
      { id: 1, displayOrder: 1 },
      { id: 2, displayOrder: 2 },
    ]);

    const result = await service.create({
      title: 'Third Banner',
      imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });

    expect(result.displayOrder).toBe(3);
  });

  it('updates banner displayOrder, title, subtitle, and imageUrl', async () => {
    mockPrisma.banner.findUnique.mockResolvedValueOnce({
      id: 4,
      title: 'Old Title',
      imageUrl: '/uploads/banners/old.png',
      displayOrder: 3,
      isActive: true,
    });

    const updated = await service.update(4, {
      title: 'Updated Promo Text',
      subtitle: 'Limited Time Deal',
      displayOrder: 1,
      imageUrl: 'data:image/jpeg;base64,/9j/4AAQ=',
    });

    expect(mockPrisma.banner.update).toHaveBeenCalledWith({
      where: { id: 4 },
      data: {
        title: 'Updated Promo Text',
        subtitle: 'Limited Time Deal',
        displayOrder: 1,
        imageUrl: 'data:image/jpeg;base64,/9j/4AAQ=',
      },
    });
    expect(updated.displayOrder).toBe(1);
  });

  it('throws NotFoundException when updating a non-existent banner', async () => {
    mockPrisma.banner.findUnique.mockResolvedValueOnce(null);
    await expect(service.update(999, { displayOrder: 1 })).rejects.toThrow(NotFoundException);
  });
});
