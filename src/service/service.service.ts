import { Injectable, NotFoundException, BadRequestException, OnModuleInit } from '@nestjs/common';
import { ServiceRepository } from '../common/repositories/laundry.repositories';
import { PrismaService } from '../common/prisma/prisma.service';
import {
  CreateServiceDto,
  UpdateServiceDto,
  CreateProductDto,
  UpdateProductDto,
  CreateServicePriceDto,
  UpdateServicePriceDto,
  BulkPincodePricingDto,
} from './service.dto';

/**
 * Pure helper: calculates new item price after applying a positive or negative percentage adjustment.
 * e.g. basePrice=100, +10% => 110; basePrice=100, -10% => 90; basePrice=15, +10% => 16.5.
 */
export function calculateAdjustedPrice(basePrice: number, percentageChange: number): number {
  const safeBase = Number(basePrice) > 0 ? Number(basePrice) : 15;
  const pct = Number(percentageChange) || 0;
  const raw = safeBase * (1 + pct / 100);
  const rounded = Math.round(raw * 100) / 100;
  return Math.max(1, rounded);
}

@Injectable()
export class ServiceService implements OnModuleInit {
  constructor(
    private readonly serviceRepository: ServiceRepository,
    private readonly prisma: PrismaService,
  ) {}

  async onModuleInit() {
    try {
      // 1. Seed Core Services
      const defaultServices = [
        {
          serviceName: 'Steam Press',
          serviceType: 'Press / Ironing',
          price: 15.0,
          description: 'Professional wrinkle-free steam pressing & ironing.',
          estimatedHours: 24,
          isActive: true,
        },
        {
          serviceName: 'Dry Cleaning',
          serviceType: 'Dry Cleaning',
          price: 100.0,
          description: 'Eco-friendly premium dry cleaning for delicate garments.',
          estimatedHours: 48,
          isActive: true,
        },
        {
          serviceName: 'Grivana Priority',
          serviceType: 'Grivana Priority',
          price: 30.0,
          description: 'Express Priority Service with morning pickup before 11 AM, ₹30 delivery fee, and daily cap of 25 orders.',
          estimatedHours: 12,
          isActive: true,
        },
      ];

      for (const s of defaultServices) {
        const existing = await this.prisma.service.findFirst({
          where: {
            OR: [
              { serviceName: { contains: s.serviceName, mode: 'insensitive' } },
              { serviceType: { contains: s.serviceType, mode: 'insensitive' } },
            ],
          },
        });
        if (!existing) {
          await this.prisma.service.create({ data: s });
          console.log(`[ServiceService] Seeded default service: ${s.serviceName}`);
        }
      }

      // Ensure Standard Washing is deactivated if present, respecting admin panel configuration
      await this.prisma.service.updateMany({
        where: {
          OR: [
            { serviceName: { contains: 'Standard Washing', mode: 'insensitive' } },
            { serviceType: { contains: 'Washing', mode: 'insensitive' } },
          ],
        },
        data: { isActive: false },
      });

      // 2. Seed Standard Products if none exist (without emojis per admin preference)
      const defaultProducts = [
        { name: 'Shirt', emoji: '' },
        { name: 'Pant', emoji: '' },
        { name: 'T-Shirt', emoji: '' },
        { name: 'Saree', emoji: '' },
        { name: 'Suit / Blazer', emoji: '' },
        { name: 'Kurta', emoji: '' },
        { name: 'Bedsheet', emoji: '' },
        { name: 'Curtain', emoji: '' },
      ];

      for (const p of defaultProducts) {
        const existingProd = await this.prisma.product.findFirst({
          where: { name: { equals: p.name, mode: 'insensitive' } }
        });
        if (!existingProd) {
          await this.prisma.product.create({ data: { name: p.name, emoji: p.emoji, isActive: true } });
          console.log(`[ServiceService] Seeded default product: ${p.name}`);
        }
      }

      // 3. Clear any legacy emojis or placeholder dots from existing products
      await this.prisma.product.updateMany({
        where: { emoji: { not: '' } },
        data: { emoji: '' },
      });
    } catch (err: any) {
      console.warn('[ServiceService] Error initializing services/products:', err?.message);
    }
  }

  async create(createServiceDto: CreateServiceDto) {
    return this.serviceRepository.create(createServiceDto);
  }

  async findAll(adminView = false) {
    return this.prisma.service.findMany({
      where: adminView ? {} : { isActive: true },
      orderBy: { id: 'asc' },
    });
  }

  async findAllAdmin() {
    return this.prisma.service.findMany({ orderBy: { id: 'asc' } });
  }

  async findOne(id: number) {
    const service = await this.serviceRepository.findById(id);
    if (!service) {
      throw new NotFoundException(`Service with ID ${id} not found`);
    }
    return service;
  }

  async update(id: number, updateServiceDto: UpdateServiceDto) {
    await this.findOne(id); // Throws if not found
    return this.serviceRepository.update(id, updateServiceDto);
  }

  async remove(id: number) {
    await this.findOne(id); // throws NotFoundException if not found

    // Check if any order_items reference this service
    const linkedOrders = await this.prisma.orderItem.count({ where: { serviceId: id } });

    if (linkedOrders > 0) {
      // Soft-delete: deactivate so it won't appear in the app/pricing
      await this.prisma.service.update({ where: { id }, data: { isActive: false } });
      return { message: `Service deactivated (${linkedOrders} order(s) reference it — cannot hard-delete)` };
    }

    // No linked orders — safe to permanently delete
    return this.serviceRepository.delete(id);
  }

  // Dynamic Pricing Method — returns services/products with prices
  // configured for the EXACT pincode in the Admin Panel Pricing table,
  // falling back to DEFAULT prices or service basePrice.
  async getPricing(pincode?: string) {
    const targetPincode = pincode && pincode.trim().length > 0 ? pincode.trim().toUpperCase() : 'DEFAULT';

    const services = await this.prisma.service.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    const products = await this.prisma.product.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    // Fetch prices for the target pincode AND DEFAULT
    const prices = await this.prisma.servicePrice.findMany({
      where: {
        isActive: true,
        OR: [
          { pincode: targetPincode },
          { pincode: 'DEFAULT' },
        ],
      },
    });

    const hasPincodePrices = targetPincode !== 'DEFAULT' && prices.some(p => p.pincode === targetPincode);
    const hasDefaultPrices = prices.some(p => p.pincode === 'DEFAULT');

    const getCategoryPriority = (serviceType: string, serviceName: string) => {
      const typeStr = ((serviceType || '') + ' ' + (serviceName || '')).toLowerCase();
      if (typeStr.includes('priority')) return 0;
      if (typeStr.includes('iron') || typeStr.includes('press') || typeStr.includes('steam')) return 1;
      if (typeStr.includes('dry')) return 2;
      if (typeStr.includes('wash') || typeStr.includes('laundry')) return 3;
      return 4;
    };

    return services
      .sort((a, b) => getCategoryPriority(a.serviceType, a.serviceName) - getCategoryPriority(b.serviceType, b.serviceName))
      .map(service => {
        const serviceProducts = products.map(product => {
          let matchedPrice: any = null;
          if (hasPincodePrices) {
            // Strict match for this pincode only
            matchedPrice = prices.find(p => p.serviceId === service.id && p.productId === product.id && p.pincode === targetPincode);
          } else if (hasDefaultPrices) {
            // Fallback to DEFAULT prices only if this pincode has no specific pricing configured
            matchedPrice = prices.find(p => p.serviceId === service.id && p.productId === product.id && p.pincode === 'DEFAULT');
          }

          if (!matchedPrice) {
            return null; // Product is not priced/available for this pincode
          }

          return {
            id: product.id,
            name: product.name,
            emoji: product.emoji,
            price: matchedPrice.price,
            category: service.serviceName
          };
        }).filter(p => p !== null);

        return {
          id: service.id,
          serviceName: service.serviceName,
          serviceType: service.serviceType,
          basePrice: service.price > 0 ? service.price : (serviceProducts[0] ? (serviceProducts[0] as any).price : 15.0),
          description: service.description,
          estimatedHours: service.estimatedHours,
          image: service.image,
          addons: service.addons,
          linkedServiceIds: service.linkedServiceIds,
          products: serviceProducts
        };
      })
      .filter(s => s.products.length > 0);
  }


  // --- ADMIN PRODUCT CRUD ---
  async findAllProducts() {
    const products = await this.prisma.product.findMany({
      orderBy: { name: 'asc' }
    });
    return products.map(p => ({ ...p, emoji: '' }));
  }

  async createProduct(dto: CreateProductDto) {
    return this.prisma.product.create({
      data: {
        name: dto.name.trim(),
        emoji: '',
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      }
    });
  }

  async updateProduct(id: number, dto: UpdateProductDto) {
    const data: Record<string, any> = { ...dto, emoji: '' };
    if (dto.name !== undefined) data.name = dto.name.trim();
    return this.prisma.product.update({
      where: { id },
      data
    });
  }

  async removeProduct(id: number) {
    return this.prisma.product.delete({
      where: { id }
    });
  }

  // --- ADMIN SERVICE PRICE CRUD ---
  async findAllServicePrices() {
    return this.prisma.servicePrice.findMany({
      include: {
        service: true,
        product: true
      },
      orderBy: [
        { pincode: 'asc' },
        { serviceId: 'asc' }
      ]
    });
  }

  async createServicePrice(dto: CreateServicePriceDto) {
    const serviceId = Number(dto.serviceId);
    const productId = Number(dto.productId);
    const pincode = (dto.pincode || 'DEFAULT').trim().toUpperCase() || 'DEFAULT';
    const price = Number(dto.price);
    const isActive = dto.isActive !== undefined ? Boolean(dto.isActive) : true;

    const existing = await this.prisma.servicePrice.findFirst({
      where: {
        serviceId,
        productId,
        pincode: { equals: pincode, mode: 'insensitive' },
      },
    });

    if (existing) {
      return this.prisma.servicePrice.update({
        where: { id: existing.id },
        data: {
          price,
          pincode,
          isActive,
        },
        include: {
          service: true,
          product: true,
        },
      });
    }

    return this.prisma.servicePrice.create({
      data: {
        serviceId,
        productId,
        pincode,
        price,
        isActive,
      },
      include: {
        service: true,
        product: true,
      },
    });
  }

  async updateServicePrice(id: number, dto: UpdateServicePriceDto) {
    const data: Record<string, any> = {};
    if (dto.serviceId !== undefined) data.serviceId = Number(dto.serviceId);
    if (dto.productId !== undefined) data.productId = Number(dto.productId);
    if (dto.pincode !== undefined) {
      data.pincode = dto.pincode.trim().toUpperCase() || 'DEFAULT';
    }
    if (dto.price !== undefined) data.price = Number(dto.price);
    if (dto.isActive !== undefined) data.isActive = Boolean(dto.isActive);

    return this.prisma.servicePrice.update({
      where: { id },
      data,
      include: {
        service: true,
        product: true,
      },
    });
  }

  async removeServicePrice(id: number) {
    return this.prisma.servicePrice.delete({
      where: { id }
    });
  }

  /**
   * Bulk creates or updates service price rules for a pincode across selected (or all)
   * Services and Products by applying a percentage increase (+) or decrease (-) to the
   * DEFAULT / base price of each item. Also supports renaming/correcting a previous pincode.
   */
  async applyBulkPincodePricing(dto: BulkPincodePricingDto) {
    const pincode = (dto.pincode || '').trim().toUpperCase();
    if (!pincode) {
      throw new BadRequestException('Pincode is required');
    }

    const percentageChange = Number(dto.percentageChange ?? 0);
    if (Number.isNaN(percentageChange) || percentageChange <= -100) {
      throw new BadRequestException('Percentage change must be greater than -100%');
    }

    const previousPincode = dto.previousPincode ? dto.previousPincode.trim().toUpperCase() : '';
    const basePincode = (dto.basePincode || 'DEFAULT').trim().toUpperCase() || 'DEFAULT';
    const isActive = dto.isActive !== undefined ? Boolean(dto.isActive) : true;

    const allServices = await this.prisma.service.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });
    const allProducts = await this.prisma.product.findMany({
      where: { isActive: true },
      orderBy: { id: 'asc' },
    });

    const selectedServiceIds =
      Array.isArray(dto.serviceIds) && dto.serviceIds.length > 0
        ? new Set(dto.serviceIds.map(Number))
        : null;
    const selectedProductIds =
      Array.isArray(dto.productIds) && dto.productIds.length > 0
        ? new Set(dto.productIds.map(Number))
        : null;

    const targetServices = selectedServiceIds
      ? allServices.filter((s) => selectedServiceIds.has(s.id))
      : allServices;
    const targetProducts = selectedProductIds
      ? allProducts.filter((p) => selectedProductIds.has(p.id))
      : allProducts;

    if (targetServices.length === 0 || targetProducts.length === 0) {
      throw new BadRequestException('Please select at least one active service and one active product');
    }

    // Load all existing price rules for basePincode, target pincode, and optional previousPincode
    const relevantPincodes = Array.from(
      new Set([basePincode, pincode, ...(previousPincode ? [previousPincode] : [])]),
    );
    const existingPrices = await this.prisma.servicePrice.findMany({
      where: {
        pincode: { in: relevantPincodes },
      },
    });

    const basePriceMap = new Map<string, number>();
    const targetExistingMap = new Map<string, { id: number; price: number }>();
    const prevExistingMap = new Map<string, { id: number; price: number }>();

    for (const rule of existingPrices) {
      const rulePin = (rule.pincode || '').trim().toUpperCase();
      const key = `${rule.serviceId}_${rule.productId}`;
      if (rulePin === basePincode) {
        basePriceMap.set(key, rule.price);
      }
      if (rulePin === pincode) {
        targetExistingMap.set(key, { id: rule.id, price: rule.price });
      }
      if (previousPincode && rulePin === previousPincode) {
        prevExistingMap.set(key, { id: rule.id, price: rule.price });
      }
    }

    // If Admin renamed a mistyped pincode (e.g. 421104 -> 421103), remove the old mistyped pincode rules first
    let deletedPreviousCount = 0;
    if (previousPincode && previousPincode !== pincode && previousPincode !== 'DEFAULT') {
      const delRes = await this.prisma.servicePrice.deleteMany({
        where: { pincode: { equals: previousPincode, mode: 'insensitive' } },
      });
      deletedPreviousCount = delRes.count;
    }

    let createdCount = 0;
    let updatedCount = 0;
    let defaultUpdatedCount = 0;

    const overridesMap = new Map<
      string,
      { basePrice?: number; newPrice?: number; updateDefault?: boolean }
    >();
    if (Array.isArray(dto.itemOverrides)) {
      for (const ov of dto.itemOverrides) {
        if (ov && ov.serviceId && ov.productId) {
          overridesMap.set(`${Number(ov.serviceId)}_${Number(ov.productId)}`, {
            basePrice: ov.basePrice !== undefined ? Number(ov.basePrice) : undefined,
            newPrice: ov.newPrice !== undefined ? Number(ov.newPrice) : undefined,
            updateDefault: ov.updateDefault,
          });
        }
      }
    }

    // Track DEFAULT rule IDs too so we can update DEFAULT prices when basePrice is edited
    const defaultExistingIdMap = new Map<string, { id: number; price: number }>();
    for (const rule of existingPrices) {
      const rulePin = (rule.pincode || '').trim().toUpperCase();
      if (rulePin === basePincode) {
        defaultExistingIdMap.set(`${rule.serviceId}_${rule.productId}`, {
          id: rule.id,
          price: rule.price,
        });
      }
    }

    for (const service of targetServices) {
      for (const product of targetProducts) {
        const key = `${service.id}_${product.id}`;
        const override = overridesMap.get(key);

        // Determine base reference price: override.basePrice -> DEFAULT price -> previousPincode price -> current target price -> service.price
        const referenceBasePrice =
          (override?.basePrice !== undefined && override.basePrice > 0 ? override.basePrice : undefined) ??
          basePriceMap.get(key) ??
          prevExistingMap.get(key)?.price ??
          targetExistingMap.get(key)?.price ??
          (service.price > 0 ? service.price : 15);

        // If user edited the Default Price (override.basePrice) and target pincode is not already DEFAULT, also save it to DEFAULT rules
        if (
          override?.basePrice !== undefined &&
          override.basePrice > 0 &&
          override.updateDefault !== false &&
          pincode !== basePincode
        ) {
          const existingDef = defaultExistingIdMap.get(key);
          if (existingDef) {
            await this.prisma.servicePrice.update({
              where: { id: existingDef.id },
              data: { price: override.basePrice, isActive: true },
            });
            if (typeof (this.prisma.servicePrice as any).updateMany === 'function') {
              await (this.prisma.servicePrice as any).updateMany({
                where: {
                  serviceId: service.id,
                  productId: product.id,
                  pincode: { equals: basePincode, mode: 'insensitive' },
                },
                data: { price: override.basePrice, pincode: basePincode, isActive: true },
              });
            }
            defaultUpdatedCount++;
          } else {
            await this.prisma.servicePrice.create({
              data: {
                serviceId: service.id,
                productId: product.id,
                pincode: basePincode,
                price: override.basePrice,
                isActive: true,
              },
            });
            defaultUpdatedCount++;
          }
        }

        const adjustedPrice =
          override?.newPrice !== undefined && override.newPrice > 0
            ? Math.round(Number(override.newPrice) * 100) / 100
            : calculateAdjustedPrice(referenceBasePrice, percentageChange);
        const existingTarget = targetExistingMap.get(key);

        if (existingTarget) {
          await this.prisma.servicePrice.update({
            where: { id: existingTarget.id },
            data: {
              price: adjustedPrice,
              pincode,
              isActive,
            },
          });
          if (typeof (this.prisma.servicePrice as any).updateMany === 'function') {
            await (this.prisma.servicePrice as any).updateMany({
              where: {
                serviceId: service.id,
                productId: product.id,
                pincode: { equals: pincode, mode: 'insensitive' },
              },
              data: {
                price: adjustedPrice,
                pincode,
                isActive,
              },
            });
          }
          updatedCount++;
        } else {
          await this.prisma.servicePrice.create({
            data: {
              serviceId: service.id,
              productId: product.id,
              pincode,
              price: adjustedPrice,
              isActive,
            },
          });
          createdCount++;
        }
      }
    }

    return {
      pincode,
      previousPincode: previousPincode || undefined,
      percentageChange,
      servicesCount: targetServices.length,
      productsCount: targetProducts.length,
      totalRulesApplied: createdCount + updatedCount,
      createdCount,
      updatedCount,
      defaultUpdatedCount,
      deletedPreviousCount,
    };
  }

  /**
   * Deletes all price rules for a specific pincode so Admin can easily remove a pincode added by mistake.
   */
  async removePincodePrices(pincode: string) {
    const targetPincode = (pincode || '').trim().toUpperCase();
    if (!targetPincode) {
      throw new BadRequestException('Pincode is required');
    }
    if (targetPincode === 'DEFAULT') {
      throw new BadRequestException('Cannot delete DEFAULT base pricing rules');
    }

    const result = await this.prisma.servicePrice.deleteMany({
      where: {
        pincode: { equals: targetPincode, mode: 'insensitive' },
      },
    });

    return {
      pincode: targetPincode,
      deletedCount: result.count,
    };
  }

  // Check serviceability ONLY from Admin Panel database —
  // returns true only if there are active laundry shops OR active service prices
  // configured for this exact pincode in the Admin Panel.
  async checkServiceability(pincode: string): Promise<{ serviceable: boolean }> {
    const cleanPincode = pincode ? pincode.trim() : '';
    if (!cleanPincode) return { serviceable: false };

    // 1. Check active laundry shops in this pincode (Admin Panel → Laundry Shops)
    const activeShop = await this.prisma.laundryShop.findFirst({
      where: { pincode: cleanPincode, isActive: true },
    });
    if (activeShop) return { serviceable: true };

    // 2. Check active service prices for this pincode (Admin Panel → Services → Pricing)
    const activePrice = await this.prisma.servicePrice.findFirst({
      where: { pincode: cleanPincode, isActive: true },
    });
    if (activePrice) return { serviceable: true };

    return { serviceable: false };
  }
}
