import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { ServiceService, calculateAdjustedPrice } from './service.service';
import { ServiceRepository } from '../common/repositories/laundry.repositories';
import { PrismaService } from '../common/prisma/prisma.service';

describe('ServiceService (Pricing Rule & Serviceability Unit Tests)', () => {
  let service: ServiceService;
  let prismaMock: any;
  let serviceRepoMock: any;

  beforeEach(async () => {
    prismaMock = {
      service: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      product: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      servicePrice: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        upsert: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
      },
      laundryShop: {
        findFirst: jest.fn(),
      },
      orderItem: {
        count: jest.fn(),
      },
    };

    serviceRepoMock = {
      create: jest.fn(),
      findById: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ServiceService,
        { provide: ServiceRepository, useValue: serviceRepoMock },
        { provide: PrismaService, useValue: prismaMock },
      ],
    }).compile();

    service = module.get<ServiceService>(ServiceService);
  });

  describe('createServicePrice (Add Price Rule in Admin Console)', () => {
    it('should create a new price rule when (serviceId, productId, pincode) does not exist yet', async () => {
      prismaMock.servicePrice.findFirst.mockResolvedValue(null);
      prismaMock.servicePrice.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 101, ...data }),
      );

      const dto = {
        serviceId: 2, // Dry Clean
        productId: 1, // Shirt
        pincode: ' 421103 ',
        price: 100,
        isActive: true,
      };

      const result = await service.createServicePrice(dto);

      expect(result).toBeDefined();
      expect(result.serviceId).toBe(2);
      expect(result.productId).toBe(1);
      expect(result.pincode).toBe('421103');
      expect(result.price).toBe(100);
      expect(result.isActive).toBe(true);
    });

    it('should update the existing price rule instead of throwing Unique constraint failed on (serviceId, productId, pincode)', async () => {
      // Simulate existing price rule in DB for Dry Clean (2) + Shirt (1) + 421103
      const existingRule = {
        id: 55,
        serviceId: 2,
        productId: 1,
        pincode: '421103',
        price: 80,
        isActive: false,
      };
      prismaMock.servicePrice.findFirst.mockResolvedValue(existingRule);

      // Simulate Prisma throwing Unique constraint error if create() is called directly
      prismaMock.servicePrice.create.mockRejectedValue(
        new Error(
          'Invalid `this.prisma.servicePrice.create()` invocation: Unique constraint failed on the fields: (`serviceId`,`productId`,`pincode`)',
        ),
      );

      prismaMock.servicePrice.update.mockImplementation(({ where, data }) =>
        Promise.resolve({
          ...existingRule,
          id: where.id,
          ...data,
        }),
      );

      const dto = {
        serviceId: 2,
        productId: 1,
        pincode: '421103',
        price: 100,
        isActive: true,
      };

      const result = await service.createServicePrice(dto);

      expect(result).toBeDefined();
      expect(result.id).toBe(55);
      expect(result.price).toBe(100);
      expect(result.isActive).toBe(true);
      expect(prismaMock.servicePrice.create).not.toHaveBeenCalled();
      expect(prismaMock.servicePrice.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 55 },
          data: expect.objectContaining({
            price: 100,
            pincode: '421103',
            isActive: true,
          }),
        }),
      );
    });

    it('should default empty pincode to DEFAULT and coerce string numbers safely', async () => {
      prismaMock.servicePrice.findFirst.mockResolvedValue(null);
      prismaMock.servicePrice.create.mockImplementation(({ data }) =>
        Promise.resolve({ id: 102, ...data }),
      );

      const result = await service.createServicePrice({
        serviceId: '3' as any,
        productId: '2' as any,
        pincode: '  default ',
        price: '150' as any,
        isActive: true,
      });

      expect(result.serviceId).toBe(3);
      expect(result.productId).toBe(2);
      expect(result.pincode).toBe('DEFAULT');
      expect(result.price).toBe(150);
    });
  });

  describe('updateServicePrice (Edit Price Rule in Admin Console)', () => {
    it('should update an existing price rule by id when no duplicate target exists', async () => {
      prismaMock.servicePrice.findUnique.mockResolvedValue({
        id: 55,
        serviceId: 2,
        productId: 1,
        pincode: '421103',
        price: 80,
        isActive: true,
      });
      prismaMock.servicePrice.findFirst.mockResolvedValue(null);
      prismaMock.servicePrice.update.mockImplementation(({ where, data }) =>
        Promise.resolve({
          id: where.id,
          serviceId: 2,
          productId: 1,
          pincode: '421103',
          price: 120,
          isActive: true,
          ...data,
        }),
      );

      const updated = await service.updateServicePrice(55, {
        price: 120,
        pincode: '421103',
        isActive: true,
      });

      expect(updated.id).toBe(55);
      expect(updated.price).toBe(120);
    });
  });

  describe('Regression: checkServiceability & getPricing', () => {
    it('should return serviceable: true when an active service price exists for the pincode', async () => {
      prismaMock.laundryShop.findFirst.mockResolvedValue(null);
      prismaMock.servicePrice.findFirst.mockResolvedValue({
        id: 55,
        pincode: '421103',
        isActive: true,
      });

      const res = await service.checkServiceability('421103');
      expect(res).toEqual({ serviceable: true });
    });
  });

  describe('Bulk Pincode Pricing & Percentage Adjustment (applyBulkPincodePricing & removePincodePrices)', () => {
    it('calculates positive and negative percentage price adjustments accurately', () => {
      expect(calculateAdjustedPrice(100, 10)).toBe(110);
      expect(calculateAdjustedPrice(100, -15)).toBe(85);
      expect(calculateAdjustedPrice(15, 10)).toBe(16.5);
      expect(calculateAdjustedPrice(15, -10)).toBe(13.5);
      expect(calculateAdjustedPrice(50, 0)).toBe(50);
    });

    it('bulk creates and updates all selected services and products for a pincode (e.g. 421103) with +10% or -10%', async () => {
      prismaMock.service.findMany.mockResolvedValue([
        { id: 1, serviceName: 'Steam Press', price: 15, isActive: true },
        { id: 2, serviceName: 'Dry Cleaning', price: 100, isActive: true },
      ]);
      prismaMock.product.findMany.mockResolvedValue([
        { id: 10, name: 'Shirt', emoji: '👔', isActive: true },
        { id: 20, name: 'Saree', emoji: '🥻', isActive: true },
      ]);
      prismaMock.servicePrice.findMany.mockResolvedValue([
        { id: 1, serviceId: 1, productId: 10, pincode: 'DEFAULT', price: 20 },
        { id: 2, serviceId: 1, productId: 20, pincode: 'DEFAULT', price: 40 },
        { id: 3, serviceId: 2, productId: 10, pincode: 'DEFAULT', price: 100 },
        { id: 4, serviceId: 2, productId: 20, pincode: 'DEFAULT', price: 200 },
        // One rule already exists for 421103
        { id: 99, serviceId: 1, productId: 10, pincode: '421103', price: 20 },
      ]);
      prismaMock.servicePrice.create.mockImplementation(({ data }) => Promise.resolve({ id: 200, ...data }));
      prismaMock.servicePrice.update.mockImplementation(({ where, data }) => Promise.resolve({ id: where.id, ...data }));

      const res = await service.applyBulkPincodePricing({
        pincode: ' 421103 ',
        percentageChange: 10, // +10%
      });

      expect(res.pincode).toBe('421103');
      expect(res.totalRulesApplied).toBe(4);
      expect(res.updatedCount).toBe(1);
      expect(res.createdCount).toBe(3);

      // Existing rule (Steam Press + Shirt: DEFAULT 20 -> +10% = 22) updated
      expect(prismaMock.servicePrice.update).toHaveBeenCalledWith({
        where: { id: 99 },
        data: { price: 22, pincode: '421103', isActive: true },
      });

      // Created rules (+10%: 40->44, 100->110, 200->220)
      expect(prismaMock.servicePrice.create).toHaveBeenCalledWith({
        data: { serviceId: 1, productId: 20, pincode: '421103', price: 44, isActive: true },
      });
      expect(prismaMock.servicePrice.create).toHaveBeenCalledWith({
        data: { serviceId: 2, productId: 10, pincode: '421103', price: 110, isActive: true },
      });
      expect(prismaMock.servicePrice.create).toHaveBeenCalledWith({
        data: { serviceId: 2, productId: 20, pincode: '421103', price: 220, isActive: true },
      });
    });

    it('supports negative percentage (-20%) and renaming a mistyped pincode (421104 -> 421103)', async () => {
      prismaMock.service.findMany.mockResolvedValue([{ id: 1, serviceName: 'Dry Clean', price: 100, isActive: true }]);
      prismaMock.product.findMany.mockResolvedValue([{ id: 10, name: 'Shirt', emoji: '👔', isActive: true }]);
      prismaMock.servicePrice.findMany.mockResolvedValue([
        { id: 1, serviceId: 1, productId: 10, pincode: 'DEFAULT', price: 100 },
      ]);
      prismaMock.servicePrice.deleteMany.mockResolvedValue({ count: 1 });
      prismaMock.servicePrice.create.mockImplementation(({ data }) => Promise.resolve({ id: 300, ...data }));

      const res = await service.applyBulkPincodePricing({
        pincode: '421103',
        previousPincode: '421104',
        percentageChange: -20, // -20% (100 -> 80)
      });

      expect(prismaMock.servicePrice.deleteMany).toHaveBeenCalledWith({
        where: { pincode: { equals: '421104', mode: 'insensitive' } },
      });
      expect(prismaMock.servicePrice.create).toHaveBeenCalledWith({
        data: { serviceId: 1, productId: 10, pincode: '421103', price: 80, isActive: true },
      });
      expect(res.deletedPreviousCount).toBe(1);
    });

    it('deletes all rules for a specific pincode and protects DEFAULT rules from deletion', async () => {
      prismaMock.servicePrice.deleteMany.mockResolvedValue({ count: 31 });

      const delRes = await service.removePincodePrices('421103');
      expect(delRes).toEqual({ pincode: '421103', deletedCount: 31 });

      await expect(service.removePincodePrices('DEFAULT')).rejects.toThrow(BadRequestException);
    });
  });
});
